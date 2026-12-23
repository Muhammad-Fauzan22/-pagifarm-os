import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {mayCorrectMonitoring} from '@/domain/monitoringCorrection';
import {mayEditOperational} from '@/domain/operationalRows';
import type {StaffProfile} from '@/types/entities';
const schema=z.strictObject({kind:z.enum(['monitoring','packing']),id:z.string().min(1).max(120),expectedUpdatedAt:z.string().min(1),reason:z.string().trim().min(5).max(500)});
export type RemoveOperationalInput=z.infer<typeof schema>;
export async function removeOperationalRowTx(input:RemoveOperationalInput,actor:StaffProfile){
 const v=schema.parse(input);
 return db.transaction('rw',[db.monitoringLogs,db.packingBatches,db.auditLogs],async()=>{
 if(v.kind==='monitoring'){const row=await db.monitoringLogs.get(v.id);if(!row||row.historicalSource||!mayCorrectMonitoring(actor,row))throw Error('Catatan tidak dapat dihapus atau akses ditolak.');if(row.updatedAt!==v.expectedUpdatedAt)throw Error('Data berubah. Muat ulang.');await db.monitoringLogs.delete(v.id);await writeAuditLog(actor,'REMOVE_MONITORING','monitoring_logs',v.id,JSON.stringify({reason:v.reason,before:row}));}
 else {const row=await db.packingBatches.get(v.id);if(!row||!mayEditOperational(actor,{kind:'packing',row}))throw Error('Data pengemasan tidak ditemukan atau akses ditolak.');if((row.updatedAt??row.createdAt)!==v.expectedUpdatedAt)throw Error('Data berubah. Muat ulang.');const siblings=(await db.packingBatches.where('harvestRecordId').equals(row.harvestRecordId).toArray()).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));if(siblings.at(-1)?.id!==row.id)throw Error('Hapus batch pengemasan terbaru untuk panen yang sama terlebih dahulu.');await db.packingBatches.delete(v.id);await writeAuditLog(actor,'REMOVE_PACKING','packing_batches',v.id,JSON.stringify({reason:v.reason,before:row}));}
 });
}
