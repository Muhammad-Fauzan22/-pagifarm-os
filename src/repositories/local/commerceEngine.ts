import { db } from './db';
import { writeAuditLog,createCashReversalInTx } from './engine';
import { hasPermission, type Permission } from '@/domain/policies';
import { generateId,generateCode } from '@/utils/id';
import { invoiceNumberFor } from '@/domain/invoicePayment';
import { addCalendarDays,getJakartaToday } from '@/utils/format';
import { cashV2Schema,type CashV2Input,salesV2Schema,dispatchSaleSchema,purchaseV2Schema,receivePurchaseSchema,payPurchaseSchema,reimbursePurchaseSchema,saleSubtotal,moneyFromMilli,totalMoney,type SalesV2Input,type DispatchSaleInput,type PurchaseV2Input,type ReceivePurchaseInput,type PayPurchaseInput,type ReimbursePurchaseInput } from '@/domain/commerceV2';
import {saleDraftCorrectionSchema,purchaseDraftCorrectionSchema,canCorrectSaleDraft,canCorrectPurchaseDraft,type SaleDraftCorrectionInput,type PurchaseDraftCorrectionInput,partialPurchaseReceiptSchema,partialSalesDispatchSchema,purchaseReceivedMilli,salesDispatchedGrams,reversePurchasePaymentSchema,reverseReimbursementSchema,type ReverseReimbursementInput,type PartialPurchaseReceiptInput,type PartialSalesDispatchInput,type ReversePurchasePaymentInput} from '@/domain/commerceV2';
import type { StaffProfile,SalesOrder,SalesOrderItem,Invoice,Purchase,PurchasePaymentEntry,InventoryItem,CashTransaction,Payment } from '@/types/entities';
function need(actor:StaffProfile,permission:Permission){
 if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,permission,!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});
}
const signature=(v:unknown)=>JSON.stringify(v);
function milli(n:number){
 const raw=n*1000,m=Math.round(raw);
 if(!Number.isSafeInteger(m)||m<0||Math.abs(raw-m)>.000001)throw new Error('Saldo stok belum konsisten.');
 return m;
}
const isDiscrete=(unit:InventoryItem['unit'])=>['gram','pcs','pack','lembar','botol','roll','slab'].includes(unit);
function checkStockUnit(item:InventoryItem,qty:number){
 if(isDiscrete(item.unit)&&qty%1000!==0)throw new Error('Jumlah '+item.name+' harus bulat sesuai satuan '+item.unit+'.');
}
async function postStock(item:InventoryItem,qty:number,direction:'IN'|'OUT',referenceType:'sales_orders'|'purchases',referenceId:string,date:string,actor:StaffProfile,stamp:string,code:string,eventId?:string){
 checkStockUnit(item,qty);
 const key=referenceType+':'+referenceId+':'+(eventId?eventId+':':'')+item.id;
 if(await db.inventoryMovements.where('idempotencyKey').equals(key).first())throw new Error('Mutasi referensi telah tercatat; status perlu diverifikasi.');
 const old=milli(item.currentStock);
 const next=old+(direction==='IN'?qty:-qty);
 if(!Number.isSafeInteger(next)||next<0)throw new Error('Stok tidak mencukupi atau tidak konsisten untuk '+item.name+'.');
 await db.inventoryMovements.add({id:generateId(),itemId:item.id,movementDate:date,type:direction==='IN'?'PURCHASE_RECEIPT':'SALES_DISPATCH',quantity:qty/1000,direction,referenceType,referenceId,idempotencyKey:key,actorId:actor.id,notes:code,createdAt:stamp});
 await db.inventoryItems.update(item.id,{currentStock:next/1000,updatedAt:stamp});
}
export async function createSalesV2Tx(input:SalesV2Input,actor:StaffProfile):Promise<{order:SalesOrder;invoice:Invoice}>{
 need(actor,'sales.manage');const v=salesV2Schema.parse(input),sig=signature(v);
 return db.transaction('rw',[db.customers,db.crops,db.inventoryItems,db.salesOrders,db.invoices,db.auditLogs],async()=>{
  const prior=await db.salesOrders.get(v.requestId);
  if(prior){
   const invoice=await db.invoices.where('salesOrderId').equals(prior.id).first();
   if(prior.recordingVersion===2&&prior.createdById===actor.id&&prior.requestSignature===sig&&invoice)return {order:prior,invoice};
   throw new Error('Identitas pengiriman sudah digunakan.');
  }
  const customer=await db.customers.get(v.customerId);
  if(!customer?.isActive||!Number.isSafeInteger(customer.paymentTermsDays)||customer.paymentTermsDays<0||customer.paymentTermsDays>3650)throw new Error('Pelanggan atau termin pembayaran tidak valid.');
  const lines:SalesOrderItem[]=[];
  for(const line of v.items){
   const crop=await db.crops.get(line.cropVarietyId);
   if(!crop?.isActive)throw new Error('Komoditas tidak aktif atau tidak ditemukan.');
   if(line.inventoryItemId){
    const stock=await db.inventoryItems.get(line.inventoryItemId);
    if(!stock?.isActive||stock.category!=='HASIL_PANEN'||!['gram','kg'].includes(stock.unit))throw new Error('Stok tujuan harus berupa hasil panen dalam gram atau kg.');
   }
   lines.push({...line,productName:crop.varietyName,quantityKg:line.quantityGrams/1000,priceBasis:line.packCount===null?'kg':'pack',subtotalIdr:saleSubtotal(line)});
  }
  const total=totalMoney(lines.map(l=>l.subtotalIdr),v.discountIdr,v.deliveryFeeIdr),stamp=new Date().toISOString(),seq=await db.salesOrders.count()+1;
  const order:SalesOrder={id:v.requestId,recordingVersion:2,requestSignature:sig,orderCode:generateCode('PJL',seq,v.orderDate),customerId:customer.id,orderDate:v.orderDate,deliveryDate:v.deliveryDate,items:lines,discountIdr:v.discountIdr,deliveryFeeIdr:v.deliveryFeeIdr,totalIdr:total,paymentTermsDays:customer.paymentTermsDays,orderStatus:'DIKONFIRMASI',paymentStatus:'BELUM_DIBAYAR',inventoryDispatched:false,notes:v.notes||undefined,createdById:actor.id,createdAt:stamp,updatedAt:stamp};
  const invoice:Invoice={id:generateId(),invoiceNumber:invoiceNumberFor(v.orderDate,(await db.invoices.toArray()).map(i=>i.invoiceNumber)),salesOrderId:order.id,customerId:customer.id,invoiceDate:v.orderDate,dueDate:addCalendarDays(v.orderDate,customer.paymentTermsDays),originalAmountIdr:total,paidAmountIdr:0,creditAmountIdr:0,createdAt:stamp,updatedAt:stamp};
  await db.salesOrders.add(order);await db.invoices.add(invoice);
  await writeAuditLog(actor,'CREATE_SALES_V2','sales_orders',order.id,'Pesanan '+order.orderCode+' dan '+invoice.invoiceNumber+' Rp '+total+'.');
  return {order,invoice};
 });
}
export async function dispatchSalesV2Tx(input:DispatchSaleInput,actor:StaffProfile):Promise<SalesOrder>{
 need(actor,'sales.manage');need(actor,'inventory.manage');const v=dispatchSaleSchema.parse(input);
 return db.transaction('rw',[db.salesOrders,db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
  const order=await db.salesOrders.get(v.salesOrderId);
  if(!order||order.recordingVersion!==2||['DIBATALKAN'].includes(order.orderStatus))throw new Error('Pesanan V2 tidak tersedia.');
  if(order.dispatchEntries?.length)throw new Error('Gunakan pengiriman bertahap untuk pesanan ini.');
  if(order.inventoryDispatched){
   if(order.actualDeliveryDate===v.deliveryDate&&order.items.length===v.stockTargets.length&&order.items.every((i,k)=>i.inventoryItemId===v.stockTargets[k]))return order;
   throw new Error('Pesanan sudah diposting.');
  }
  if(v.deliveryDate<order.orderDate||v.stockTargets.length!==order.items.length)throw new Error('Tanggal atau jumlah baris stok tidak sesuai.');
  const nextItems=order.items.map((line,i)=>{
   if(line.inventoryItemId&&line.inventoryItemId!==v.stockTargets[i])throw new Error('Stok yang telah dipilih tidak boleh diubah saat pengiriman.');
   if(!line.quantityGrams||!Number.isSafeInteger(line.quantityGrams))throw new Error('Berat pesanan belum valid.');
   return {...line,inventoryItemId:v.stockTargets[i]};
  });
  const grouped=new Map<string,number>();
  for(const line of nextItems)grouped.set(line.inventoryItemId,(grouped.get(line.inventoryItemId)??0)+line.quantityGrams!);
  const stamp=new Date().toISOString();
  for(const [id,grams] of grouped){
   const item=await db.inventoryItems.get(id);
   if(!item?.isActive||item.category!=='HASIL_PANEN'||!['gram','kg'].includes(item.unit))throw new Error('Item stok hasil panen tidak valid.');
   await postStock(item,grams*(item.unit==='kg'?1:1000),'OUT','sales_orders',order.id,v.deliveryDate,actor,stamp,order.orderCode);
  }
  const updated:SalesOrder={...order,items:nextItems,actualDeliveryDate:v.deliveryDate,inventoryDispatched:true,orderStatus:'DIKIRIM',updatedAt:stamp};
  await db.salesOrders.put(updated);await writeAuditLog(actor,'DISPATCH_SALES','sales_orders',order.id,'Pengiriman '+order.orderCode+'; stok dikeluarkan.');
  return updated;
 });
}
/** Sayur dari pemasok bisa sudah masuk stok lewat Sortasi & Pengemasan. Pembelian yang sama tidak boleh menambahnya lagi. */
async function notFromSorting(p:Purchase,itemId:string,date:string){
 const r=(await db.supplierReceipts.where('supplierId').equals(p.supplierId).toArray()).find(x=>x.inventoryPosted&&x.inventoryItemId===itemId&&x.receivedDate===date);
 if(r)throw new Error('Sayur dari pemasok ini pada tanggal yang sama sudah masuk stok lewat Sortasi & Pengemasan ('+r.receiptCode+'). Kosongkan tanggal terima supaya stoknya tidak bertambah dua kali.');
}
async function receiveLines(purchase:Purchase,date:string,actor:StaffProfile,stamp:string){
 for(const line of purchase.items){
  const item=await db.inventoryItems.get(line.inventoryItemId);
  if(!item?.isActive||item.unit!==line.unit)throw new Error('Item atau satuan pembelian tidak lagi valid.');
  await notFromSorting(purchase,item.id,date);
  await postStock(item,milli(line.quantity),'IN','purchases',purchase.id,date,actor,stamp,purchase.purchaseCode);
 }
}
export async function createPurchaseV2Tx(input:PurchaseV2Input,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');const v=purchaseV2Schema.parse(input),sig=signature(v);
 return db.transaction('rw',[db.purchases,db.suppliers,db.supplierReceipts,db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
  const prior=await db.purchases.get(v.requestId);
  if(prior){if(prior.recordingVersion===2&&prior.createdById===actor.id&&prior.requestSignature===sig)return prior;throw new Error('Identitas pengiriman sudah digunakan.');}
  const supplier=await db.suppliers.get(v.supplierId);
  if(!supplier?.isActive)throw new Error('Pemasok tidak aktif atau tidak ditemukan.');
  const lines:Purchase['items']=[];
  for(const line of v.items){
   const item=await db.inventoryItems.get(line.inventoryItemId);
   if(!item?.isActive)throw new Error('Item persediaan tidak aktif.');
   checkStockUnit(item,line.quantityMilli);
   lines.push({inventoryItemId:item.id,itemName:item.name,unit:item.unit,quantity:line.quantityMilli/1000,unitPriceIdr:line.unitPriceIdr,subtotalIdr:moneyFromMilli(line.quantityMilli,line.unitPriceIdr)});
  }
  const stamp=new Date().toISOString(),purchase:Purchase={id:v.requestId,recordingVersion:2,requestSignature:sig,initialReceivedDate:v.receivedDate,paymentEntries:[],purchaseCode:generateCode('PMB',await db.purchases.count()+1,v.purchaseDate),supplierId:supplier.id,purchaseDate:v.purchaseDate,receivedDate:v.receivedDate??undefined,items:lines,discountIdr:v.discountIdr,additionalCostIdr:v.additionalCostIdr,totalIdr:totalMoney(lines.map(i=>i.subtotalIdr),v.discountIdr,v.additionalCostIdr),paymentStatus:'BELUM_DIBAYAR',paidAmountIdr:0,inventoryReceived:!!v.receivedDate,idempotencyKey:'purchase:'+v.requestId,notes:v.notes||undefined,createdById:actor.id,createdAt:stamp};
  if(v.receivedDate){need(actor,'inventory.manage');await receiveLines(purchase,v.receivedDate,actor,stamp);}
  await db.purchases.add(purchase);await writeAuditLog(actor,'CREATE_PURCHASE_V2','purchases',purchase.id,'Pembelian '+purchase.purchaseCode+' Rp '+purchase.totalIdr+'.');
  return purchase;
 });
}
export async function receivePurchaseV2Tx(input:ReceivePurchaseInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');need(actor,'inventory.manage');const v=receivePurchaseSchema.parse(input);
 return db.transaction('rw',[db.purchases,db.supplierReceipts,db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.purchaseId);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");
  if(!p||p.recordingVersion!==2)throw new Error('Pembelian lama memerlukan verifikasi sebelum posting.');
  if(p.receiptEntries?.length)throw new Error('Gunakan penerimaan bertahap untuk pembelian ini.');
  if(p.inventoryReceived){if(p.receivedDate===v.receivedDate)return p;throw new Error('Barang telah diterima.');}
  if(v.receivedDate<p.purchaseDate)throw new Error('Tanggal terima sebelum pembelian.');
  await receiveLines(p,v.receivedDate,actor,new Date().toISOString());
  const next={...p,inventoryReceived:true,receivedDate:v.receivedDate};
  await db.purchases.put(next);await writeAuditLog(actor,'RECEIVE_PURCHASE','purchases',p.id,'Barang diterima untuk '+p.purchaseCode+'.');return next;
 });
}
async function postPurchaseCash(p:Purchase,id:string,date:string,amount:number,accountId:string,method:Payment['method'],actor:StaffProfile,description:string){
 const account=await db.financialAccounts.get(accountId);
 if(!account?.isActive)throw new Error('Akun kas tidak aktif.');
 const idem='purchase-cash:'+id;
 if(await db.cashTransactions.where('idempotencyKey').equals(idem).first())throw new Error('Kas telah diposting; verifikasi referensi transaksi.');
 const cash:CashTransaction={id:generateId(),transactionCode:generateCode('KAS',await db.cashTransactions.count()+1,date),transactionDate:date,type:'PENGELUARAN',category:'Pembelian Kebutuhan Kebun',description,amountIdr:amount,accountId,paymentMethod:method,supplierId:p.supplierId,purchaseId:p.id,responsibleId:actor.id,approvalStatus:'DISETUJUI',idempotencyKey:idem,createdAt:new Date().toISOString()};
 await db.cashTransactions.add(cash);
}
function validatePurchaseLedger(p:Purchase){
 if(p.recordingVersion!==2||!p.paymentEntries||!Number.isSafeInteger(p.paidAmountIdr)||!Number.isSafeInteger(p.totalIdr)||p.paidAmountIdr<0||p.paidAmountIdr>p.totalIdr||p.paymentEntries.some(e=>!Number.isSafeInteger(e.amountIdr)||e.amountIdr<=0)||p.paymentEntries.reduce((s,e)=>s+(e.reversal?0:e.amountIdr),0)!==p.paidAmountIdr)throw new Error('Pembelian lama atau saldo pembayaran perlu verifikasi terlebih dahulu.');
}
export async function payPurchaseV2Tx(input:PayPurchaseInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');const v=payPurchaseSchema.parse(input);
 if(v.source==='FARM_CASH')need(actor,'finance.manage');
 return db.transaction('rw',[db.purchases,db.staff,db.financialAccounts,db.cashTransactions,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.purchaseId);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");if(!p)throw new Error('Pembelian tidak ditemukan.');validatePurchaseLedger(p);
  const prev=p.paymentEntries!.find(e=>e.id===v.requestId);
  if(prev){if(prev.actorId===actor.id&&prev.amountIdr===v.amountIdr&&prev.paymentDate===v.paymentDate&&prev.source===v.source&&prev.cashAccountId===v.cashAccountId&&prev.paidByStaffId===v.paidByStaffId&&prev.method===v.method&&prev.notes===v.notes)return p;throw new Error('Identitas pembayaran sudah digunakan.');}
  if(v.paymentDate<p.purchaseDate||v.amountIdr>p.totalIdr-p.paidAmountIdr)throw new Error('Tanggal atau jumlah pembayarannya tidak valid.');
  if(v.paidByStaffId&&!(await db.staff.get(v.paidByStaffId))?.isActive)throw new Error('Pegawai pembayar tidak aktif.');
  if(v.cashAccountId)await postPurchaseCash(p,v.requestId,v.paymentDate,v.amountIdr,v.cashAccountId,v.method,actor,'Pembayaran pembelian '+p.purchaseCode);
  const entry:PurchasePaymentEntry={id:v.requestId,amountIdr:v.amountIdr,paymentDate:v.paymentDate,source:v.source,cashAccountId:v.cashAccountId,paidByStaffId:v.paidByStaffId,method:v.method,notes:v.notes,actorId:actor.id};
  const paid=p.paidAmountIdr+v.amountIdr,next:Purchase={...p,paidAmountIdr:paid,paymentStatus:paid===p.totalIdr?'LUNAS':'DIBAYAR_SEBAGIAN',paymentEntries:[...p.paymentEntries!,entry]};
  await db.purchases.put(next);await writeAuditLog(actor,'PAY_PURCHASE','purchases',p.id,'Pembayaran '+v.source+' Rp '+v.amountIdr+' untuk '+p.purchaseCode+'.');
  return next;
 });
}
export async function reimbursePurchaseV2Tx(input:ReimbursePurchaseInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');need(actor,'finance.manage');const v=reimbursePurchaseSchema.parse(input);
 return db.transaction('rw',[db.purchases,db.financialAccounts,db.cashTransactions,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.purchaseId);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");if(!p)throw new Error('Pembelian tidak ditemukan.');validatePurchaseLedger(p);
  const entry=p.paymentEntries!.find(e=>e.id===v.purchasePaymentId);
  if(!entry||entry.source!=='PERSONAL_MONEY'||v.reimburseDate<entry.paymentDate)throw new Error('Pembayaran dana pribadi atau tanggal tidak valid.');
  // A retry of a reimbursed-then-corrected entry is acknowledged, not reposted.
  const historical=entry.reversedReimbursements?.find(h=>h.id===v.requestId);
  if(historical){if(historical.accountId===v.cashAccountId&&historical.date===v.reimburseDate&&historical.method===v.method&&historical.actorId===actor.id)return p;throw new Error('Identitas reimburse sudah digunakan.');}
  if(entry.reversal)throw new Error('Pembayaran dana pribadi atau tanggal tidak valid.');
  if(entry.reimbursement){if(entry.reimbursement.id===v.requestId&&entry.reimbursement.accountId===v.cashAccountId&&entry.reimbursement.date===v.reimburseDate&&entry.reimbursement.method===v.method&&entry.reimbursement.actorId===actor.id)return p;throw new Error('Dana pribadi sudah diganti.');}
  await postPurchaseCash(p,v.requestId,v.reimburseDate,entry.amountIdr,v.cashAccountId,v.method,actor,'Reimburse dana pribadi '+p.purchaseCode+' / '+entry.paidByStaffId);
  const next={...p,paymentEntries:p.paymentEntries!.map(e=>e.id===entry.id?{...e,reimbursement:{id:v.requestId,date:v.reimburseDate,accountId:v.cashAccountId,method:v.method,actorId:actor.id}}:e)};
  await db.purchases.put(next);await writeAuditLog(actor,'REIMBURSE_PURCHASE','purchases',p.id,'Penggantian dana pribadi Rp '+entry.amountIdr+' untuk '+p.purchaseCode+'.');return next;
 });
}

