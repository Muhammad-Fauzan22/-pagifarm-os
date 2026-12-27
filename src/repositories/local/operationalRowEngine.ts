import {db} from './db';
import {writeAuditLog} from './engine';
import {mayEditOperational,operationalEditSchema,type OperationalEditInput,type OperationalRow} from '@/domain/operationalRows';
import type {StaffProfile} from '@/types/entities';
export async function editOperationalRowTx(input:OperationalEditInput,actor:StaffProfile){
 const v=operationalEditSchema.parse(input);
 return db.transaction('rw',[db.nurseryBatches,db.plantingCycles,db.harvestRecords,db.packingBatches,db.staff,db.auditLogs],async()=>{
  let selected:OperationalRow|undefined;
  if(v.kind==='nursery'){const row=await db.nurseryBatches.get(v.id);if(row)selected={kind:v.kind,row};}
  if(v.kind==='planting'){const row=await db.plantingCycles.get(v.id);if(row)selected={kind:v.kind,row};}
  if(v.kind==='harvest'){const row=await db.harvestRecords.get(v.id);if(row)selected={kind:v.kind,row};}
  if(v.kind==='packing'){const row=await db.packingBatches.get(v.id);if(row)selected={kind:v.kind,row};}
  if(!selected)throw new Error('Data tidak ditemukan.');
  if(!mayEditOperational(actor,selected))throw Object.assign(new Error('Akses ditolak.'),{status:403});
  const old=selected.row;
  if((old.updatedAt??old.createdAt)!==v.expectedUpdatedAt)throw Object.assign(new Error('Data sudah berubah. Buka ulang editor.'),{status:409});
  if(v.fields.responsibleId!==old.responsibleId){
   if(!['OWNER','MANAGER'].includes(actor.role))throw Object.assign(new Error('Penggantian PIC hanya bisa dilakukan pemilik atau manajer.'),{status:403});
   const staff=await db.staff.get(v.fields.responsibleId);if(!staff?.isActive)throw new Error('PIC tidak aktif atau tidak ditemukan.');
  }
  const stamp=new Date(Math.max(Date.now(),(Date.parse(old.updatedAt??old.createdAt)||0)+1)).toISOString();
  const meta={notes:v.fields.notes,responsibleId:v.fields.responsibleId,updatedAt:stamp};
  let before:Record<string,unknown>={notes:old.notes??'',responsibleId:old.responsibleId},after:Record<string,unknown>=meta;
  if(v.kind==='nursery'&&selected.kind==='nursery'){
   const {trayCount,seedLot}=v.fields;
   before={...before,trayCount:selected.row.trayCount??null,seedLot:selected.row.seedLot??''};after={...meta,trayCount,seedLot};
   await db.nurseryBatches.update(v.id,{...meta,trayCount:trayCount??undefined,seedLot});
  }else if(v.kind==='planting'&&selected.kind==='planting'){await db.plantingCycles.update(v.id,meta);}
  else if(v.kind==='harvest'&&selected.kind==='harvest'){await db.harvestRecords.update(v.id,meta);}
  else if(v.kind==='packing'&&selected.kind==='packing'){
   const row=selected.row;const q=v.fields.quantity;
   if(q&&(q.packSizeGrams!==row.packSizeGrams||q.packCount!==row.packCount||q.lossWeightGrams!==row.lossWeightGrams)){
    const source=await db.harvestRecords.get(row.harvestRecordId);if(!source)throw new Error('Panen sumber tidak ditemukan.');
    const siblings=(await db.packingBatches.where('harvestRecordId').equals(row.harvestRecordId).toArray()).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
    if(siblings.at(-1)?.id!==row.id)throw new Error('Koreksi kuantitas batch lama memerlukan rekonsiliasi batch berikutnya. Koreksi catatan/PIC tetap tersedia.');
    const availableInputGrams=source.saleableWeightGrams-siblings.filter(b=>b.id!==row.id).reduce((sum,b)=>sum+b.packedWeightGrams+b.lossWeightGrams,0);
    const packedWeightGrams=q.packCount*q.packSizeGrams,remainingWeightGrams=availableInputGrams-packedWeightGrams-q.lossWeightGrams;
    if(!Number.isSafeInteger(packedWeightGrams)||!Number.isSafeInteger(remainingWeightGrams)||remainingWeightGrams<0)throw new Error('Berat kemasan dan susut melebihi sisa panen.');
    before={...before,packCount:row.packCount,packSizeGrams:row.packSizeGrams,lossWeightGrams:row.lossWeightGrams,packedWeightGrams:row.packedWeightGrams,availableInputGrams:row.availableInputGrams,remainingWeightGrams:row.remainingWeightGrams};
    const update={...meta,...q,packedWeightGrams,availableInputGrams,remainingWeightGrams};after=update;await db.packingBatches.update(v.id,update);
   }else await db.packingBatches.update(v.id,meta);
  }
  await writeAuditLog(actor,'CORRECT_OPERATIONAL_ROW',v.kind,v.id,JSON.stringify({reason:v.reason,before,after}));
  return {id:v.id,updatedAt:stamp};
 });
}
