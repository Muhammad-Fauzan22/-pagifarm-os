import type {FarmTask,GrowingArea,HarvestRecord,Incident,Invoice,Payment,PlantingCycle} from '@/types/entities';
import {calculateConfirmedCapacity,calculateOutstandingReceivable,calculateRemainingActivePlantsDetailed} from './calculations';
import {dayOf,inDateRange,type DateRange} from './dateRange';

/**
 * Posisi pada satu tanggal. Bila catatan tidak menyimpan kapan sesuatu berubah, hasilnya null, bukan angka perkiraan.
 * Catatan yang terakhir diubah pada atau sebelum tanggal itu pasti sudah berisi keadaan yang benar.
 */
const settled=(updatedAt:string,date:string)=>(dayOf(updatedAt)??'9999')<=date;
export const positionDate=(range:DateRange,today:string)=>range.end<today?range.end:today;

type Presence='active'|'none'|'unknown';
export function cycleOn(c:PlantingCycle,harvests:HarvestRecord[],date:string,today:string):Presence{
 const ended=c.isArchived||c.status==='SELESAI'||c.status==='GAGAL';
 if(date>=today)return ended?'none':'active';
 if((c.transplantDate??dayOf(c.createdAt)??'')>date)return 'none';
 if(!ended)return 'active';
 const closed=harvests.filter(h=>h.plantingCycleId===c.id&&h.cycleClosed).map(h=>h.harvestDate).sort()[0];
 if(c.status==='SELESAI'&&closed)return closed<=date?'none':'active';
 return settled(c.updatedAt,date)?'none':'unknown';
}
export function plantsOn(cycles:PlantingCycle[],harvests:HarvestRecord[],date:string,today:string){
 let plants=0,active=0,incomplete=0,unknown=0;
 for(const c of cycles){
  const presence=cycleOn(c,harvests,date,today);if(presence==='none')continue;
  if(presence==='unknown'||(date<today&&c.confirmedMortality>0&&!settled(c.updatedAt,date))){unknown++;continue;}
  active++;const p=calculateRemainingActivePlantsDetailed(c,harvests.filter(h=>h.plantingCycleId===c.id&&(date>=today||h.harvestDate<=date)));
  if(p.remaining===null||p.isInconsistent)incomplete++;else plants+=p.remaining;
 }
 return {plants:unknown||incomplete?null:plants,active,incomplete,unknown};
}
/** Lubang terisi per zona. Hari ini memakai angka meja; tanggal lampau dihitung dari siklus tanam. */
export function holesByZone(areas:GrowingArea[],cycles:PlantingCycle[],harvests:HarvestRecord[],date:string,today:string):{name:string;value:number}[]|null{
 const zones=new Map<string,number>(),byId=new Map(areas.filter(a=>a.areaFunction==='production').map(a=>[a.id,a]));
 for(const a of byId.values())zones.set('Zona '+a.zone,(zones.get('Zona '+a.zone)??0)+(date>=today?a.occupiedHoles:0));
 if(date<today)for(const c of cycles){
  const a=byId.get(c.areaId);if(!a)continue;const presence=cycleOn(c,harvests,date,today);
  if(presence==='unknown')return null;if(presence==='active')zones.set('Zona '+a.zone,(zones.get('Zona '+a.zone)??0)+c.occupiedHoles);
 }
 return [...zones].map(([name,value])=>({name,value}));
}
/** Kapasitas meja tidak punya riwayat tanggal, jadi tanggal lampau hanya terjawab bila tidak ada meja yang berubah sesudahnya. */
export function capacityOn(areas:GrowingArea[],date:string,today:string){
 return date>=today||areas.every(a=>settled(a.updatedAt,date))?calculateConfirmedCapacity(areas):null;
}
export function receivableOn(invoices:Invoice[],payments:Payment[],date:string,today:string):number|null{
 if(date>=today)return invoices.reduce((n,i)=>n+calculateOutstandingReceivable(i),0);
 const byId=new Map(invoices.map(i=>[i.id,i]));let total=0;
 for(const i of invoices){
  // Invoice gabungan baru berlaku sejak dibuat; sebelum itu invoice asalnya yang dihitung.
  const from=i.salesOrderIds?.length?dayOf(i.createdAt)??i.invoiceDate:i.invoiceDate;if(from>date)continue;
  if(settled(i.updatedAt,date)&&(i.billingCancelled||i.supersededByInvoiceId))continue;
  if(i.billingCancelled)return null;
  if(i.supersededByInvoiceId){const group=byId.get(i.supersededByInvoiceId);if(!group)return null;if((dayOf(group.createdAt)??group.invoiceDate)<=date)continue;}
  const own=payments.filter(p=>p.invoiceId===i.id),paidNow=own.filter(p=>!p.reversedAt).reduce((n,p)=>n+p.amountIdr,0);
  if(settled(i.updatedAt,date)){total+=calculateOutstandingReceivable(i);continue;}
  if(paidNow!==i.paidAmountIdr||i.creditAmountIdr)return null;
  const paid=own.filter(p=>p.paymentDate<=date&&(!p.reversedAt||(dayOf(p.reversedAt)??'')>date)).reduce((n,p)=>n+p.amountIdr,0);
  total+=Math.max(0,i.originalAmountIdr-paid);
 }
 return total;
}
const openOn=(finished:boolean,at:string|undefined,date:string)=>!finished||(dayOf(at)??'')>date;
/** Temuan yang ditemukan dalam periode dan belum selesai pada tanggal akhirnya. */
export const openIncidentsIn=(rows:Incident[],range:DateRange)=>rows.filter(i=>inDateRange(dayOf(i.detectedAt),range)&&openOn(i.status==='SELESAI',i.resolvedAt,range.end));
/** Tugas yang mulai dalam periode dan belum selesai pada tanggal akhirnya. */
export const openTasksIn=(rows:FarmTask[],range:DateRange)=>rows.filter(t=>inDateRange(t.startDate,range)&&t.status!=='DIBATALKAN'&&openOn(t.status==='SELESAI',t.completedAt,range.end));
