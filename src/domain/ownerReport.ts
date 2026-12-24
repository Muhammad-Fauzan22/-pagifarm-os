import {returnCredit} from './salesReturns';
import type {CashTransaction,CropVariety,Customer,GrowingArea,HarvestRecord,Invoice,NurseryBatch,PlantingCycle,SalesOrder,TrainingEvent} from '@/types/entities';
import {calculateOutstandingReceivable,cashLedgerAmount} from './calculations';
import {inDateRange,isAllDates,type DateRange} from './dateRange';
import {trainingProduceGrams,trainingProduceRevenue} from './trainingProduce';
import {addCalendarDays,diffCalendarDays} from '@/utils/format';

const sum=<T,>(rows:T[],of:(row:T)=>number)=>rows.reduce((n,r)=>n+of(r),0);
/** Pesanan yang benar-benar menjadi penjualan. */
export const soldOrders=(orders:SalesOrder[],range:DateRange)=>orders.filter(o=>o.orderStatus!=='DRAFT'&&o.orderStatus!=='DIBATALKAN'&&inDateRange(o.orderDate,range));
/** Nilai retur yang memotong tagihan tidak dihitung sebagai penjualan. */
const goods=(o:SalesOrder)=>o.totalIdr-o.deliveryFeeIdr-returnCredit(o);
const orderKg=(o:SalesOrder)=>sum(o.items,i=>i.quantityKg);
/** Periode sama panjang tepat sebelumnya, untuk pembanding. */
export function previousRange(range:DateRange):DateRange|null{
 if(isAllDates(range))return null;
 const days=Math.abs(diffCalendarDays(range.start,range.end))+1;
 return {start:addCalendarDays(range.start,-days),end:addCalendarDays(range.start,-1)};
}
/** Biaya rata-rata per kg: uang keluar kebun dibagi panen layak jual pada periode yang sama. Tanpa panen atau tanpa biaya tidak dikira-kira. */
export function costPerKg(transactions:CashTransaction[],harvests:HarvestRecord[],range:DateRange):number|null{
 const cost=sum(transactions.filter(t=>t.type==='PENGELUARAN'&&t.approvalStatus==='DISETUJUI'&&!/pelatihan/i.test(t.category)&&inDateRange(t.transactionDate,range)),cashLedgerAmount);
 const kg=sum(harvests.filter(h=>inDateRange(h.harvestDate,range)),h=>h.saleableWeightGrams)/1000;
 return kg>0&&cost>0?cost/kg:null;
}
export interface WeekFigures {harvestKg:number;salesIdr:number;cashInIdr:number;cashOutIdr:number}
export function periodFigures(d:{harvests:HarvestRecord[];orders:SalesOrder[];transactions:CashTransaction[]},range:DateRange):WeekFigures{
 const cash=d.transactions.filter(t=>t.approvalStatus==='DISETUJUI'&&inDateRange(t.transactionDate,range));
 return {harvestKg:sum(d.harvests.filter(h=>inDateRange(h.harvestDate,range)),h=>h.saleableWeightGrams)/1000,salesIdr:sum(soldOrders(d.orders,range),o=>o.totalIdr-returnCredit(o)),
  cashInIdr:sum(cash.filter(t=>t.type==='PEMASUKAN'),cashLedgerAmount),cashOutIdr:sum(cash.filter(t=>t.type==='PENGELUARAN'),cashLedgerAmount)};
}
export interface CustomerProfit {id:string;name:string;orders:number;kg:number;salesIdr:number;profitIdr:number|null;unpaidIdr:number}
export function customerProfits(d:{customers:Customer[];orders:SalesOrder[];invoices:Invoice[]},range:DateRange,cost:number|null):CustomerProfit[]{
 const name=new Map(d.customers.map(c=>[c.id,c.name])),by=new Map<string,SalesOrder[]>();
 for(const o of soldOrders(d.orders,range))by.set(o.customerId,[...by.get(o.customerId)??[],o]);
 return [...by].map(([id,list])=>{const kg=sum(list,orderKg),salesIdr=sum(list,goods);
  return {id,name:name.get(id)??'Pelanggan dihapus',orders:list.length,kg,salesIdr,profitIdr:cost===null?null:Math.round(salesIdr-kg*cost),unpaidIdr:sum(d.invoices.filter(i=>i.customerId===id),i=>Math.max(0,calculateOutstandingReceivable(i)))};
 }).sort((a,b)=>b.salesIdr-a.salesIdr);
}
/** Harga jual rata-rata per kg tiap varietas pada periode itu. */
export function averagePrices(orders:SalesOrder[],range:DateRange){
 const total=new Map<string,{kg:number;idr:number}>();
 for(const i of soldOrders(orders,range).flatMap(o=>o.items)){const t=total.get(i.cropVarietyId)??{kg:0,idr:0};t.kg+=i.quantityKg;t.idr+=i.subtotalIdr;total.set(i.cropVarietyId,t);}
 return new Map([...total].filter(([,t])=>t.kg>0).map(([id,t])=>[id,t.idr/t.kg]));
}
export interface AreaProfit {id:string;code:string;harvests:number;kg:number;gramsPerHole:number|null;valueIdr:number|null;profitIdr:number|null}
export function areaProfits(d:{areas:GrowingArea[];harvests:HarvestRecord[];orders:SalesOrder[]},range:DateRange,cost:number|null):AreaProfit[]{
 const prices=averagePrices(d.orders,range),by=new Map<string,HarvestRecord[]>();
 for(const h of d.harvests)if(inDateRange(h.harvestDate,range))by.set(h.areaId,[...by.get(h.areaId)??[],h]);
 return [...by].map(([id,list])=>{const area=d.areas.find(a=>a.id===id),kg=sum(list,h=>h.saleableWeightGrams)/1000,holes=area?.capacityHoles??0;
  const priced=list.every(h=>h.saleableWeightGrams===0||prices.has(h.cropVarietyId)),valueIdr=priced?Math.round(sum(list,h=>h.saleableWeightGrams/1000*(prices.get(h.cropVarietyId)??0))):null;
  return {id,code:area?.code??'Meja dihapus',harvests:list.length,kg,gramsPerHole:holes>0?kg*1000/holes:null,valueIdr,profitIdr:valueIdr===null||cost===null?null:Math.round(valueIdr-kg*cost)};
 }).sort((a,b)=>(b.valueIdr??-1)-(a.valueIdr??-1)||b.kg-a.kg);
}
export interface TrainingProfit {id:string;title:string;date:string;participants:number;incomeIdr:number;costIdr:number;profitIdr:number}
export const trainingProfits=(events:TrainingEvent[],range:DateRange):TrainingProfit[]=>events.filter(e=>!e.archivedAt&&!e.historicalReference&&(!e.booking||e.booking.status==='COMPLETED')&&inDateRange(e.eventDate,range)).map(e=>{
 const incomeIdr=e.revenueIdr+trainingProduceRevenue(e),costIdr=e.expenseIdr+(e.teamFeeIdr??0)+(e.marketingBudgetIdr??0);
 return {id:e.id,title:e.title,date:e.eventDate,participants:e.participants,incomeIdr,costIdr,profitIdr:incomeIdr-costIdr};
}).sort((a,b)=>b.profitIdr-a.profitIdr);

