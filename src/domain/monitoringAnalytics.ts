import type {MonitoringLog,PlantingCycle,HarvestRecord} from '@/types/entities';
export function inferMonitoringCycle(log:MonitoringLog,cycles:PlantingCycle[],harvests:HarvestRecord[]){
 const matches=cycles.filter(c=>{if(c.areaId!==log.areaId||!c.transplantDate||log.inspectionDate<c.transplantDate)return false;
 const closed=harvests.filter(h=>h.plantingCycleId===c.id&&h.cycleClosed).map(h=>h.harvestDate).sort().pop();
 if(closed)return log.inspectionDate<=closed;
 return true; // unknown closing date creates ambiguity rather than silently assigning to newer cycle
 });
 return matches.length===1&&(!matches[0].isArchived)&&(!['SELESAI','GAGAL'].includes(matches[0].status)||harvests.some(h=>h.plantingCycleId===matches[0].id&&h.cycleClosed))?matches[0].id:null;
}
const timestamp=(l:MonitoringLog)=>/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(l.inspectionTime)&&l.measurementVersion===2?Date.parse(l.inspectionDate+'T'+l.inspectionTime+'+07:00'):NaN;
const diff=(a:number|null|undefined,b:number|null|undefined)=>a==null||b==null?null:b-a;
export function monitoringAnalytics(logs:MonitoringLog[],cycles:PlantingCycle[],harvests:HarvestRecord[]){
 const previous=new Map<string,MonitoringLog>();
 return logs.filter(l=>!l.historicalSource).sort((a,b)=>(a.inspectionDate+' '+a.inspectionTime).localeCompare(b.inspectionDate+' '+b.inspectionTime)).map(l=>{
 const cycleId=inferMonitoringCycle(l,cycles,harvests),key=l.areaId+':'+cycleId,p=cycleId?previous.get(key):undefined,elapsed=p?(timestamp(l)-timestamp(p))/3600000:NaN;
 const phase=l.measurementVersion===2,phBefore=phase?l.phBefore??null:null,phAfter=phase?l.phAfter??null:null,ppmBefore=phase?l.ppmBefore??null:null,ppmAfter=phase?l.ppmAfter??null:null;
 const phDelta=diff(phBefore,phAfter),ppmDelta=diff(ppmBefore,ppmAfter);
 const rate=(a:number|null|undefined,b:number|null|undefined)=>elapsed>0&&Number.isFinite(elapsed)&&a!=null&&b!=null?(b-a)/elapsed:null;
 const phRate=rate(p?.phAfter,phBefore),ppmRate=rate(p?.ppmAfter,ppmBefore);
 if(cycleId)previous.set(key,l);
 const hypotheses:string[]=[];
 if(ppmRate!=null&&ppmRate<0)hypotheses.push('Kemungkinan pengenceran (hujan/air tambahan) atau serapan nutrisi');
 if(ppmRate!=null&&ppmRate>0)hypotheses.push('Kemungkinan penguapan, serapan air atau penambahan nutrisi');
 if(phRate!=null&&phRate!==0)hypotheses.push('Periksa pH adjuster, kondisi lingkungan, dan serapan tanaman');
 return {id:l.id,areaId:l.areaId,cycleId,date:l.inspectionDate,time:l.inspectionTime||'',phBefore,phAfter,ppmBefore,ppmAfter,phDelta,ppmDelta,phRate,ppmRate,nutrient:phase?l.nutrientAddedMl??null:null,up:phase?l.phUpAddedMl??null:null,down:phase?l.phDownAddedMl??null:null,notes:l.notes??'',hypotheses:hypotheses.join('; ')};
 });
}
export type MonitoringAnalyticRow=ReturnType<typeof monitoringAnalytics>[number];
export function monitoringTotals(rows:MonitoringAnalyticRow[]){
 const total=(k:'nutrient'|'up'|'down')=>{const known=rows.filter(r=>r[k]!=null);return {value:known.length?known.reduce((n,r)=>n+Number(r[k]),0):null,missing:rows.length-known.length};};
 return {nutrient:total('nutrient'),up:total('up'),down:total('down')};
}