export async function createCashV2Tx(input:CashV2Input,actor:StaffProfile):Promise<CashTransaction>{
 need(actor,'finance.manage');const v=cashV2Schema.parse(input);
 return db.transaction('rw',[db.cashTransactions,db.financialAccounts,db.auditLogs],async()=>{
  const prior=await db.cashTransactions.get(v.requestId);
  if(prior){
   if(prior.idempotencyKey==='cash-manual:'+v.requestId&&prior.responsibleId===actor.id&&prior.transactionDate===v.transactionDate&&prior.type===v.type&&prior.category===v.category&&prior.description===v.description&&prior.amountIdr===v.amountIdr&&prior.accountId===v.accountId&&(prior.destinationAccountId??null)===v.destinationAccountId&&prior.paymentMethod===v.paymentMethod)return prior;
   throw new Error('Identitas transaksi sudah digunakan.');
  }
  if(!(await db.financialAccounts.get(v.accountId))?.isActive||(v.destinationAccountId&&!(await db.financialAccounts.get(v.destinationAccountId))?.isActive))throw new Error('Akun kas tidak aktif.');
  const r:CashTransaction={id:v.requestId,transactionCode:generateCode('KAS',await db.cashTransactions.count()+1,v.transactionDate),transactionDate:v.transactionDate,type:v.type,category:v.category,description:v.description,amountIdr:v.amountIdr,accountId:v.accountId,destinationAccountId:v.destinationAccountId??undefined,paymentMethod:v.paymentMethod,responsibleId:actor.id,approvalStatus:'DISETUJUI',idempotencyKey:'cash-manual:'+v.requestId,createdAt:new Date().toISOString()};
  await db.cashTransactions.add(r);await writeAuditLog(actor,'CREATE_CASH_V2','cash_transactions',r.id,r.transactionCode+' Rp '+r.amountIdr+'.');return r;
 });
}

