import {db} from './db';
import {applyInvoicePaymentStatus,writeAuditLog} from './engine';
import {hasPermission,type Permission} from '@/domain/policies';
import {calculateOutstandingReceivable} from '@/domain/calculations';
import {activeReturns,returnValue,returnableGrams,reverseSalesReturnSchema,salesReturnSchema,type ReverseSalesReturnInput,type SalesReturnInput} from '@/domain/salesReturns';
import type {InventoryItem,SalesOrder,StaffProfile} from '@/types/entities';
import {generateId} from '@/utils/id';
import {formatCurrency,getJakartaToday} from '@/utils/format';
function need(actor:StaffProfile,p:Permission){if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,p,!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});}
const tables=()=>[db.salesOrders,db.invoices,db.inventoryItems,db.inventoryMovements,db.auditLogs];
async function invoiceOf(o:SalesOrder){
 const inv=o.groupedInvoiceId?await db.invoices.get(o.groupedInvoiceId):(await db.invoices.where('salesOrderId').equals(o.id).toArray()).find(i=>!i.supersededByInvoiceId);
 if(!inv||inv.billingCancelled||inv.supersededByInvoiceId)throw new Error('Invoice pesanan ini tidak aktif.');return inv;
}
async function move(o:SalesOrder,returnId:string,items:SalesReturnInput['items'],direction:'IN'|'OUT',date:string,note:string,actor:StaffProfile,stamp:string){
 const grams=new Map<string,number>();
 for(const i of items){const id=o.items[i.lineIndex].inventoryItemId;if(!id)throw new Error('Barang stok untuk baris ini belum ditentukan.');grams.set(id,(grams.get(id)??0)+i.quantityGrams);}
 for(const [id,g] of grams){
  const item:InventoryItem|undefined=await db.inventoryItems.get(id);if(!item||!['gram','kg'].includes(item.unit))throw new Error('Item stok hasil panen tidak valid.');
  const quantity=item.unit==='kg'?g/1000:g,next=Math.round((item.currentStock+(direction==='IN'?quantity:-quantity))*1000)/1000;
  if(next<0)throw new Error('Barang retur '+item.name+' sudah terpakai, jadi retur ini tidak bisa dibatalkan.');
  await db.inventoryMovements.add({id:generateId(),itemId:id,movementDate:date,type:'RETURN',direction,quantity,referenceType:'sales_returns',referenceId:o.id,idempotencyKey:'sales_return:'+returnId+':'+direction+':'+id,actorId:actor.id,notes:(o.orderCode+': '+note).slice(0,500),createdAt:stamp});
  await db.inventoryItems.update(id,{currentStock:next,updatedAt:stamp});
 }
}
/** Barang yang kembali dari pelanggan: stok bertambah bila masih layak, tagihan berkurang bila diminta. Kas tidak pernah berubah di sini. */
export async function recordSalesReturnTx(input:SalesReturnInput,actor:StaffProfile):Promise<SalesOrder>{
 need(actor,'sales.manage');const v=salesReturnSchema.parse(input),sig=JSON.stringify(v);if(v.restock)need(actor,'inventory.manage');
 return db.transaction('rw',tables(),async()=>{
  const o=await db.salesOrders.get(v.salesOrderId);if(!o||o.recordingVersion!==2||o.orderStatus==='DIBATALKAN')throw new Error('Pesanan tidak tersedia.');
  const prior=o.returnEntries?.find(r=>r.id===v.requestId);if(prior){if(prior.actorId===actor.id&&prior.signature===sig)return o;throw new Error('Identitas retur sudah digunakan.');}
  if(v.returnDate<o.orderDate)throw new Error('Tanggal retur lebih awal dari tanggal pesanan.');
  for(const i of v.items){const l=o.items[i.lineIndex];if(!l||i.quantityGrams>returnableGrams(o,i.lineIndex))throw new Error('Jumlah retur melebihi barang yang sudah dikirim.');if(l.priceBasis==='pack'&&(!l.packWeightGrams||i.quantityGrams%l.packWeightGrams))throw new Error('Retur pack harus dalam jumlah kemasan utuh.');}
  const stamp=new Date().toISOString();let creditIdr=0;
  if(v.credit){
   const before=o.items.flatMap((_,k)=>{const g=activeReturns(o).filter(r=>r.creditIdr>0).reduce((n,r)=>n+r.items.filter(i=>i.lineIndex===k).reduce((s,i)=>s+i.quantityGrams,0),0);return g?[{lineIndex:k,quantityGrams:g}]:[];}),inv=await invoiceOf(o);
   // Dihitung sebagai selisih kumulatif supaya pembulatan beberapa retur tidak pernah melebihi nilai barangnya.
   creditIdr=Math.max(0,returnValue(o,[...before,...v.items])-returnValue(o,before));
   const left=calculateOutstandingReceivable(inv);
   if(creditIdr>left)throw new Error('Sisa tagihan tinggal '+formatCurrency(left)+', lebih kecil dari nilai retur '+formatCurrency(creditIdr)+'. Matikan potong tagihan, lalu catat uang yang dikembalikan di Pengeluaran.');
   const next={...inv,creditAmountIdr:inv.creditAmountIdr+creditIdr,updatedAt:stamp};await db.invoices.put(next);await applyInvoicePaymentStatus(next,next.paidAmountIdr,stamp);
  }
  if(v.restock)await move(o,v.requestId,v.items,'IN',v.returnDate,v.reason,actor,stamp);
  const current=(await db.salesOrders.get(o.id))!,next:SalesOrder={...current,returnEntries:[...(o.returnEntries??[]),{id:v.requestId,returnDate:v.returnDate,actorId:actor.id,signature:sig,reason:v.reason,restock:v.restock,creditIdr,items:v.items}],updatedAt:stamp};
  await db.salesOrders.put(next);await writeAuditLog(actor,'RECORD_SALES_RETURN','sales_orders',o.id,'Retur '+o.orderCode+(creditIdr?', tagihan berkurang '+formatCurrency(creditIdr):'')+': '+v.reason);return next;
 });
}
export async function reverseSalesReturnTx(input:ReverseSalesReturnInput,actor:StaffProfile):Promise<SalesOrder>{
 need(actor,'sales.manage');const v=reverseSalesReturnSchema.parse(input);
 return db.transaction('rw',tables(),async()=>{
  const o=await db.salesOrders.get(v.salesOrderId),r=o?.returnEntries?.find(x=>x.id===v.returnId);if(!o||!r)throw new Error('Retur tidak ditemukan.');if(r.reversal)return o;
  if(r.restock)need(actor,'inventory.manage');const stamp=new Date().toISOString(),date=getJakartaToday();
  if(r.restock)await move(o,r.id,r.items,'OUT',date,'Pembatalan retur, '+v.reason,actor,stamp);
  if(r.creditIdr){const inv=await invoiceOf(o);if(inv.creditAmountIdr<r.creditIdr)throw new Error('Potongan invoice tidak cocok dengan retur ini.');const next={...inv,creditAmountIdr:inv.creditAmountIdr-r.creditIdr,updatedAt:stamp};await db.invoices.put(next);await applyInvoicePaymentStatus(next,next.paidAmountIdr,stamp);}
  const current=(await db.salesOrders.get(o.id))!,next:SalesOrder={...current,returnEntries:o.returnEntries!.map(x=>x.id===r.id?{...x,reversal:{date,actorId:actor.id,reason:v.reason}}:x),updatedAt:stamp};
  await db.salesOrders.put(next);await writeAuditLog(actor,'REVERSE_SALES_RETURN','sales_orders',o.id,'Pembatalan retur '+o.orderCode+': '+v.reason);return next;
 });
}
