import type {CropVariety,GrowingArea,MonitoringLog,PlantingCycle} from '@/types/entities';
import {monitoringReadings} from './monitoringMeasurements';
import {addCalendarDays,formatNumber} from '@/utils/format';

export interface WaterProblem {areaId:string;code:string;text:string}
/** Pembacaan yang lebih lama dari ini tidak lagi menggambarkan keadaan meja. */
export const FRESH_DAYS=2;
const words=(label:string,value:number|null,min:number|null|undefined,max:number|null|undefined,digits:number)=>value===null?null:min!=null&&value<min?`${label} ${formatNumber(value,digits)}, di bawah ${formatNumber(min,digits)}`:max!=null&&value>max?`${label} ${formatNumber(value,digits)}, di atas ${formatNumber(max,digits)}`:null;
/** Meja yang pembacaan terakhirnya di luar batas sayurannya. Sayuran tanpa batas tidak pernah diperingatkan. */
export function waterProblems(d:{areas:GrowingArea[];cycles:PlantingCycle[];crops:CropVariety[];logs:MonitoringLog[]},today:string):WaterProblem[]{
 const crops=new Map(d.crops.map(c=>[c.id,c])),since=addCalendarDays(today,-FRESH_DAYS),last=new Map<string,MonitoringLog>(),when=(l:MonitoringLog)=>l.inspectionDate+(l.shift==='SORE'?'2':'1')+l.inspectionTime;
 for(const l of d.logs)if(l.inspectionDate>=since&&l.inspectionDate<=today&&(!last.has(l.areaId)||when(l)>when(last.get(l.areaId)!)))last.set(l.areaId,l);
 return d.areas.filter(a=>!a.isArchived).flatMap(a=>{
  const log=last.get(a.id);if(!log)return [];
  const r=monitoringReadings(log),ph=r.phAfter??r.phBefore,ppm=r.ppmAfter??r.ppmBefore,found=new Set<string>();
  for(const c of d.cycles)if(c.areaId===a.id&&!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL'){const v=crops.get(c.cropVarietyId);if(!v)continue;
   for(const t of [words('pH',ph,v.phMin,v.phMax,1),words('PPM',ppm,v.ppmMin,v.ppmMax,0)])if(t)found.add(t);}
  return found.size?[{areaId:a.id,code:a.code,text:[...found].join('; ')}]:[];
 }).sort((a,b)=>a.code.localeCompare(b.code,'id',{numeric:true}));
}