/** Receipt per actual shipment; no cash posting, no change to payable. */
export async function receivePurchasePartialTx(input:PartialPurchaseReceiptInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');need(actor,'inventory.manage');
 const v=partialPurchaseReceiptSchema.parse(input),sig=signature(v);
 return db.transaction('rw',[db.purchases,db.supplierReceipts,db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.purchaseId);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");
  if(!p||p.recordingVersion!==2)throw new Error('Pembelian lama memerlukan verifikasi sebelum posting.');
  const entries=p.receiptEntries??[],prior=entries.find(e=>e.id===v.requestId);
  if(prior){if(prior.actorId===actor.id&&prior.signature===sig)return p;throw new Error('Identitas penerimaan sudah digunakan.');}
  if(p.inventoryReceived||v.receivedDate<p.purchaseDate)throw new Error('Pembelian sudah diterima penuh atau tanggal tidak valid.');
  const stamp=new Date().toISOString();
  for(const receipt of v.items){
   const line=p.items.find(i=>i.inventoryItemId===receipt.inventoryItemId);
   if(!line)throw new Error('Barang bukan bagian pembelian ini.');
   const received=purchaseReceivedMilli(p,line.inventoryItemId),ordered=milli(line.quantity);
   if(!Number.isSafeInteger(received)||received<0||received+receipt.quantityMilli>ordered)throw new Error('Jumlah penerimaan melebihi sisa pesanan.');
   const item=await db.inventoryItems.get(line.inventoryItemId);
   if(!item?.isActive||item.unit!==line.unit)throw new Error('Item atau satuan pembelian tidak lagi valid.');
   await notFromSorting(p,item.id,v.receivedDate);
   await postStock(item,receipt.quantityMilli,'IN','purchases',p.id,v.receivedDate,actor,stamp,p.purchaseCode,v.requestId);
  }
  const next:Purchase={...p,receiptEntries:[...entries,{id:v.requestId,receivedDate:v.receivedDate,actorId:actor.id,signature:sig,items:v.items}]};
  next.inventoryReceived=next.items.every(i=>purchaseReceivedMilli(next,i.inventoryItemId)===milli(i.quantity));
  if(next.inventoryReceived)next.receivedDate=next.receiptEntries!.map(e=>e.receivedDate).sort().at(-1);
  await db.purchases.put(next);await writeAuditLog(actor,'RECEIVE_PURCHASE_PARTIAL','purchases',p.id,'Penerimaan '+p.purchaseCode+' ('+v.items.length+' baris); '+(next.inventoryReceived?'lengkap.':'sebagian.'));
  return next;
 });
}
/** Dispatch actual grams; pack sales require complete packs. Invoice unchanged. */
export async function dispatchSalesPartialTx(input:PartialSalesDispatchInput,actor:StaffProfile):Promise<SalesOrder>{
 need(actor,'sales.manage');need(actor,'inventory.manage');
 const v=partialSalesDispatchSchema.parse(input),sig=signature(v);
 return db.transaction('rw',[db.salesOrders,db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
  const o=await db.salesOrders.get(v.salesOrderId);
  if(!o||o.recordingVersion!==2||o.orderStatus==='DIBATALKAN')throw new Error('Pesanan V2 tidak tersedia.');
  const entries=o.dispatchEntries??[],prior=entries.find(e=>e.id===v.requestId);
  if(prior){if(prior.actorId===actor.id&&prior.signature===sig)return o;throw new Error('Identitas pengiriman sudah digunakan.');}
  if(o.inventoryDispatched||v.deliveryDate<o.orderDate)throw new Error('Pesanan sudah dikirim penuh atau tanggal tidak valid.');
  const nextItems=o.items.map(i=>({...i})),grouped=new Map<string,number>();
  for(const d of v.items){
   const line=nextItems[d.lineIndex];
   if(!line||!Number.isSafeInteger(line.quantityGrams)||!line.quantityGrams)throw new Error('Baris pesanan atau berat tidak valid.');
   const already=salesDispatchedGrams(o,d.lineIndex);
   if(!Number.isSafeInteger(already)||already<0||already+d.quantityGrams>line.quantityGrams)throw new Error('Berat pengiriman melebihi sisa pesanan.');
   if(line.priceBasis==='pack'&&(!line.packWeightGrams||d.quantityGrams%line.packWeightGrams!==0))throw new Error('Pengiriman pack harus dalam jumlah kemasan utuh.');
   if(line.inventoryItemId&&line.inventoryItemId!==d.inventoryItemId)throw new Error('Pemetaan stok yang sudah dipilih tidak boleh diubah.');
   line.inventoryItemId=d.inventoryItemId;
   grouped.set(d.inventoryItemId,(grouped.get(d.inventoryItemId)??0)+d.quantityGrams);
  }
  const stamp=new Date().toISOString();
  for(const [id,grams] of grouped){
   const item=await db.inventoryItems.get(id);
   if(!item?.isActive||item.category!=='HASIL_PANEN'||!['gram','kg'].includes(item.unit))throw new Error('Item stok hasil panen tidak valid.');
   await postStock(item,grams*(item.unit==='kg'?1:1000),'OUT','sales_orders',o.id,v.deliveryDate,actor,stamp,o.orderCode,v.requestId);
  }
  const next:SalesOrder={...o,items:nextItems,dispatchEntries:[...entries,{id:v.requestId,deliveryDate:v.deliveryDate,actorId:actor.id,signature:sig,items:v.items}],updatedAt:stamp};
  next.inventoryDispatched=next.items.every((i,k)=>salesDispatchedGrams(next,k)===i.quantityGrams);
  next.orderStatus=next.inventoryDispatched?'DIKIRIM':'DISIAPKAN';
  if(next.inventoryDispatched)next.actualDeliveryDate=next.dispatchEntries!.map(e=>e.deliveryDate).sort().at(-1);
  await db.salesOrders.put(next);await writeAuditLog(actor,'DISPATCH_SALES_PARTIAL','sales_orders',o.id,'Pengiriman '+o.orderCode+'; '+(next.inventoryDispatched?'lengkap.':'sebagian.'));
  return next;
 });
}
/** Correct a mistaken supplier payment without deleting prior records. Reimbursed personal
 * payments require separate reimbursement reconciliation; never silently reverse cash. */
