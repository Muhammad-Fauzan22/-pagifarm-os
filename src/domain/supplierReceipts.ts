import {z} from 'zod';
import type {InventoryItem,StaffProfile,SupplierReceipt} from '@/types/entities';
import {isBusinessDate} from './dateRange';
import {hasPermission} from './policies';
import {getJakartaToday} from '@/utils/format';
const key=z.string().trim().min(1).max(120);
const reason=z.string().trim().min(5).max(500);
/** Pemasok dipilih dari daftar, atau ditulis namanya bila belum ada. */
export const supplierReceiptSchema=z.strictObject({
 requestId:z.uuid(),supplierId:key.nullable(),supplierName:z.string().trim().max(120),cropVarietyId:key,
 receivedDate:z.string().refine(isBusinessDate,'Tanggal terima tidak valid.').refine(v=>v<=getJakartaToday(),'Tanggal terima tidak boleh di masa depan.'),
 receivedGrams:z.number().int().min(1,'Isi berat yang diterima.').max(1_000_000_000),rejectedGrams:z.number().int().min(0).max(1_000_000_000),
 inventoryItemId:key.nullable(),createStock:z.boolean(),notes:z.string().trim().max(500),
}).refine(v=>v.supplierId!==null||v.supplierName.length>=2,'Pilih pemasok atau tulis namanya.')
 .refine(v=>v.rejectedGrams<=v.receivedGrams,'Berat tidak layak jual melebihi berat yang diterima.')
 .refine(v=>v.inventoryItemId===null||!v.createStock,'Pilih stok yang ada atau buat yang baru, tidak keduanya.')
 .refine(v=>v.inventoryItemId===null&&!v.createStock||v.receivedGrams>v.rejectedGrams,'Tidak ada berat layak jual untuk ditambahkan ke stok.');
export type SupplierReceiptInput=z.infer<typeof supplierReceiptSchema>;
export const postSupplierReceiptSchema=z.strictObject({id:key,expectedUpdatedAt:key,inventoryItemId:key.nullable(),createStock:z.boolean()}).refine(v=>v.createStock===(v.inventoryItemId===null),'Pilih barang stok.');
export type PostSupplierReceiptInput=z.infer<typeof postSupplierReceiptSchema>;
export const removeSupplierReceiptSchema=z.strictObject({id:key,expectedUpdatedAt:key,reason});
export type RemoveSupplierReceiptInput=z.infer<typeof removeSupplierReceiptSchema>;

export const receiptUsableGrams=(r:Pick<SupplierReceipt,'receivedGrams'|'rejectedGrams'>)=>r.receivedGrams-r.rejectedGrams;
export function mayEditReceipt(actor:StaffProfile,r:Pick<SupplierReceipt,'responsibleId'>):boolean{
 return actor.isActive&&!actor.mustChangePassword&&hasPermission(actor.role,'packing.manage',!!actor.financeDelegated,actor.permissionOverrides)&&(actor.role==='OWNER'||actor.role==='MANAGER'||r.responsibleId===actor.id);
}
export const isProduceStock=(i:InventoryItem)=>i.isActive&&i.category==='HASIL_PANEN'&&['kg','gram'].includes(i.unit);
export const NEW_STOCK='+';
const plain=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
export const sameProduceName=(a:string,b:string)=>plain(a)===plain(b);
/** Satu barang yang cocok langsung diusulkan. Bila belum ada, diusulkan membuat barangnya. Bila lebih dari satu, dipilih sendiri. */
export function suggestProduceStock(cropName:string,items:InventoryItem[]):string{
 const name=plain(cropName);if(!name)return '';
 const found=items.filter(i=>isProduceStock(i)&&plain(i.name).includes(name));
 return found.length===1?found[0].id:found.length?'':NEW_STOCK;
}
