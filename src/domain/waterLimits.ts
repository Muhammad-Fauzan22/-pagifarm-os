import type {CropVariety,GrowingArea,MonitoringLog,PlantingCycle} from '@/types/entities';
import type {CropWithLimits} from './researchLimits';
import {monitoringReadings} from './monitoringMeasurements';
import {addCalendarDays,formatNumber} from '@/utils/format';

export interface WaterProblem {areaId:string;code:string;text:string}
/** Pembacaan yang lebih lama dari ini tidak lagi menggambarkan keadaan meja. */
export const FRESH_DAYS=2;
export const TEMPORARY=' (sementara, dari riset)';
const words=(label:string,value:number|null,min:number|null|undefined,max:number|null|undefined,digits:number)=>value===null?null:min!=null&&value<min?`${label} ${formatNumber(value,digits)}, di bawah ${formatNumber(min,digits)}`:max!=null&&value>max?`${label} ${formatNumber(value,digits)}, di atas ${formatNumber(max,digits)}`:null;
/** Meja yang pembacaan terakhirnya di luar batas sayurannya. Sayuran tanpa batas tidak pernah diperingatkan. */
export function waterProblems(d:{areas:GrowingArea[];cycles:PlantingCycle[];crops:CropWithLimits[];logs:MonitoringLog[]},today:string):WaterProblem[]{
 const crops=new Map(d.crops.map(c=>[c.id,c])),since=addCalendarDays(today,-FRESH_DAYS),last=new Map<string,MonitoringLog>(),when=(l:MonitoringLog)=>l.inspectionDate+(l.shift==='SORE'?'2':'1')+l.inspectionTime;
 for(const l of d.logs)if(l.inspectionDate>=since&&l.inspectionDate<=today&&(!last.has(l.areaId)||when(l)>when(last.get(l.areaId)!)))last.set(l.areaId,l);
 return d.areas.filter(a=>!a.isArchived).flatMap(a=>{
  const log=last.get(a.id);if(!log)return [];
  const r=monitoringReadings(log),ph=r.phAfter??r.phBefore,ppm=r.ppmAfter??r.ppmBefore,found=new Set<string>();
  for(const c of d.cycles)if(c.areaId===a.id&&!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL'){const v=crops.get(c.cropVarietyId);if(!v)continue;
   for(const [t,temporary] of [[words('pH',ph,v.phMin,v.phMax,1),v.temporary?.ph],[words('PPM',ppm,v.ppmMin,v.ppmMax,0),v.temporary?.ppm]] as const)if(t)found.add(t+(temporary?TEMPORARY:''));}
  return found.size?[{areaId:a.id,code:a.code,text:[...found].join('; ')}]:[];
 }).sort((a,b)=>a.code.localeCompare(b.code,'id',{numeric:true}));
}

/** `temporary` berarti angkanya masih dari riset, belum ditetapkan kebun. */
export interface Limits {min:number|null;max:number|null;temporary?:true}
export type Metric='ph'|'ppm';
export interface WaterStandard {ph:Limits;ppm:Limits}
const living=(c:PlantingCycle)=>!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL';
/** Sayuran yang sedang tumbuh di meja, atau sayuran pada satu siklus tertentu. */
export function cropsOnArea<C extends CropVariety>(areaId:string,cycles:PlantingCycle[],crops:C[],cycleId?:string):C[]{
 const ids=new Set(cycles.filter(c=>cycleId?c.id===cycleId:c.areaId===areaId&&living(c)).map(c=>c.cropVarietyId));
 return crops.filter(c=>ids.has(c.id));
}
/** Batas yang aman untuk semua sayuran di meja itu. Bila batasnya saling bertentangan, tidak ada pita yang bisa ditampilkan. */
export function sharedLimits(crops:CropWithLimits[]):WaterStandard{
 const join=(lo:'phMin'|'ppmMin',hi:'phMax'|'ppmMax',metric:Metric):Limits=>{
  const mins=crops.flatMap(c=>c[lo]??[]),maxs=crops.flatMap(c=>c[hi]??[]),min=mins.length?Math.max(...mins):null,max=maxs.length?Math.min(...maxs):null;
  return min!==null&&max!==null&&min>=max?{min:null,max:null}:{min,max,...(crops.some(c=>c.temporary?.[metric])?{temporary:true as const}:{})};
 };
 return {ph:join('phMin','phMax','ph'),ppm:join('ppmMin','ppmMax','ppm')};
}
/** pH ditulis sampai dua angka di belakang koma bila memang ada, PPM selalu bulat. */
export const waterNumber=(v:number,metric:Metric)=>new Intl.NumberFormat('id-ID',{minimumFractionDigits:metric==='ph'?1:0,maximumFractionDigits:metric==='ph'?2:0}).format(v);
export function limitsText({min,max,temporary}:Limits,metric:Metric):string|null{
 const n=(v:number)=>waterNumber(v,metric),mark=temporary?TEMPORARY:'';
 return min!==null&&max!==null?`${n(min)} sampai ${n(max)}${mark}`:min!==null?`mulai ${n(min)}${mark}`:max!==null?`paling tinggi ${n(max)}${mark}`:null;
}
export const limitState=(value:number,{min,max}:Limits):'aman'|'rendah'|'tinggi'|null=>min===null&&max===null?null:min!==null&&value<min?'rendah':max!==null&&value>max?'tinggi':'aman';
/** Catatan terakhir meja sampai tanggal dan shift yang sedang diisi. */
export function lastReading(logs:MonitoringLog[],areaId:string,until:string):{log:MonitoringLog;ph:number|null;ppm:number|null}|null{
 let last:MonitoringLog|null=null;const when=(l:MonitoringLog)=>l.inspectionDate+(l.shift==='SORE'?'2':'1')+(l.inspectionTime??'');
 let found:{ph:number|null;ppm:number|null}|null=null;
 for(const l of logs){if(l.areaId!==areaId||l.inspectionDate>until||(last&&when(l)<=when(last)))continue;
  const r=monitoringReadings(l),ph=r.phAfter??r.phBefore,ppm=r.ppmAfter??r.ppmBefore;if(ph===null&&ppm===null)continue;last=l;found={ph,ppm};}
 return last&&found?{log:last,...found}:null;
}