export async function reversePurchasePaymentTx(input:ReversePurchasePaymentInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');need(actor,'finance.manage');const v=reversePurchasePaymentSchema.parse(input);
 return db.transaction('rw',[db.purchases,db.cashTransactions,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.purchaseId);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");if(!p)throw new Error('Pembelian tidak ditemukan.');validatePurchaseLedger(p);
  const entry=p.paymentEntries!.find(e=>e.id===v.purchasePaymentId);
  if(!entry)throw new Error('Pembayaran pemasok tidak ditemukan.');
  if(entry.reversal){if(entry.reversal.id===v.requestId&&entry.reversal.actorId===actor.id&&entry.reversal.reason===v.reason)return p;throw new Error('Pembayaran sudah dibalikkan.');}
  if(p.paymentEntries!.some(e=>e.reversal?.id===v.requestId))throw new Error('Identitas pembalikan sudah digunakan.');
  if(entry.reimbursement)throw new Error('Dana pribadi sudah diganti. Rekonsiliasi penggantian dana terlebih dahulu.');
  const today=getJakartaToday();
  if(entry.paymentDate>today||p.paidAmountIdr<entry.amountIdr)throw new Error('Saldo atau tanggal pembayaran tidak konsisten.');
  let cashReversalId:string|null=null;
  if(entry.source==='FARM_CASH'){
   const cash=await db.cashTransactions.where('idempotencyKey').equals('purchase-cash:'+entry.id).first();
   if(!cash||cash.purchaseId!==p.id||cash.supplierId!==p.supplierId||cash.transactionDate!==entry.paymentDate||cash.paymentMethod!==entry.method||cash.amountIdr!==entry.amountIdr||cash.accountId!==entry.cashAccountId||cash.type!=='PENGELUARAN'||cash.approvalStatus!=='DISETUJUI'||cash.isReversal||cash.reversalTransactionId)throw new Error('Referensi kas historis tidak konsisten. Perlu verifikasi.');
   cashReversalId=(await createCashReversalInTx(cash,v.reason,actor)).id;
  }
  const paid=p.paidAmountIdr-entry.amountIdr;
  const next:Purchase={...p,paidAmountIdr:paid,paymentStatus:paid===0?'BELUM_DIBAYAR':paid===p.totalIdr?'LUNAS':'DIBAYAR_SEBAGIAN',paymentEntries:p.paymentEntries!.map(e=>e.id===entry.id?{...e,reversal:{id:v.requestId,date:today,actorId:actor.id,reason:v.reason,cashReversalId}}:e)};
  await db.purchases.put(next);await writeAuditLog(actor,'REVERSE_PURCHASE_PAYMENT','purchases',p.id,'Pembalikan pembayaran pemasok Rp '+entry.amountIdr+' untuk '+p.purchaseCode+': '+v.reason);
  return next;
 });
}

