import type {CashTransaction,CropVariety,HarvestRecord,InventoryItem,PlantingCycle,Purchase} from '@/types/entities';
import {cashLedgerAmount} from './calculations';
import {inDateRange,isBusinessDate,type DateRange} from './dateRange';
import {diffCalendarDays} from '@/utils/format';

export type CostGroup='BAHAN'|'TENAGA'|'BERSAMA';
export const COST_GROUPS:Record<CostGroup,string>={BAHAN:'Bahan',TENAGA:'Tenaga',BERSAMA:'Biaya bersama'};
const MATERIAL=/benih|bibit|nutrisi|media tanam|kemasan|rockwool|net pot|bahan perawatan|pupuk|pestisida/i,LABOR=/tenaga|gaji|upah|honor/i,BY_WEIGHT=/kemasan|transport|kirim|pemasaran/i;
export const costGroupOf=(category:string):CostGroup=>LABOR.test(category)?'TENAGA':MATERIAL.test(category)?'BAHAN':'BERSAMA';
export interface CostLine {label:string;group:CostGroup;amountIdr:number;/** kg: dibagi menurut hasil panen; lubang: menurut lubang yang dipakai dikali hari. */basis:'kg'|'lubang'}
export interface CropCost {id:string;name:string;kg:number;holeDays:number;lines:CostLine[];groups:Record<CostGroup,number>;totalIdr:number;perKgIdr:number|null}
/** Lubang tanam yang dipakai dikali jumlah hari di dalam periode. */
function holeDays(c:PlantingCycle,harvests:HarvestRecord[],range:DateRange,today:string):number{
 const start=c.transplantDate??c.sowingDate;if(!start||!isBusinessDate(start)||c.isArchived)return 0;
 const done=c.status==='SELESAI'||c.status==='GAGAL',last=harvests.map(h=>h.harvestDate).sort().at(-1);
 const end=done?last??c.updatedAt.slice(0,10):today,from=start>range.start?start:range.start,to=end<range.end?end:range.end;
 return from>to?0:c.occupiedHoles*(Math.abs(diffCalendarDays(from,to))+1);
}
const sumBy=<T,>(rows:T[],of:(r:T)=>number)=>rows.reduce((n,r)=>n+of(r),0);
/** Pembelian kebun dipecah menurut jenis barang yang dibeli, supaya benih dan alat tidak tercampur. */
export function costPool(d:{transactions:CashTransaction[];purchases:Purchase[];items:InventoryItem[]},range:DateRange,labels:Record<string,string>):Map<string,number>{
 const pool=new Map<string,number>(),add=(k:string,n:number)=>{if(n)pool.set(k,(pool.get(k)??0)+n);},kind=new Map(d.items.map(i=>[i.id,i.category as string])),bought=new Map(d.purchases.map(p=>[p.id,p]));
 for(const t of d.transactions){
  if(t.type!=='PENGELUARAN'||t.approvalStatus!=='DISETUJUI'||/pelatihan/i.test(t.category)||!inDateRange(t.transactionDate,range))continue;
  const amount=cashLedgerAmount(t),lines=t.purchaseId?bought.get(t.purchaseId)?.items??[]:[],total=sumBy(lines,l=>l.subtotalIdr);
  if(!total){add(t.category,amount);continue;}
  for(const l of lines){const k=kind.get(l.inventoryItemId)??'';add(labels[k]??t.category,amount*l.subtotalIdr/total);}
 }
 return pool;
}
/** Modal per komoditas. Jumlah semua komoditas selalu sama dengan uang keluar kebun pada periode itu. */
export function cropCosts(d:{varieties:CropVariety[];cycles:PlantingCycle[];harvests:HarvestRecord[]},pool:Map<string,number>,range:DateRange,today:string):CropCost[]{
 const by=new Map<string,{kg:number;holeDays:number}>(),of=(id:string)=>{const v=by.get(id)??{kg:0,holeDays:0};by.set(id,v);return v;};
 for(const h of d.harvests)if(inDateRange(h.harvestDate,range))of(h.cropVarietyId).kg+=h.saleableWeightGrams/1000;
 for(const c of d.cycles){const n=holeDays(c,d.harvests.filter(h=>h.plantingCycleId===c.id),range,today);if(n)of(c.cropVarietyId).holeDays+=n;}
 const used=[...by].filter(([,v])=>v.kg>0||v.holeDays>0),kg=sumBy(used,([,v])=>v.kg),holes=sumBy(used,([,v])=>v.holeDays);
 return used.map(([id,v])=>{
  const lines=[...pool].map(([label,amount]):CostLine=>{const basis=holes<=0||kg>0&&BY_WEIGHT.test(label)?'kg':'lubang',share=basis==='kg'?v.kg/kg:v.holeDays/holes;return {label,group:costGroupOf(label),basis,amountIdr:amount*share};}).filter(l=>l.amountIdr!==0).sort((a,b)=>b.amountIdr-a.amountIdr);
  const groups={BAHAN:0,TENAGA:0,BERSAMA:0};for(const l of lines)groups[l.group]+=l.amountIdr;
  const totalIdr=sumBy(lines,l=>l.amountIdr);return {id,name:d.varieties.find(x=>x.id===id)?.varietyName??'Komoditas dihapus',...v,lines,groups,totalIdr,perKgIdr:v.kg>0&&totalIdr>0?totalIdr/v.kg:null};
 }).sort((a,b)=>b.totalIdr-a.totalIdr);
}
