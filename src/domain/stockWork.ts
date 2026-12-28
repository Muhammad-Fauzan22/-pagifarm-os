import type {InventoryItem,InventoryMovement,InventoryUnit,MovementType} from '@/types/entities';

export const MOVEMENT_LABELS:Record<MovementType,string>={PURCHASE_RECEIPT:'Pembelian diterima',OPERATIONAL_USE:'Dipakai',HARVEST_RECEIPT:'Hasil panen',SALES_DISPATCH:'Dikirim ke pelanggan',STOCK_ADJUSTMENT:'Koreksi hitungan',DISPOSAL:'Rusak atau dibuang',RETURN:'Retur',TRANSFER:'Pindah tempat'};
export const movementLabel=(m:Pick<InventoryMovement,'type'|'referenceType'>)=>m.type==='PURCHASE_RECEIPT'&&m.referenceType==='supplier_receipts'?'Kiriman pemasok':MOVEMENT_LABELS[m.type];
const DISCRETE:InventoryUnit[]=['gram','pcs','pack','lembar','botol','roll','slab'];
const QTY=new Intl.NumberFormat('id-ID',{maximumFractionDigits:3});
export const formatQty=(n:number)=>QTY.format(n);
export const stepFor=(unit:InventoryUnit)=>DISCRETE.includes(unit)?1:0.001;
/** Jumlah sesuai satuan, paling banyak tiga angka desimal. */
export function stockQuantity(raw:string,item:Pick<InventoryItem,'name'|'unit'>,allowZero=false):number{
 const n=Number(raw.trim().replace(',','.')),milli=Math.round(n*1000);
 if(!raw.trim()||!Number.isFinite(n)||n<0||!allowZero&&n===0||Math.abs(n*1000-milli)>1e-6)throw new Error('Jumlah '+item.name+' belum benar.');
 if(stepFor(item.unit)===1&&milli%1000)throw new Error('Jumlah '+item.name+' harus angka bulat ('+item.unit+').');
 return milli/1000;
}
const CANCEL='batal:';
export const cancelKey=(id:string)=>CANCEL+id;
/** Catatan yang dibatalkan dan pembatalannya saling meniadakan, jadi keduanya tidak ditampilkan. */
export function activeMovements(all:InventoryMovement[]):InventoryMovement[]{
 const cancelled=new Set(all.flatMap(m=>m.idempotencyKey?.startsWith(CANCEL)?[m.idempotencyKey.slice(CANCEL.length)]:[]));
 return all.filter(m=>!cancelled.has(m.id)&&!m.idempotencyKey?.startsWith(CANCEL));
}
/** Hanya catatan yang dibuat dari layar stok. Penerimaan, panen, dan pengiriman dikoreksi dari halamannya sendiri. */
export function cancelBlocked(m:InventoryMovement):string|{text:string;to:string;toLabel:string}|undefined{
 if(m.referenceType==='supplier_receipts')return {text:'Stok ini berasal dari kiriman pemasok. Perbaiki di Sortasi & Pengemasan.',to:'/pengemasan',toLabel:'Buka Sortasi'};
 if(m.type==='PURCHASE_RECEIPT'&&m.referenceType)return {text:'Stok ini berasal dari pembelian yang sudah diterima.',to:'/pembelian',toLabel:'Buka Pembelian'};
 if(m.type==='HARVEST_RECEIPT')return {text:'Stok ini berasal dari catatan panen. Perbaiki beratnya di Realisasi Panen.',to:'/realisasi-panen',toLabel:'Buka Panen'};
 if(m.type==='SALES_DISPATCH')return {text:'Stok ini berkurang karena pengiriman pesanan.',to:'/penjualan',toLabel:'Buka Penjualan'};
 return m.referenceType?'Stok ini dicatat otomatis dari halaman lain, jadi diperbaiki dari sana.':undefined;
}
/** Pemakaian pada hari pemakaian terakhir, untuk diisi ulang. */
export function lastUse(all:InventoryMovement[],items:InventoryItem[]):{itemId:string;quantity:string}[]{
 const active=new Set(items.filter(i=>i.isActive&&!i.stockInitializationPending).map(i=>i.id)),used=activeMovements(all).filter(m=>m.type==='OPERATIONAL_USE'&&active.has(m.itemId)),day=used.reduce((d,m)=>m.movementDate>d?m.movementDate:d,''),sum=new Map<string,number>();
 for(const m of used)if(m.movementDate===day)sum.set(m.itemId,Math.round(((sum.get(m.itemId)??0)+m.quantity)*1000)/1000);
 return [...sum].map(([itemId,q])=>({itemId,quantity:String(q)}));
}