/** Minimal panen selesai sebelum kebiasaan kebun dipakai untuk mengoreksi rumus. */
export const LEARN_MIN=3;
export interface Lesson {varietyId:string;cycles:number;estimatedKg:number;actualKg:number;ratio:number;lateDays:number;used:boolean}
/** Membandingkan estimasi awal dengan panen nyata pada tanaman yang sudah selesai. */
export function learnFromHarvests(cycles:PlantingCycle[],harvests:HarvestRecord[]):Map<string,Lesson>{
 const picked=new Map<string,HarvestRecord[]>();for(const h of harvests)picked.set(h.plantingCycleId,[...picked.get(h.plantingCycleId)??[],h]);
 const by=new Map<string,{est:number;act:number;late:number;n:number}>();
 for(const c of cycles){
  const list=picked.get(c.id);if(c.status!=='SELESAI'||!list?.length||!c.originalEstimatedNetGrams||!c.originalEstimatedHarvestDate)continue;
  const t=by.get(c.cropVarietyId)??{est:0,act:0,late:0,n:0},first=list.map(h=>h.harvestDate).sort()[0];
  t.est+=c.originalEstimatedNetGrams;t.act+=sum(list,h=>h.saleableWeightGrams)+trainingProduceGrams(c);t.late+=diffCalendarDays(c.originalEstimatedHarvestDate,first);t.n++;by.set(c.cropVarietyId,t);
 }
 return new Map([...by].map(([varietyId,t])=>[varietyId,{varietyId,cycles:t.n,estimatedKg:t.est/1000,actualKg:t.act/1000,ratio:t.act/t.est,lateDays:Math.round(t.late/t.n),used:t.n>=LEARN_MIN}]));
}
export interface SowingAdvice {id:string;name:string;weeklyKg:number;need:number|null;sown:number;sow:number|null;harvestDate:string|null;missing:string[];lesson?:Lesson}
const WEEKS=4;
/** Kebutuhan semai minggu ini supaya penjualan mingguan rata-rata tetap terpenuhi saat tanamannya panen. */
export function sowingAdvice(d:{varieties:CropVariety[];orders:SalesOrder[];nursery:NurseryBatch[];cycles:PlantingCycle[];harvests:HarvestRecord[]},today:string):SowingAdvice[]{
 const range={start:addCalendarDays(today,1-WEEKS*7),end:today},kg=new Map<string,number>(),lessons=learnFromHarvests(d.cycles,d.harvests);
 const monday=addCalendarDays(today,-((new Date(today+'T00:00:00Z').getUTCDay()+6)%7));
 for(const i of soldOrders(d.orders,range).flatMap(o=>o.items))kg.set(i.cropVarietyId,(kg.get(i.cropVarietyId)??0)+i.quantityKg);
 return d.varieties.filter(v=>v.isActive&&(kg.get(v.id)??0)>0).map(v=>{
  const weeklyKg=kg.get(v.id)!/WEEKS,lesson=lessons.get(v.id),missing:string[]=[];
  if(!v.targetWeightGrams)missing.push('bobot target');if(v.expectedSurvivalPct===null)missing.push('daya hidup');if(v.expectedLossPct===null)missing.push('susut');
  if(v.harvestDays===null)missing.push('umur panen');if(v.harvestAgeBasis==='transplant'&&v.nurseryDays===null)missing.push('lama semai');
  const perPlant=(v.targetWeightGrams??0)*(v.expectedSurvivalPct??0)/100*(1-(v.expectedLossPct??0)/100)*(lesson?.used&&lesson.ratio>0?lesson.ratio:1);
  const need=!missing.length&&perPlant>0?Math.ceil(weeklyKg*1000/perPlant):null,sown=sum(d.nursery.filter(n=>n.cropVarietyId===v.id&&n.sowingDate>=monday&&n.sowingDate<=today),n=>n.seedsSown??0);
  const days=missing.length?null:v.harvestDays!+(v.harvestAgeBasis==='transplant'?v.nurseryDays!:0)+(lesson?.used?lesson.lateDays:0);
  return {id:v.id,name:v.varietyName,weeklyKg,need,sown,sow:need===null?null:Math.max(0,need-sown),harvestDate:days===null?null:addCalendarDays(today,days),missing,lesson};
 }).sort((a,b)=>b.weeklyKg-a.weeklyKg);
}
