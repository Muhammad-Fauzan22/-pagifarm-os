import {db} from './db';
import {writeAuditLog} from './engine';
import type {StaffProfile} from '@/types/entities';
import {mayCorrectMonitoring, monitoringCorrectionSchema, monitoringCorrectionValues,type MonitoringCorrectionInput,type MonitoringCorrectionPatch} from '@/domain/monitoringCorrection';
const conflict=()=>Object.assign(new Error('Catatan sudah berubah. Tutup editor dan buka kembali baris terbaru.'),{status:409});
export async function correctMonitoringTx(input:MonitoringCorrectionInput,actor:StaffProfile){
 const v=monitoringCorrectionSchema.parse(input);
 return db.transaction('rw',[db.monitoringLogs,db.areas,db.auditLogs],async()=>{
  const log=await db.monitoringLogs.get(v.id);if(!log)throw new Error('Monitoring tidak ditemukan.');
  if(!mayCorrectMonitoring(actor,log))throw Object.assign(new Error('Akses koreksi ditolak.'),{status:403});
  const replay=log.correctionHistory?.find(c=>c.requestId===v.requestId);
  if(replay){if(replay.actorId===actor.id&&replay.reason===v.reason&&Object.keys(v.fields).length===Object.keys(replay.after).length&&Object.entries(v.fields).every(([k,value])=>replay.after[k as keyof MonitoringCorrectionPatch]===value))return log;throw conflict();}
  if(log.updatedAt!==v.expectedUpdatedAt)throw conflict();
  if(log.measurementVersion===2&&('ph' in v.fields||'ppm' in v.fields))throw new Error('Catatan baru menggunakan fase sebelum/sesudah, bukan nilai lama.');
  const current=monitoringCorrectionValues(log);
  const changes=Object.fromEntries(Object.entries(v.fields).filter(([k,value])=>current[k as keyof typeof current]!==value)) as MonitoringCorrectionPatch;
  if(!Object.keys(changes).length)throw new Error('Tidak ada perubahan.');
  // Keep idempotency unambiguous: the editor submits only actual changes.
  if(Object.keys(changes).length!==Object.keys(v.fields).length)throw new Error('Kirim hanya kolom yang berubah.');
  const effective={...current,...changes};
  if(changes.areaId){const a=await db.areas.get(changes.areaId);if(!a||a.isArchived||a.verificationStatus==='provisional')throw new Error('Area tidak tersedia atau belum diverifikasi.');}
  if(changes.areaId||changes.inspectionDate||changes.shift){
   const matches=await db.monitoringLogs.where('[areaId+inspectionDate+shift]').equals([effective.areaId,effective.inspectionDate,effective.shift]).toArray();
   if(matches.some(m=>m.id!==log.id))throw new Error('Catatan area, tanggal dan shift tersebut sudah ada.');
  }
  const before=Object.fromEntries(Object.keys(changes).map(k=>[k,current[k as keyof typeof current]])) as MonitoringCorrectionPatch;
  const correctedAt=new Date(Math.max(Date.now(),(Date.parse(log.updatedAt)||0)+1)).toISOString();
  const next={...log,...changes,updatedAt:correctedAt,correctionHistory:[...(log.correctionHistory??[]),{requestId:v.requestId,actorId:actor.id,correctedAt,reason:v.reason,before,after:changes,rawBefore:Object.fromEntries(Object.keys(changes).map(k=>[k,log[k as keyof typeof log]??null]))}]};
  await db.monitoringLogs.put(next);
  await writeAuditLog(actor,'CORRECT_MONITORING','monitoring_logs',log.id,'Koreksi '+Object.keys(changes).join(', ')+': '+v.reason);
  return next;
 });
}
