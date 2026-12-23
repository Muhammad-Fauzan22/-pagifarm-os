import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {hasPermission,type Permission} from '@/domain/policies';
import {canCorrectPurchaseDraft} from '@/domain/commerceV2';
import type {StaffProfile} from '@/types/entities';

const permissions={inventory:'inventory.manage',supplier:'purchasing.manage',crop:'crops.manage',area:'areas.manage',incident:'incidents.manage',task:'tasks.manage',purchase:'purchasing.manage'} as const satisfies Record<string,Permission>;
const schema=z.strictObject({kind:z.enum(['inventory','supplier','crop','area','incident','task','purchase']),id:z.string().min(1).max(120),expectedUpdatedAt:z.string().min(1),reason:z.string().trim().min(5).max(500)});
export type ManagedRemoval=z.infer<typeof schema>;
export async function removeManagedRowTx(input:ManagedRemoval,actor:StaffProfile){
 const v=schema.parse(input),stamp=new Date().toISOString();
 if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,permissions[v.kind],!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(Error('Akses ditolak.'),{status:403});
 const check=<T extends {updatedAt?:string;createdAt:string}>(r:T|undefined):T=>{if(!r)throw Error('Catatan tidak ditemukan.');if((r.updatedAt??r.createdAt)!==v.expectedUpdatedAt)throw Error('Data berubah. Muat ulang.');return r;};
 const audit=(row:unknown)=>writeAuditLog(actor,'REMOVE_MANAGED_'+v.kind.toUpperCase(),v.kind,v.id,JSON.stringify({reason:v.reason,before:row}));
 return db.transaction('rw',[db.inventoryItems,db.suppliers,db.crops,db.areas,db.incidents,db.incidentHistory,db.tasks,db.notifications,db.purchases,db.plantingCycles,db.nurseryBatches,db.salesOrders,db.cashTransactions,db.inventoryMovements,db.auditLogs],async()=>{
  switch(v.kind){
   case 'inventory':{const r=check(await db.inventoryItems.get(v.id));if(!r.isActive)throw Error('Barang sudah diarsipkan.');
    if(r.currentStock!==0)throw Error('Stok belum nol. Lakukan koreksi stok tercatat terlebih dahulu.');
    if(await db.purchases.filter(p=>!p.cancelledAt&&p.items.some(i=>i.inventoryItemId===r.id)&&(!p.inventoryReceived||p.paidAmountIdr<p.totalIdr)).count()||await db.salesOrders.filter(s=>s.items.some(i=>i.inventoryItemId===r.id)&&!s.inventoryDispatched&&s.orderStatus!=='DIBATALKAN').count())throw Error('Barang masih terkait pembelian atau pesanan aktif.');
    await db.inventoryItems.update(r.id,{isActive:false,updatedAt:stamp});await audit(r);break;}
   case 'supplier':{const r=check(await db.suppliers.get(v.id));if(!r.isActive)throw Error('Pemasok sudah diarsipkan.');
    if(await db.purchases.filter(p=>p.supplierId===r.id&&!p.cancelledAt&&(!p.inventoryReceived||p.paidAmountIdr<p.totalIdr)).count())throw Error('Pemasok memiliki pembelian belum selesai.');
    await db.suppliers.update(r.id,{isActive:false,updatedAt:stamp});await audit(r);break;}
   case 'crop':{const r=check(await db.crops.get(v.id));if(!r.isActive)throw Error('Komoditas sudah diarsipkan.');
    if(await db.plantingCycles.filter(c=>!c.isArchived&&c.cropVarietyId===r.id).count()||await db.nurseryBatches.filter(n=>n.cropVarietyId===r.id).count()||await db.salesOrders.filter(s=>!s.inventoryDispatched&&s.orderStatus!=='DIBATALKAN'&&s.items.some(i=>i.cropVarietyId===r.id)).count())throw Error('Komoditas masih terkait produksi atau pesanan; arsipkan sumber terkait dahulu.');
    await db.crops.update(r.id,{isActive:false,updatedAt:stamp});await audit(r);break;}
   case 'area':{const r=check(await db.areas.get(v.id));if(r.isArchived)throw Error('Area sudah diarsipkan.');
    if(r.occupiedHoles!==0||await db.plantingCycles.filter(c=>!c.isArchived&&c.areaId===r.id).count()||await db.nurseryBatches.filter(n=>n.nurseryAreaId===r.id).count())throw Error('Area masih terhubung dengan produksi.');
    await db.areas.update(r.id,{isArchived:true,updatedAt:stamp});await audit(r);break;}
   case 'incident':{const r=check(await db.incidents.get(v.id));if(await db.tasks.filter(t=>t.incidentId===r.id).count())throw Error('Temuan terkait tugas. Riwayat hubungan harus dipertahankan.');
    const history=await db.incidentHistory.filter(h=>h.incidentId===r.id).toArray();await db.incidentHistory.bulkDelete(history.map(h=>h.id));await db.incidents.delete(r.id);await audit({row:r,history});break;}
   case 'task':{const r=check(await db.tasks.get(v.id));if(['SELESAI','DIBATALKAN'].includes(r.status))throw Error('Tugas selesai atau batal dipertahankan sebagai riwayat.');await db.tasks.update(r.id,{status:'DIBATALKAN',updatedAt:stamp});const reminders=await db.notifications.filter(n=>n.taskId===r.id&&!!n.scheduledAt).toArray();await db.notifications.bulkPut(reminders.map(n=>({...n,cancelledAt:stamp})));await audit(r);break;}
   case 'purchase':{const r=check(await db.purchases.get(v.id));if(r.cancelledAt||!canCorrectPurchaseDraft(r)||await db.cashTransactions.filter(c=>c.purchaseId===r.id).count()||await db.inventoryMovements.filter(m=>m.referenceId===r.id).count())throw Error('Pembelian sudah diproses. Balikkan pembayaran atau koreksi stok melalui alur terkait; riwayat dipertahankan.');
    await db.purchases.update(r.id,{cancelledAt:stamp,updatedAt:stamp});await audit(r);break;}
  }
 });
}