/** Correct a wrongly recorded reimbursement, not a real refund. Supplier payable is unchanged.
 * Historical reimbursement and linked cash remain; another actual reimbursement uses a new request id. */
export async function reverseReimbursementTx(input:ReverseReimbursementInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');need(actor,'finance.manage');const v=reverseReimbursementSchema.parse(input);
 return db.transaction('rw',[db.purchases,db.cashTransactions,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.purchaseId);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");if(!p)throw new Error('Pembelian tidak ditemukan.');validatePurchaseLedger(p);
  const entry=p.paymentEntries!.find(e=>e.id===v.purchasePaymentId);
  if(!entry||entry.source!=='PERSONAL_MONEY')throw new Error('Pembayaran dana pribadi tidak ditemukan.');
  const previous=entry.reversedReimbursements??[],retry=previous.find(h=>h.correction.id===v.requestId);
  if(retry){if(retry.id===v.reimbursementId&&retry.correction.actorId===actor.id&&retry.correction.reason===v.reason)return p;throw new Error('Identitas koreksi sudah digunakan.');}
  if(p.paymentEntries!.some(e=>e.reversedReimbursements?.some(h=>h.correction.id===v.requestId)||e.reversal?.id===v.requestId))throw new Error('Identitas koreksi sudah digunakan.');
  const original=entry.reimbursement;
  if(entry.reversal||!original||original.id!==v.reimbursementId)throw new Error('Penggantian dana aktif tidak ditemukan atau sudah berubah.');
  const today=getJakartaToday();
  if(original.date>today||original.date<entry.paymentDate)throw new Error('Tanggal penggantian tidak konsisten.');
  const cash=await db.cashTransactions.where('idempotencyKey').equals('purchase-cash:'+original.id).first();
  if(!cash||cash.purchaseId!==p.id||cash.supplierId!==p.supplierId||cash.transactionDate!==original.date||cash.paymentMethod!==original.method||cash.amountIdr!==entry.amountIdr||cash.accountId!==original.accountId||cash.type!=='PENGELUARAN'||cash.approvalStatus!=='DISETUJUI'||cash.isReversal||cash.reversalTransactionId)throw new Error('Referensi kas penggantian dana tidak konsisten. Perlu verifikasi.');
  const reversal=await createCashReversalInTx(cash,v.reason,actor);
  const next:Purchase={...p,paymentEntries:p.paymentEntries!.map(e=>e.id===entry.id?{...e,reimbursement:undefined,reversedReimbursements:[...previous,{...original,correction:{id:v.requestId,date:today,actorId:actor.id,reason:v.reason,cashReversalId:reversal.id}}]}:e)};
  await db.purchases.put(next);await writeAuditLog(actor,'REVERSE_REIMBURSEMENT','purchases',p.id,'Koreksi penggantian dana Rp '+entry.amountIdr+' untuk '+p.purchaseCode+': '+v.reason);
  return next;
 });
}

