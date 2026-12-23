import type { CatalogProduct } from './websiteCms';
import type { InventoryItem } from '@/types/entities';
/** A ready fresh vegetable must map to the same mass-based master used by sales.
 * Drafts remain editable; no stock from the private master is published.
 */
export function catalogMappingError(product:Pick<CatalogProduct,'status'|'category'|'inventory_item_id'>,stock:Pick<InventoryItem,'id'|'category'|'unit'|'isActive'>|undefined):string|null{
 if(product.status!=='ready')return null;
 if(!stock?.isActive||stock.id!==product.inventory_item_id)return 'Item persediaan tidak aktif atau belum dipetakan.';
 if(product.category==='sayuran-segar'&&(stock.category!=='HASIL_PANEN'||!['gram','kg'].includes(stock.unit)))return 'Sayuran segar harus ditautkan ke hasil panen dengan satuan gram atau kg.';
 return null;
}
/** RPC business errors are whitelisted; don't expose arbitrary database messages. */
export function cmsRpcError(error:{code?:string;message?:string}):{status:number;message:string}{
 if(error.code==='40001')return {status:409,message:'Revisi CMS berubah. Muat ulang draf sebelum menyimpan.'};
 if(error.code==='42501')return {status:403,message:'Akses CMS ditolak.'};
 const safe=['Item persediaan tidak aktif atau belum dipetakan','Konten tidak ditemukan','Grup tidak valid','ID tidak valid'];
 if(error.code==='P0001'&&error.message&&safe.includes(error.message))return {status:400,message:error.message+'.'};
 return {status:503,message:'Website Manager belum tersedia atau penyimpanan gagal.'};
}
