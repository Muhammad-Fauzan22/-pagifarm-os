import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {hasPermission,type Permission} from '@/domain/policies';
import {customerSchema} from '@/domain/validation';
import {generateId} from '@/utils/id';
import {getJakartaToday} from '@/utils/format';
import type {StaffProfile} from '@/types/entities';
const key=z.string().trim().min(1).max(120);
const stamp=z.string().min(1).max(100);
const milli=z.number().int().min(0).max(1_000_000_000);
const need=(a:StaffProfile,p:Permission)=>{if(!a.isActive||a.mustChangePassword||!hasPermission(a.role,p,!!a.financeDelegated,a.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});};
const nextStamp=(prior:string)=>new Date(Math.max(Date.now(),(Date.parse(prior)||0)+1)).toISOString();
const stale=()=>{throw Object.assign(new Error('Data sudah berubah. Tutup editor, periksa baris terbaru, lalu coba lagi.'),{status:409});};
const customerEdit=z.strictObject({id:key,expectedUpdatedAt:stamp,fields:customerSchema.strict()});
export type CustomerEdit=z.input<typeof customerEdit>;
export async function updateCustomerMasterTx(input:CustomerEdit,actor:StaffProfile){
 need(actor,'customers.manage');const v=customerEdit.parse(input);
 return db.transaction('rw',[db.customers,db.auditLogs],async()=>{
  const old=await db.customers.get(v.id);if(!old)throw new Error('Pelanggan tidak ditemukan.');
  if(old.updatedAt!==v.expectedUpdatedAt)stale();
  const next={...old,...v.fields,name:v.fields.name.trim(),updatedAt:nextStamp(old.updatedAt)};
  if(next.name.length<2)throw new Error('Nama pelanggan wajib diisi.');
  await db.customers.put(next);await writeAuditLog(actor,'UPDATE_CUSTOMER','customers',old.id,'Data pelanggan '+old.customerCode+' diperbarui; faktur historis tidak berubah.');return next;
 });
}
const supplierEdit=z.strictObject({id:key,expectedUpdatedAt:stamp,fields:z.strictObject({name:z.string().trim().min(2).max(120),contactPerson:z.string().trim().max(120),phone:z.string().trim().max(30),address:z.string().trim().max(300),category:z.string().trim().max(120)})});
export type SupplierEdit=z.input<typeof supplierEdit>;
export async function updateSupplierMasterTx(input:SupplierEdit,actor:StaffProfile){
 need(actor,'purchasing.manage');const v=supplierEdit.parse(input);
 return db.transaction('rw',[db.suppliers,db.auditLogs],async()=>{
  const old=await db.suppliers.get(v.id);if(!old)throw new Error('Pemasok tidak ditemukan.');
  if((old.updatedAt??old.createdAt)!==v.expectedUpdatedAt)stale();
  const next={...old,...v.fields,updatedAt:nextStamp(old.updatedAt??old.createdAt)};await db.suppliers.put(next);
  await writeAuditLog(actor,'UPDATE_SUPPLIER','suppliers',old.id,'Data pemasok diperbarui.');return next;
 });
}
const inventoryEdit=z.strictObject({id:key,expectedUpdatedAt:stamp,expectedStockMilli:milli,fields:z.strictObject({sku:z.string().trim().min(1).max(40),name:z.string().trim().min(2).max(120),minStockMilli:milli,storageLocation:z.string().trim().max(120),notes:z.string().trim().max(500),expiryDate:z.iso.date().nullable().optional()}),stockCorrection:z.strictObject({requestId:z.uuid(),targetMilli:milli,reason:z.string().trim().min(5).max(500)}).nullable()});
export type InventoryEdit=z.input<typeof inventoryEdit>;
const toMilli=(n:number)=>{const m=Math.round(n*1000);if(!Number.isSafeInteger(m)||m<0||Math.abs(n*1000-m)>0.000001)throw new Error('Saldo atau satuan historis belum konsisten.');return m;};
export async function updateInventoryMasterTx(input:InventoryEdit,actor:StaffProfile){
 need(actor,'inventory.manage');const v=inventoryEdit.parse(input);
 return db.transaction('rw',[db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
  const old=await db.inventoryItems.get(v.id);if(!old)throw new Error('Barang tidak ditemukan.');
  if(old.updatedAt!==v.expectedUpdatedAt||toMilli(old.currentStock)!==v.expectedStockMilli)stale();
  const sku=v.fields.sku.toUpperCase();
  if((await db.inventoryItems.toArray()).some(i=>i.id!==old.id&&i.sku.toUpperCase()===sku))throw new Error('SKU sudah digunakan.');
  const discrete=['gram','pcs','pack','lembar','botol','roll','slab'].includes(old.unit);
  if(discrete&&v.fields.minStockMilli%1000)throw new Error('Jumlah minimum harus utuh sesuai satuan.');
  const now=nextStamp(old.updatedAt);let current=old.currentStock;
  if(v.stockCorrection){
   if(!old.isActive)throw new Error('Barang tidak aktif.');
   const c=v.stockCorrection,target=c.targetMilli,previous=toMilli(old.currentStock);
   if(discrete&&target%1000)throw new Error('Saldo aktual harus utuh sesuai satuan.');
   const movements=await db.inventoryMovements.where('itemId').equals(old.id).toArray();
   const balance=movements.reduce((n,m)=>n+(m.direction==='IN'?1:-1)*toMilli(m.quantity),toMilli(old.openingBalance));
   if(balance!==previous)throw new Error('Saldo dan riwayat mutasi berbeda. Rekonsiliasi historis diperlukan sebelum koreksi.');
   const delta=target-previous;
   if(delta){
    const idem='stock-row-correction:'+c.requestId;
    if(await db.inventoryMovements.where('idempotencyKey').equals(idem).first())throw new Error('Koreksi ini telah tercatat.');
    const movement={id:generateId(),itemId:old.id,movementDate:getJakartaToday(),type:'STOCK_ADJUSTMENT' as const,direction:(delta>0?'IN':'OUT') as 'IN'|'OUT',quantity:Math.abs(delta)/1000,idempotencyKey:idem,actorId:actor.id,notes:c.reason,createdAt:now};
    await db.inventoryMovements.add(movement);await writeAuditLog(actor,'STOCK_COUNT_CORRECTION','inventory_movements',movement.id,'Koreksi stok '+old.sku+' dari '+previous/1000+' ke '+target/1000+' '+old.unit+': '+c.reason);
    current=target/1000;
   }
  }
  const next={...old,sku,name:v.fields.name,minStock:v.fields.minStockMilli/1000,storageLocation:v.fields.storageLocation,notes:v.fields.notes,expiryDate:v.fields.expiryDate===undefined?old.expiryDate:v.fields.expiryDate??undefined,currentStock:current,stockInitializationPending:v.stockCorrection?false:old.stockInitializationPending,updatedAt:now};
  await db.inventoryItems.put(next);await writeAuditLog(actor,'UPDATE_INVENTORY_MASTER','inventory_items',old.id,'Data master barang diperbarui; satuan dan saldo awal dipertahankan.');return next;
 });
}