/** Preserve invoice and reference identities; no financial or inventory posting may exist. */
export async function correctSaleDraftTx(input:SaleDraftCorrectionInput,actor:StaffProfile):Promise<{order:SalesOrder;invoice:Invoice}>{
 need(actor,'sales.manage');const v=saleDraftCorrectionSchema.parse(input),data=v.data,sig=signature(v);
 return db.transaction('rw',[db.salesOrders,db.invoices,db.payments,db.inventoryMovements,db.customers,db.crops,db.inventoryItems,db.auditLogs],async()=>{
  const o=await db.salesOrders.get(v.id);if(!o)throw new Error('Pesanan tidak ditemukan.');
  const invoices=await db.invoices.where('salesOrderId').equals(o.id).toArray();if(invoices.length!==1)throw new Error('Faktur belum konsisten.');
  const inv=invoices[0],history=o.draftCorrections??[],prior=history.find(h=>h.requestId===data.requestId);
  if(prior){if(prior.actorId===actor.id&&prior.signature===sig)return {order:o,invoice:inv};throw new Error('Identitas koreksi sudah digunakan.');}
  if(o.groupedInvoiceId||inv.supersededByInvoiceId||!canCorrectSaleDraft(o)||inv.originalAmountIdr!==o.totalIdr||inv.customerId!==o.customerId||inv.paidAmountIdr!==0||inv.creditAmountIdr!==0||await db.payments.where('invoiceId').equals(inv.id).count()||await db.inventoryMovements.filter(m=>m.referenceType==='sales_orders'&&m.referenceId===o.id).count())throw new Error('Pesanan sudah terkait transaksi aktual. Gunakan koreksi ledger.');
  if(o.updatedAt!==v.expectedUpdatedAt)throw Object.assign(new Error('Data berubah di perangkat lain. Muat ulang.'),{status:409});
  const customer=await db.customers.get(data.customerId);
  if(!customer?.isActive||!Number.isSafeInteger(customer.paymentTermsDays)||customer.paymentTermsDays<0||customer.paymentTermsDays>3650)throw new Error('Pelanggan atau termin pembayaran tidak valid.');
  const lines:SalesOrderItem[]=[];
  for(const line of data.items){
   const crop=await db.crops.get(line.cropVarietyId);if(!crop?.isActive)throw new Error('Komoditas tidak aktif atau tidak ditemukan.');
   if(line.inventoryItemId){const stock=await db.inventoryItems.get(line.inventoryItemId);if(!stock?.isActive||stock.category!=='HASIL_PANEN'||!['gram','kg'].includes(stock.unit))throw new Error('Stok tujuan harus berupa hasil panen dalam gram atau kg.');}
   lines.push({...line,productName:crop.varietyName,quantityKg:line.quantityGrams/1000,priceBasis:line.packCount===null?'kg':'pack',subtotalIdr:saleSubtotal(line)});
  }
  const total=totalMoney(lines.map(l=>l.subtotalIdr),data.discountIdr,data.deliveryFeeIdr),stamp=new Date(Math.max(Date.now(),Date.parse(o.updatedAt)+1)).toISOString();
  const before={customerId:o.customerId,orderDate:o.orderDate,deliveryDate:o.deliveryDate,items:o.items,discountIdr:o.discountIdr,deliveryFeeIdr:o.deliveryFeeIdr,totalIdr:o.totalIdr,notes:o.notes??'',paymentTermsDays:o.paymentTermsDays,invoiceDueDate:inv.dueDate};
  const due=addCalendarDays(data.orderDate,customer.paymentTermsDays);
  const after={customerId:data.customerId,orderDate:data.orderDate,deliveryDate:data.deliveryDate,items:lines,discountIdr:data.discountIdr,deliveryFeeIdr:data.deliveryFeeIdr,totalIdr:total,notes:data.notes||'',paymentTermsDays:customer.paymentTermsDays,invoiceDueDate:due};
  const order:SalesOrder={...o,customerId:data.customerId,orderDate:data.orderDate,deliveryDate:data.deliveryDate,items:lines,discountIdr:data.discountIdr,deliveryFeeIdr:data.deliveryFeeIdr,totalIdr:total,notes:data.notes||undefined,paymentTermsDays:customer.paymentTermsDays,updatedAt:stamp,draftCorrections:[...history,{requestId:data.requestId,actorId:actor.id,date:stamp,reason:v.reason,signature:sig,before,after}]};
  const invoice:Invoice={...inv,customerId:customer.id,invoiceDate:data.orderDate,dueDate:due,originalAmountIdr:total,updatedAt:stamp};
  await db.salesOrders.put(order);await db.invoices.put(invoice);await writeAuditLog(actor,'CORRECT_SALE_DRAFT','sales_orders',o.id,'Koreksi '+o.orderCode+': '+v.reason);
  return {order,invoice};
 });
}
export async function correctPurchaseDraftTx(input:PurchaseDraftCorrectionInput,actor:StaffProfile):Promise<Purchase>{
 need(actor,'purchasing.manage');const v=purchaseDraftCorrectionSchema.parse(input),data=v.data,sig=signature(v);
 return db.transaction('rw',[db.purchases,db.suppliers,db.inventoryItems,db.inventoryMovements,db.cashTransactions,db.auditLogs],async()=>{
  const p=await db.purchases.get(v.id);if(p?.cancelledAt)throw Error("Pembelian sudah dibatalkan.");if(!p)throw new Error('Pembelian tidak ditemukan.');
  const history=p.draftCorrections??[],prior=history.find(h=>h.requestId===data.requestId);
  if(prior){if(prior.actorId===actor.id&&prior.signature===sig)return p;throw new Error('Identitas koreksi sudah digunakan.');}
  if(!canCorrectPurchaseDraft(p)||await db.inventoryMovements.filter(m=>m.referenceType==='purchases'&&m.referenceId===p.id).count()||await db.cashTransactions.filter(c=>c.purchaseId===p.id).count())throw new Error('Pembelian sudah terkait transaksi aktual. Gunakan koreksi ledger.');
  if((p.updatedAt??p.createdAt)!==v.expectedUpdatedAt)throw Object.assign(new Error('Data berubah di perangkat lain. Muat ulang.'),{status:409});
  const supplier=await db.suppliers.get(data.supplierId);if(!supplier?.isActive)throw new Error('Pemasok tidak aktif atau tidak ditemukan.');
  const lines:Purchase['items']=[];
  for(const line of data.items){const item=await db.inventoryItems.get(line.inventoryItemId);if(!item?.isActive)throw new Error('Item persediaan tidak aktif.');checkStockUnit(item,line.quantityMilli);lines.push({inventoryItemId:item.id,itemName:item.name,unit:item.unit,quantity:line.quantityMilli/1000,unitPriceIdr:line.unitPriceIdr,subtotalIdr:moneyFromMilli(line.quantityMilli,line.unitPriceIdr)});}
  const total=totalMoney(lines.map(l=>l.subtotalIdr),data.discountIdr,data.additionalCostIdr),stamp=new Date(Math.max(Date.now(),Date.parse(p.updatedAt??p.createdAt)+1)).toISOString();
  const before={supplierId:p.supplierId,purchaseDate:p.purchaseDate,items:p.items,discountIdr:p.discountIdr,additionalCostIdr:p.additionalCostIdr,totalIdr:p.totalIdr,notes:p.notes??''};
  const after={supplierId:data.supplierId,purchaseDate:data.purchaseDate,items:lines,discountIdr:data.discountIdr,additionalCostIdr:data.additionalCostIdr,totalIdr:total,notes:data.notes||''};
  const next:Purchase={...p,...after,updatedAt:stamp,draftCorrections:[...history,{requestId:data.requestId,actorId:actor.id,date:stamp,reason:v.reason,signature:sig,before,after}]};
  await db.purchases.put(next);await writeAuditLog(actor,'CORRECT_PURCHASE_DRAFT','purchases',p.id,'Koreksi '+p.purchaseCode+': '+v.reason);return next;
 });
}
