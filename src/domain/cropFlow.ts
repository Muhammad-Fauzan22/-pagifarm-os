import type {HarvestRecord,NurseryBatch,PlantingCycle} from '@/types/entities';
import {diffCalendarDays,formatDateShort,formatKg,formatNumber} from '@/utils/format';

export type StepState='selesai'|'berjalan'|'terlambat'|'belum';
export interface FlowStep {key:'semai'|'tanam'|'tumbuh'|'panen';label:string;state:StepState;text:string}
export interface CropFlow {id:string;code:string;cropVarietyId:string;areaId:string;steps:FlowStep[];now:string;urgent:boolean;next?:{kind:'tanam'|'panen';label:string;to:string}}
const days=(n:number)=>n===0?'hari ini':n===1?'besok':n>0?`${n} hari lagi`:`lewat ${-n} hari`;
const living=(c:PlantingCycle)=>!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL';

/** Perjalanan satu tanaman dari semai sampai panen. Tanggal yang tidak pernah dicatat tetap ditulis kosong. */
export function cycleFlow(c:PlantingCycle,harvests:HarvestRecord[],today:string):CropFlow{
 const own=harvests.filter(h=>h.plantingCycleId===c.id),kg=own.reduce((n,h)=>n+h.saleableWeightGrams,0)/1000,due=c.originalEstimatedHarvestDate,left=due?diffCalendarDays(today,due):null,age=c.transplantDate?diffCalendarDays(c.transplantDate,today):null;
 const ripe=left!==null&&left<=0,late=left!==null&&left<0;
 return {id:c.id,code:c.batchCode,cropVarietyId:c.cropVarietyId,areaId:c.areaId,urgent:late,
  now:own.length?`Sudah dipanen ${formatKg(kg)}, siklus belum ditutup`:left===null?'Perkiraan panen belum ada':ripe?left===0?'Waktunya panen hari ini':`Panen ${days(left)}`:`Panen ${days(left)}`,
  steps:[
   {key:'semai',label:'Semai',state:'selesai',text:c.sowingDate?formatDateShort(c.sowingDate):'Tidak dicatat'},
   {key:'tanam',label:'Pindah tanam',state:c.transplantDate?'selesai':'berjalan',text:c.transplantDate?formatDateShort(c.transplantDate):'Belum dicatat'},
   {key:'tumbuh',label:'Tumbuh',state:ripe||own.length?'selesai':'berjalan',text:age===null?'Umur belum diketahui':`${formatNumber(Math.max(0,age))} hari`},
   {key:'panen',label:'Panen',state:own.length?'berjalan':late?'terlambat':ripe?'berjalan':'belum',text:own.length?formatKg(kg):due?formatDateShort(due):'Belum ada perkiraan'},
  ],
  next:ripe||own.length?{kind:'panen',label:'Catat panen',to:'/realisasi-panen?action=new&area='+encodeURIComponent(c.areaId)}:undefined};
}
export function nurseryFlow(b:NurseryBatch,today:string):CropFlow{
 const due=b.expectedTransplantDate,left=due?diffCalendarDays(today,due):null,ready=left!==null&&left<=0,rest=b.successfulSeedlings==null?null:b.successfulSeedlings-(b.transplantedSeedlings??0)-(b.rejectedSeedlings??0);
 return {id:b.id,code:b.batchCode,cropVarietyId:b.cropVarietyId,areaId:b.nurseryAreaId,urgent:left!==null&&left<0,now:left===null?'Perkiraan pindah tanam belum ada':`Pindah tanam ${days(left)}`,
  steps:[
   {key:'semai',label:'Semai',state:ready?'selesai':'berjalan',text:formatDateShort(b.sowingDate)+(rest===null?'':` · ${formatNumber(rest)} bibit`)},
   {key:'tanam',label:'Pindah tanam',state:left!==null&&left<0?'terlambat':ready?'berjalan':'belum',text:due?formatDateShort(due):'Belum ada perkiraan'},
   {key:'tumbuh',label:'Tumbuh',state:'belum',text:''},{key:'panen',label:'Panen',state:'belum',text:''},
  ],next:{kind:'tanam',label:'Catat pindah tanam',to:'/penanaman?action=new&semai='+encodeURIComponent(b.id)}};
}
/** Batch semai yang bibitnya habis dipindah tidak diulang, karena sudah diwakili tanamannya di meja. */
export function cropFlows(nursery:NurseryBatch[],cycles:PlantingCycle[],harvests:HarvestRecord[],today:string):CropFlow[]{
 const used=new Set(cycles.map(c=>c.nurseryBatchId).filter(Boolean));
 const waiting=nursery.filter(b=>{const rest=b.successfulSeedlings==null?null:b.successfulSeedlings-(b.transplantedSeedlings??0)-(b.rejectedSeedlings??0);return rest===null?!used.has(b.id)&&!b.actualTransplantDate:rest>0;}).map(b=>({f:nurseryFlow(b,today),at:b.expectedTransplantDate??'9999'}));
 const growing=cycles.filter(living).map(c=>({f:cycleFlow(c,harvests,today),at:c.originalEstimatedHarvestDate??'9999'}));
 return [...waiting,...growing].sort((a,b)=>Number(b.f.urgent)-Number(a.f.urgent)||a.at.localeCompare(b.at)).map(x=>x.f);
}
