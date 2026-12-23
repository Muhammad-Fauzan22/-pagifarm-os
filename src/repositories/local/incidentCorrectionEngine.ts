import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {incidentSchema} from '@/domain/validation';
import {hasPermission} from '@/domain/policies';
import {generateId} from '@/utils/id';
import type {StaffProfile} from '@/types/entities';
const schema=z.strictObject({id:z.string().min(1).max(120),expectedUpdatedAt:z.string().min(1).max(100),reason:z.string().trim().min(5).max(500),fields:incidentSchema.strict().extend({status:z.enum(['BARU_DILAPORKAN','DALAM_PEMERIKSAAN','DALAM_PENANGANAN','MENUNGGU_TINDAK_LANJUT','SELESAI']),correctiveAction:z.string().trim().max(500)})});
export type IncidentCorrectionInput=z.input<typeof schema>;
export async function correctIncidentTx(input:IncidentCorrectionInput,actor:StaffProfile){
 if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,'incidents.manage',!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});
 const v=schema.parse(input);
 return db.transaction('rw',[db.incidents,db.incidentHistory,db.areas,db.staff,db.plantingCycles,db.auditLogs],async()=>{
  const old=await db.incidents.get(v.id);if(!old)throw new Error('Temuan tidak ditemukan.');
  if(old.updatedAt!==v.expectedUpdatedAt)throw Object.assign(new Error('Temuan sudah berubah. Buka kembali editor.'),{status:409});
  if(v.fields.areaId!==old.areaId){
   const a=await db.areas.get(v.fields.areaId);if(!a||a.isArchived)throw new Error('Area tujuan tidak tersedia.');
   if(old.plantingCycleId){const c=await db.plantingCycles.get(old.plantingCycleId);if(!c||c.areaId!==a.id)throw new Error('Temuan terhubung dengan siklus tanam di area asal.');}
  }
  if(v.fields.responsibleId!==old.responsibleId&&!(await db.staff.get(v.fields.responsibleId))?.isActive)throw new Error('PIC tidak aktif.');
  const stamp=new Date(Math.max(Date.now(),(Date.parse(old.updatedAt)||0)+1)).toISOString();
  const changedStatus=v.fields.status!==old.status;
  const next={...old,...v.fields,updatedAt:stamp,resolvedAt:changedStatus?(v.fields.status==='SELESAI'?stamp:undefined):old.resolvedAt,verificationNotes:changedStatus&&v.fields.status==='SELESAI'?v.reason:old.verificationNotes};
  await db.incidents.put(next);await db.incidentHistory.add({id:generateId(),incidentId:old.id,actorId:actor.id,fromStatus:old.status,toStatus:next.status,note:v.reason,createdAt:stamp});
  await writeAuditLog(actor,'CORRECT_INCIDENT','incidents',old.id,JSON.stringify({reason:v.reason,before:Object.fromEntries(Object.keys(v.fields).map(k=>[k,old[k as keyof typeof old]])),after:v.fields}));
  return next;
 });
}
