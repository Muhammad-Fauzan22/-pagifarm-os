import {db} from './db';
import {writeAuditLog} from './engine';
import {packingSiblings} from './packingSource';
import {hasPermission,type Permission} from '@/domain/policies';
import {isProduceStock,mayEditReceipt,sameProduceName,postSupplierReceiptSchema,receiptUsableGrams,removeSupplierReceiptSchema,supplierReceiptSchema,type PostSupplierReceiptInput,type RemoveSupplierReceiptInput,type SupplierReceiptInput} from '@/domain/supplierReceipts';
import type {CropVariety,InventoryItem,StaffProfile,Supplier,SupplierReceipt} from '@/types/entities';
import {generateCode,generateId} from '@/utils/id';
import {getJakartaToday} from '@/utils/format';
function need(actor:StaffProfile,p:Permission){if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,p,!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});}
const tables=()=>[db.supplierReceipts,db.suppliers,db.purchases,db.crops,db.packingBatches,db.inventoryItems,db.inventoryMovements,db.auditLogs];
const after=(previous:string)=>new Date(Math.max(Date.now(),(Date.parse(previous)||0)+1)).toISOString();
async function moveStock(r:SupplierReceipt,direction:'IN'|'OUT',date:string,idempotencyKey:string,notes:string,actor:StaffProfile,stamp:string){
 const item=r.inventoryItemId?await db.inventoryItems.get(r.inventoryItemId):undefined;
 if(!item||direction==='IN'&&!isProduceStock(item)||!['kg','gram'].includes(item.unit))throw new Error('Pilih stok hasil panen aktif dengan satuan kg atau gram.');
 if(await db.inventoryMovements.where('idempotencyKey').equals(idempotencyKey).first())throw new Error('Stok untuk kiriman ini sudah pernah dicatat. Muat ulang halaman.');
 const factor=item.unit==='kg'?1000:1,raw=item.currentStock*factor,old=Math.round(raw),grams=receiptUsableGrams(r),next=old+(direction==='IN'?grams:-grams);
 if(!Number.isSafeInteger(old)||old<0||Math.abs(raw-old)>0.000001||!Number.isSafeInteger(next))throw new Error('Saldo stok '+item.name+' tidak konsisten.');
 if(next<0)throw new Error('Stok '+item.name+' tidak cukup, karena sebagian sudah dikirim atau dipakai. Kiriman ini tidak bisa dihapus.');
 await db.inventoryMovements.add({id:generateId(),itemId:item.id,movementDate:date,type:direction==='IN'?'PURCHASE_RECEIPT':'STOCK_ADJUSTMENT',quantity:grams/factor,direction,referenceType:'supplier_receipts',referenceId:r.id,idempotencyKey,actorId:actor.id,notes,createdAt:stamp});
 await db.inventoryItems.update(item.id,{currentStock:next/factor,updatedAt:stamp});
}
/** Kiriman yang sama bisa saja sudah diterima lewat Pembelian, dan stoknya tidak boleh bertambah dua kali. */
async function notFromPurchase(supplierId:string,itemId:string,date:string){
 for(const m of await db.inventoryMovements.where('itemId').equals(itemId).toArray()){
  if(m.referenceType!=='purchases'||m.direction!=='IN'||m.movementDate!==date)continue;
  const p=m.referenceId?await db.purchases.get(m.referenceId):undefined;
  if(p?.supplierId===supplierId)throw new Error('Barang dari pemasok ini pada tanggal yang sama sudah masuk stok lewat Pembelian '+p.purchaseCode+'. Pilih “Stok belum ditambah” supaya tidak terhitung dua kali.');
 }
}
async function supplierFor(v:SupplierReceiptInput,actor:StaffProfile,stamp:string):Promise<Supplier>{
 if(v.supplierId){const s=await db.suppliers.get(v.supplierId);if(!s?.isActive)throw new Error('Pemasok tidak aktif atau tidak ditemukan.');return s;}
 const same=(await db.suppliers.toArray()).find(s=>s.isActive&&s.name.trim().toLowerCase()===v.supplierName.toLowerCase());if(same)return same;
 const s:Supplier={id:generateId(),name:v.supplierName,isActive:true,createdAt:stamp,updatedAt:stamp};
 await db.suppliers.add(s);await writeAuditLog(actor,'CREATE_SUPPLIER','suppliers',s.id,'Pemasok '+s.name+' ditambahkan dari Sortasi & Pengemasan.');return s;
}
/** Barang stok sayur dibuat dengan nama sayurannya bila belum ada, supaya petugas kemas tidak perlu ke Persediaan dulu. */
async function stockFor(v:{inventoryItemId:string|null;createStock:boolean},crop:CropVariety,actor:StaffProfile,stamp:string):Promise<string|null>{
 if(!v.createStock)return v.inventoryItemId;
 const all=await db.inventoryItems.toArray(),same=all.find(i=>isProduceStock(i)&&sameProduceName(i.name,crop.varietyName));if(same)return same.id;
 const skus=new Set(all.map(i=>i.sku));let n=1;while(skus.has(generateCode('SAYUR',n)))n++;
 const item:InventoryItem={id:generateId(),sku:generateCode('SAYUR',n),name:crop.varietyName,category:'HASIL_PANEN',unit:'kg',openingBalance:0,currentStock:0,minStock:0,storageLocation:'',purchasePriceIdr:0,isActive:true,createdAt:stamp,updatedAt:stamp};
 await db.inventoryItems.add(item);await writeAuditLog(actor,'CREATE_INVENTORY','inventory_items',item.id,item.sku+' '+item.name+' dibuat dari Sortasi & Pengemasan.');return item.id;
}
const sameRequest=(r:SupplierReceipt,v:SupplierReceiptInput,actor:StaffProfile)=>r.responsibleId===actor.id&&(v.supplierId===null||r.supplierId===v.supplierId)&&r.cropVarietyId===v.cropVarietyId&&r.receivedDate===v.receivedDate&&r.receivedGrams===v.receivedGrams&&r.rejectedGrams===v.rejectedGrams&&(v.createStock?!!r.initialInventoryItemId:r.initialInventoryItemId===v.inventoryItemId)&&(r.notes??'')===v.notes;
export async function recordSupplierReceiptTx(input:SupplierReceiptInput,actor:StaffProfile):Promise<SupplierReceipt>{
 need(actor,'packing.manage');const v=supplierReceiptSchema.parse(input);
 return db.transaction('rw',tables(),async()=>{
  const prior=await db.supplierReceipts.get(v.requestId);
  if(prior){if(sameRequest(prior,v,actor))return prior;throw new Error('Identitas pengiriman sudah digunakan.');}
  const deleted=await db.auditLogs.filter(a=>a.action==='REMOVE_SUPPLIER_RECEIPT').toArray();
  if(deleted.some(a=>a.entityId===v.requestId))throw new Error('Kiriman ini sudah dihapus. Gunakan formulir baru.');
  const crop=await db.crops.get(v.cropVarietyId);if(!crop?.isActive)throw new Error('Komoditas tidak aktif atau tidak ditemukan.');
  const stamp=new Date().toISOString(),supplier=await supplierFor(v,actor,stamp),itemId=await stockFor(v,crop,actor,stamp);
  if(itemId)await notFromPurchase(supplier.id,itemId,v.receivedDate);
  const used=new Set([...(await db.supplierReceipts.toArray()).map(r=>r.receiptCode),...deleted.map(a=>a.summary.split(' ')[0])]);
  let n=used.size+1;while(used.has(generateCode('KRM',n,v.receivedDate)))n++;
  const r:SupplierReceipt={id:v.requestId,receiptCode:generateCode('KRM',n,v.receivedDate),supplierId:supplier.id,cropVarietyId:v.cropVarietyId,receivedDate:v.receivedDate,receivedGrams:v.receivedGrams,rejectedGrams:v.rejectedGrams,initialInventoryItemId:itemId,inventoryItemId:itemId,inventoryPosted:!!itemId,responsibleId:actor.id,notes:v.notes||undefined,createdAt:stamp,updatedAt:stamp};
  await db.supplierReceipts.add(r);
  if(r.inventoryItemId)await moveStock(r,'IN',r.receivedDate,'supplier-receipt-'+r.id,'Kiriman '+r.receiptCode+' dari '+supplier.name,actor,stamp);
  await writeAuditLog(actor,'RECORD_SUPPLIER_RECEIPT','supplier_receipts',r.id,r.receiptCode+' dari '+supplier.name+': '+r.receivedGrams+' g diterima, '+r.rejectedGrams+' g tidak layak jual; '+(r.inventoryPosted?'stok bertambah.':'stok belum bertambah.'));
  return r;
 });
}
async function checked(id:string,expected:string,actor:StaffProfile){
 const r=await db.supplierReceipts.get(id);
 if(!r||!mayEditReceipt(actor,r))throw Object.assign(new Error('Kiriman tidak ditemukan atau akses ditolak.'),{status:403});
 if(r.updatedAt!==expected)throw Object.assign(new Error('Kiriman berubah. Muat ulang halaman.'),{status:409});
 return r;
}
/** Menambahkan ke stok kiriman yang tadinya disimpan tanpa barang stok. */
export async function postSupplierReceiptStockTx(input:PostSupplierReceiptInput,actor:StaffProfile):Promise<SupplierReceipt>{
 need(actor,'packing.manage');const v=postSupplierReceiptSchema.parse(input);
 return db.transaction('rw',tables(),async()=>{
  const old=await checked(v.id,v.expectedUpdatedAt,actor);
  if(old.inventoryPosted)throw new Error('Kiriman ini sudah masuk stok.');
  if(!receiptUsableGrams(old))throw new Error('Tidak ada berat layak jual untuk ditambahkan ke stok.');
  const stamp=after(old.updatedAt),crop=await db.crops.get(old.cropVarietyId);if(!crop)throw new Error('Komoditas tidak ditemukan.');
  const itemId=await stockFor(v,crop,actor,stamp);if(!itemId)throw new Error('Pilih barang stok.');
  await notFromPurchase(old.supplierId,itemId,old.receivedDate);
  const r:SupplierReceipt={...old,inventoryItemId:itemId,inventoryPosted:true,updatedAt:stamp};
  await moveStock(r,'IN',getJakartaToday(),'supplier-receipt-'+r.id,'Kiriman '+r.receiptCode+' tanggal '+r.receivedDate,actor,stamp);
  await db.supplierReceipts.put(r);await writeAuditLog(actor,'POST_SUPPLIER_RECEIPT','supplier_receipts',r.id,r.receiptCode+' ditambahkan ke stok.');
  return r;
 });
}
export async function removeSupplierReceiptTx(input:RemoveSupplierReceiptInput,actor:StaffProfile):Promise<void>{
 need(actor,'packing.manage');const v=removeSupplierReceiptSchema.parse(input);
 await db.transaction('rw',tables(),async()=>{
  const r=await checked(v.id,v.expectedUpdatedAt,actor);
  if((await packingSiblings({supplierReceiptId:r.id})).length)throw new Error('Kiriman ini sudah dikemas. Hapus dulu batch kemasnya.');
  if(r.inventoryPosted)await moveStock(r,'OUT',getJakartaToday(),'supplier-receipt-removed-'+r.id,'Kiriman '+r.receiptCode+' dihapus: '+v.reason,actor,after(r.updatedAt));
  await db.supplierReceipts.delete(r.id);
  await writeAuditLog(actor,'REMOVE_SUPPLIER_RECEIPT','supplier_receipts',r.id,r.receiptCode+' '+JSON.stringify({reason:v.reason,before:r}));
 });
}
