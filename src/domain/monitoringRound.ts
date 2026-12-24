import type {GrowingArea,MonitoringLog} from '@/types/entities';

const byCode=(a:GrowingArea,b:GrowingArea)=>a.code.localeCompare(b.code,'id',{numeric:true});
export const roundAreas=(areas:GrowingArea[])=>areas.filter(a=>!a.isArchived&&a.verificationStatus!=='provisional').sort(byCode);

/** Meja yang belum dicatat pada tanggal dan shift ini. `next` adalah meja sesudah `current`, lalu kembali ke awal. */
export function monitoringRound(areas:GrowingArea[],logs:Pick<MonitoringLog,'areaId'|'inspectionDate'|'shift'>[],date:string,shift:string,current:string){
 const list=roundAreas(areas),done=new Set(logs.filter(l=>l.inspectionDate===date&&l.shift===shift).map(l=>l.areaId));
 const at=list.findIndex(a=>a.id===current),after=[...list.slice(at+1),...list.slice(0,Math.max(at,0))];
 return {total:list.length,done:list.filter(a=>done.has(a.id)).length,recorded:done.has(current),next:after.find(a=>!done.has(a.id)&&a.id!==current)};
}
