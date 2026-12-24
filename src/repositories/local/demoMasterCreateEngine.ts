import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {hasPermission,type Permission} from '@/domain/policies';
import {generateId} from '@/utils/id';
import type {StaffProfile} from '@/types/entities';
const need=(a:StaffProfile,p:Permission)=>{if(!a.isActive||a.mustChangePassword||!hasPermission(a.role,p,!!a.financeDelegated,a.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});};
// Mode demo lokal. Mode cloud tetap memakai perintah server dengan validasi yang setara.
const optionalText=(max:number)=>z.string().trim().max(max).optional().transform(v=>v||undefined);
const supplierCreate=z.object({name:z.string().trim().min(1).max(120),contactPerson:optionalText(120),phone:optionalText(30),address:optionalText(300)});
export async function createSupplierTx(input:z.input<typeof supplierCreate>,actor:StaffProfile):Promise<void>{
 need(actor,'purchasing.manage');const v=supplierCreate.parse(input),id=generateId(),now=new Date().toISOString();
 await db.transaction('rw',[db.suppliers,db.auditLogs],async()=>{await db.suppliers.add({...v,id,isActive:true,createdAt:now,updatedAt:now});await writeAuditLog(actor,'CREATE_SUPPLIER','suppliers',id,'Pemasok ditambahkan.');});
}
const inventoryCreate=z.object({sku:z.string().trim().min(1).max(40).transform(v=>v.toUpperCase()),name:z.string().trim().min(1).max(120),category:z.enum(['BENIH','NUTRISI_A','NUTRISI_B','ROCKWOOL','NET_POT','KEMASAN','KEBERSIHAN','POMPA','SUKU_CADANG','PERALATAN','BAHAN_PERAWATAN','HASIL_PANEN']),unit:z.enum(['gram','kg','ml','liter','pcs','pack','lembar','botol','roll','slab']),minStock:z.number().min(0),storageLocation:optionalText(120),expiryDate:z.union([z.iso.date(),z.literal('')]).optional().transform(v=>v||undefined)});
export async function createInventoryItemTx(input:{sku:string;name:string;category:string;unit:string;minStock:number;storageLocation?:string;expiryDate?:string},actor:StaffProfile):Promise<void>{
 need(actor,'inventory.manage');const v=inventoryCreate.parse(input),id=generateId(),now=new Date().toISOString();
 await db.transaction('rw',[db.inventoryItems,db.auditLogs],async()=>{
  if((await db.inventoryItems.toArray()).some(i=>i.sku.toUpperCase()===v.sku))throw new Error('SKU sudah digunakan.');
  await db.inventoryItems.add({...v,id,storageLocation:v.storageLocation??'',openingBalance:0,currentStock:0,purchasePriceIdr:0,isActive:true,createdAt:now,updatedAt:now});
  await writeAuditLog(actor,'CREATE_INVENTORY','inventory_items',id,v.sku);
 });
}
