import {addCalendarDays} from '@/utils/format';
import type {AuditLog,MonitoringLog} from '@/types/entities';

export const MONITORING_KEEP_DAYS=60,AUDIT_KEEP=500;
export type ArchiveRow={kind:'auditLogs'|'monitoringLogs';id:string;entityId:string;sortDate:string;data:AuditLog|MonitoringLog};
type State=Record<string,unknown[]|undefined>;
export const monitoringCutoff=(today:string)=>addCalendarDays(today,-MONITORING_KEEP_DAYS);
/** Memisahkan catatan lama dari data utama tanpa menghapus apa pun.
 * Tetap di data utama: monitoring 60 hari terakhir, catatan terakhir tiap meja (dipakai Peta Kebun),
 * 500 riwayat terbaru, dan riwayat REMOVE_* karena dipakai menjaga nomor batch tidak terulang. */
export function splitRuntimeArchive(state:State,today:string):{state:State;archive:ArchiveRow[]}{
 const archive:ArchiveRow[]=[],cutoff=monitoringCutoff(today);
 const logs=(state.monitoringLogs??[]) as MonitoringLog[],latest=new Map<string,MonitoringLog>();
 const order=(l:MonitoringLog)=>l.inspectionDate+' '+l.createdAt;
 for(const l of logs){const old=latest.get(l.areaId);if(!l.historicalSource&&(!old||order(l)>order(old)))latest.set(l.areaId,l);}
 const monitoringLogs=logs.filter(l=>{
  if(l.inspectionDate>=cutoff||latest.get(l.areaId)===l)return true;
  archive.push({kind:'monitoringLogs',id:l.id,entityId:l.areaId,sortDate:l.inspectionDate,data:l});return false;
 });
 const audits=(state.auditLogs??[]) as AuditLog[],recent=new Set([...audits].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,AUDIT_KEEP));
 const auditLogs=audits.filter(a=>{
  if(recent.has(a)||a.action.startsWith('REMOVE_'))return true;
  archive.push({kind:'auditLogs',id:a.id,entityId:a.entityId,sortDate:a.createdAt,data:a});return false;
 });
 return {state:{...state,monitoringLogs,auditLogs},archive};
}
