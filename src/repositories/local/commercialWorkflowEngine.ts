import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {hasPermission,type Permission} from '@/domain/policies';
import {bookingSchema,bookingTotal,trainingPackageSchema,mappingSchema,compatibleAccount,paymentMethods,type BookingInput,type PaymentMapping,type TrainingPackage,money} from '@/domain/commercialWorkflow';
import {invoiceNumberFor,invoiceProfileSchema,type InvoiceProfile} from '@/domain/invoicePayment';
import {getJakartaToday} from '@/utils/format';
import type {Invoice,StaffProfile,TrainingEvent} from '@/types/entities';
const need=(a:StaffProfile,p:Permission)=>{if(!a.isActive||a.mustChangePassword||!hasPermission(a.role,p,!!a.financeDelegated,a.permissionOverrides))throw Error('Akses ditolak.');};
const key=z.string().min(1).max(120),stamp=z.string().min(1).max(100);
const next=(old='')=>new Date(Math.max(Date.now(),(Date.parse(old)||0)+1)).toISOString();
export async function archiveCustomerTx(input:{id:string;expectedUpdatedAt:string;active:boolean},actor:StaffProfile){
 need(actor,'customers.manage');const v=z.strictObject({id:key,expectedUpdatedAt:stamp,active:z.boolean()}).parse(input);
 return db.transaction('rw',[db.customers,db.auditLogs],async()=>{const c=await db.customers.get(v.id);if(!c||c.updatedAt!==v.expectedUpdatedAt)throw Error('Pelanggan berubah. Muat ulang.');await db.customers.update(c.id,{isActive:v.active,updatedAt:next(c.updatedAt)});await writeAuditLog(actor,'CUSTOMER_STATUS','customers',c.id,v.active?'Aktifkan kembali':'Arsip pelanggan; referensi transaksi dipertahankan.');});
}
export async function setInvoiceProfileTx(input:{expectedUpdatedAt:string;profile:InvoiceProfile},actor:StaffProfile){
 if(!actor.isActive||actor.mustChangePassword||actor.role!=='OWNER')throw Error('Hanya Pemilik yang dapat mengganti rekening invoice.');
 const v=z.strictObject({expectedUpdatedAt:stamp,profile:invoiceProfileSchema}).parse(input);
 return db.transaction('rw',[db.settings,db.auditLogs],async()=>{const s=await db.settings.toCollection().first();if(!s||s.updatedAt!==v.expectedUpdatedAt)throw Error('Pengaturan berubah. Muat ulang.');await db.settings.update(s.id,{invoiceProfile:v.profile,updatedAt:next(s.updatedAt)});await writeAuditLog(actor,'INVOICE_PROFILE','settings',s.id,'Rekening invoice: '+v.profile.bankName+' '+v.profile.accountNumber+' a.n. '+v.profile.accountHolder);});
}
export async function setPaymentMappingTx(input:{expectedUpdatedAt:string;mapping:PaymentMapping},actor:StaffProfile){
 need(actor,'finance.manage');const v=z.strictObject({expectedUpdatedAt:stamp,mapping:mappingSchema}).parse(input);
 return db.transaction('rw',[db.settings,db.financialAccounts,db.auditLogs],async()=>{const s=await db.settings.toCollection().first();if(!s||s.updatedAt!==v.expectedUpdatedAt)throw Error('Pengaturan berubah. Muat ulang.');for(const m of paymentMethods){const id=v.mapping[m];if(id){const a=await db.financialAccounts.get(id);if(!a||!compatibleAccount(a,m))throw Error('Akun kas tidak cocok dengan metode pembayaran.');}}await db.settings.update(s.id,{paymentMapping:v.mapping,updatedAt:next(s.updatedAt)});await writeAuditLog(actor,'PAYMENT_MAPPING','settings',s.id,'Pemetaan metode pembayaran diperbarui.');});
}
export async function groupInvoicesTx(input:{requestId:string;invoiceIds:string[];expectedUpdatedAts:string[]},actor:StaffProfile){
 need(actor,'sales.manage');need(actor,'receivables.manage');
 const v=z.strictObject({requestId:z.uuid(),invoiceIds:z.array(key).min(2).max(50),expectedUpdatedAts:z.array(stamp).min(2).max(50)}).refine(x=>new Set(x.invoiceIds).size===x.invoiceIds.length&&x.invoiceIds.length===x.expectedUpdatedAts.length).parse(input);
 return db.transaction('rw',[db.salesOrders,db.invoices,db.payments,db.cashTransactions,db.auditLogs],async()=>{
  const existing=await db.invoices.get(v.requestId);if(existing){if(JSON.stringify(existing.sourceInvoiceIds)===JSON.stringify(v.invoiceIds))return existing;throw Error('Identitas faktur sudah digunakan.');}
  const sources:Invoice[]=[],orderIds:string[]=[];
  for(let i=0;i<v.invoiceIds.length;i++){const inv=await db.invoices.get(v.invoiceIds[i]);if(!inv||inv.updatedAt!==v.expectedUpdatedAts[i]||inv.trainingEventId||inv.salesOrderIds||inv.supersededByInvoiceId||inv.billingCancelled||inv.paidAmountIdr||inv.creditAmountIdr||inv.originalAmountIdr<=0||await db.payments.where('invoiceId').equals(inv.id).count()||await db.cashTransactions.filter(t=>t.invoiceId===inv.id).count())throw Error('Faktur berubah atau pernah diproses. Pilih faktur yang belum dibayar.');
   const o=await db.salesOrders.get(inv.salesOrderId);if(!o||o.groupedInvoiceId||o.orderStatus==='DIBATALKAN'||o.customerId!==inv.customerId||o.totalIdr!==inv.originalAmountIdr||o.paymentStatus!=='BELUM_DIBAYAR')throw Error('Pesanan tidak konsisten.');
   if(sources.length&&sources[0].customerId!==inv.customerId)throw Error('Gabungkan hanya faktur pelanggan yang sama.');sources.push(inv);orderIds.push(o.id);}
  if(new Set(orderIds).size!==orderIds.length)throw Error('Pesanan sudah tercatat lebih dari sekali.');
  const total=money.parse(sources.reduce((n,i)=>n+i.originalAmountIdr,0)),now=next(),date=getJakartaToday(),due=sources.map(i=>i.dueDate).sort()[0];
  const inv:Invoice={id:v.requestId,invoiceNumber:invoiceNumberFor(date,(await db.invoices.toArray()).map(i=>i.invoiceNumber)),salesOrderId:'group:'+v.requestId,salesOrderIds:orderIds,sourceInvoiceIds:v.invoiceIds,customerId:sources[0].customerId,invoiceDate:date,dueDate:due,originalAmountIdr:total,paidAmountIdr:0,creditAmountIdr:0,createdAt:now,updatedAt:now};
  await db.invoices.add(inv);
  for(const old of sources){await db.invoices.update(old.id,{supersededByInvoiceId:inv.id,updatedAt:next(old.updatedAt)});await db.salesOrders.update(old.salesOrderId,{groupedInvoiceId:inv.id,updatedAt:now});}
  await writeAuditLog(actor,'GROUP_INVOICES','invoices',inv.id,'Gabungan '+sources.map(i=>i.invoiceNumber).join(', '));return inv;
 });
}
export async function setTrainingPackageTx(input:{expectedUpdatedAt:string;pkg:TrainingPackage},actor:StaffProfile){
 need(actor,'training.manage');const v=z.strictObject({expectedUpdatedAt:stamp,pkg:trainingPackageSchema}).parse(input);
 return db.transaction('rw',[db.settings,db.auditLogs],async()=>{const s=await db.settings.toCollection().first();if(!s||s.updatedAt!==v.expectedUpdatedAt)throw Error('Master berubah. Muat ulang.');const all=s.trainingPackages??[];if(all.length>=100&&!all.some(p=>p.id===v.pkg.id))throw Error('Maksimal 100 paket.');await db.settings.update(s.id,{trainingPackages:[...all.filter(p=>p.id!==v.pkg.id),v.pkg],updatedAt:next(s.updatedAt)});await writeAuditLog(actor,'TRAINING_PACKAGE','settings',s.id,v.pkg.name);});
}
export async function saveBookingTx(input:BookingInput,actor:StaffProfile){
 need(actor,'training.manage');const v=bookingSchema.parse(input),total=money.parse(bookingTotal(v));
 if(v.bookingDate>getJakartaToday())throw Error('Tanggal booking tidak boleh di masa depan.');
 return db.transaction('rw',[db.trainingEvents,db.invoices,db.customers,db.settings,db.agendaEvents,db.payments,db.cashTransactions,db.auditLogs],async()=>{
  const old=await db.trainingEvents.get(v.id),invId='training-invoice:'+v.id,previous=await db.invoices.get(invId);
  if(old){if(!old.booking||old.booking.status!=='BOOKED'||old.updatedAt!==v.expectedUpdatedAt||!previous)throw Error('Booking berubah atau sudah terlaksana/dibatalkan.');
   if((previous.paidAmountIdr||previous.creditAmountIdr||await db.payments.where('invoiceId').equals(invId).count()||await db.cashTransactions.filter(t=>t.invoiceId===invId).count())&&(previous.customerId!==v.customerId||previous.originalAmountIdr!==total||previous.invoiceDate!==v.bookingDate||old.booking.dpRequiredIdr!==v.dpRequiredIdr))throw Error('Booking sudah memiliki pembayaran. Nilai tagihan, DP, pelanggan dan tanggal booking tidak boleh diubah sebelum rekonsiliasi.');}
  else if(v.expectedUpdatedAt||previous)throw Error('Identitas booking tidak konsisten.');
  const c=await db.customers.get(v.customerId);if(!c?.isActive)throw Error('Pilih pelanggan aktif.');
  const settings=await db.settings.toCollection().first();const pkg=settings?.trainingPackages?.find(p=>p.id===v.packageId);
  if(v.packageId&&!pkg?.active&&old?.booking?.packageId!==v.packageId)throw Error('Paket tidak aktif.');
  const {expectedUpdatedAt:_,...fields}=v;void _;
  const now=next(old?.updatedAt),booking={...fields,invoiceId:invId,status:'BOOKED' as const};
  if(old?.produceSales?.length&&(old.eventDate!==v.eventDate||old.booking?.customerId!==v.customerId))throw Error("Tanggal atau pelanggan terkait penjualan tidak dapat diubah.");
  const ev:TrainingEvent={produceSales:old?.produceSales,id:v.id,title:v.title,syllabus:v.syllabus,packageName:pkg?.name??old?.packageName??'Custom',eventDate:v.eventDate,participants:v.participants,revenueIdr:0,expenseIdr:0,primarySharePct:60,booking,updatedAt:now};
  const invoice:Invoice={id:invId,invoiceNumber:previous?.invoiceNumber??invoiceNumberFor(v.bookingDate,(await db.invoices.toArray()).map(i=>i.invoiceNumber)),trainingEventId:v.id,dpRequiredIdr:v.dpRequiredIdr,dpDueDate:v.dpDueDate,billingDescription:v.title+' • '+v.participants+' peserta + '+v.companions+' pendamping • '+v.facilities.join(', '),salesOrderId:'training:'+v.id,customerId:v.customerId,invoiceDate:v.bookingDate,dueDate:v.dueDate,originalAmountIdr:total,paidAmountIdr:previous?.paidAmountIdr??0,creditAmountIdr:previous?.creditAmountIdr??0,createdAt:previous?.createdAt??now,updatedAt:now};
  await db.trainingEvents.put(ev);await db.invoices.put(invoice);await db.agendaEvents.put({id:'training-'+v.id,title:v.title,date:v.eventDate,category:'PELATIHAN',source:'training',creatorId:actor.id,linkPath:'/pelatihan'});await writeAuditLog(actor,'SAVE_BOOKING','trainingEvents',ev.id,v.title);return ev;
 });
}
export async function finishBookingTx(input:{id:string;expectedUpdatedAt:string;cancel:boolean;reason:string;expenseIdr:number;teamFeeIdr:number;marketingBudgetIdr:number;primarySharePct:number},actor:StaffProfile){
 need(actor,'training.manage');const v=z.strictObject({id:key,expectedUpdatedAt:stamp,cancel:z.boolean(),reason:z.string().trim().min(5).max(500),expenseIdr:money,teamFeeIdr:money,marketingBudgetIdr:money,primarySharePct:z.number().int().min(0).max(100)}).parse(input);
 return db.transaction('rw',[db.trainingEvents,db.invoices,db.payments,db.cashTransactions,db.agendaEvents,db.auditLogs],async()=>{
  const e=await db.trainingEvents.get(v.id);if(!e?.booking||(e.booking.status!=='BOOKED'&&(v.cancel||e.booking.status!=='COMPLETED'))||e.updatedAt!==v.expectedUpdatedAt)throw Error('Booking berubah. Muat ulang.');
  const inv=await db.invoices.get(e.booking.invoiceId);if(!inv||inv.billingCancelled)throw Error('Faktur tidak konsisten.');
  const now=next(e.updatedAt);
  if(v.cancel){if(e.produceSales?.some(s=>!s.reversedAt))throw Error("Balikkan penjualan sayur terlebih dahulu.");if(inv.paidAmountIdr||inv.creditAmountIdr||(await db.payments.where('invoiceId').equals(inv.id).toArray()).some(p=>!p.reversedAt)||await db.cashTransactions.filter(t=>t.invoiceId===inv.id&&!t.isReversal&&!t.reversalTransactionId).count())throw Error('Balikkan pembayaran terlebih dahulu.');
   await db.invoices.update(inv.id,{billingCancelled:true,updatedAt:now});await db.agendaEvents.update('training-'+e.id,{cancelledAt:now});await db.trainingEvents.update(e.id,{booking:{...e.booking,status:'CANCELLED'},updatedAt:now});
  }else{if(e.eventDate>getJakartaToday())throw Error('Pelatihan belum terlaksana.');await db.trainingEvents.update(e.id,{booking:{...e.booking,status:'COMPLETED'},revenueIdr:inv.originalAmountIdr,expenseIdr:v.expenseIdr,teamFeeIdr:v.teamFeeIdr,marketingBudgetIdr:v.marketingBudgetIdr,primarySharePct:v.primarySharePct,updatedAt:now});}
  await writeAuditLog(actor,v.cancel?'CANCEL_BOOKING':'COMPLETE_BOOKING','trainingEvents',e.id,v.reason);
 });
}

export async function cancelSaleDraftTx(input:{id:string;expectedUpdatedAt:string;reason:string},actor:StaffProfile){
 need(actor,'sales.manage');const v=z.strictObject({id:key,expectedUpdatedAt:stamp,reason:z.string().trim().min(5).max(500)}).parse(input);
 return db.transaction('rw',[db.salesOrders,db.invoices,db.inventoryMovements,db.payments,db.cashTransactions,db.auditLogs],async()=>{
  const o=await db.salesOrders.get(v.id);if(!o||o.updatedAt!==v.expectedUpdatedAt||o.recordingVersion!==2||o.groupedInvoiceId||o.orderStatus!=='DIKONFIRMASI'||o.paymentStatus!=='BELUM_DIBAYAR'||o.inventoryDispatched||o.dispatchEntries?.length||o.actualDeliveryDate||await db.inventoryMovements.filter(m=>m.referenceType==='sales_orders'&&m.referenceId===o.id).count())throw Error('Pesanan sudah diproses atau berubah. Rekonsiliasi dahulu.');
  const all=await db.invoices.where('salesOrderId').equals(o.id).toArray(),inv=all[0];if(all.length!==1||inv.billingCancelled||inv.supersededByInvoiceId||inv.paidAmountIdr||inv.creditAmountIdr||await db.payments.where('invoiceId').equals(inv.id).count()||await db.cashTransactions.filter(t=>t.invoiceId===inv.id).count())throw Error('Tagihan sudah diproses.');
  const now=next(o.updatedAt);await db.salesOrders.update(o.id,{orderStatus:'DIBATALKAN',updatedAt:now});await db.invoices.update(inv.id,{billingCancelled:true,updatedAt:now});await writeAuditLog(actor,'CANCEL_SALE','salesOrders',o.id,v.reason);
 });
}

export async function splitInvoiceGroupTx(input:{id:string;expectedUpdatedAt:string;reason:string},actor:StaffProfile){
 need(actor,'sales.manage');need(actor,'receivables.manage');const v=z.strictObject({id:key,expectedUpdatedAt:stamp,reason:z.string().trim().min(5).max(500)}).parse(input);
 return db.transaction('rw',[db.invoices,db.salesOrders,db.payments,db.cashTransactions,db.auditLogs],async()=>{
  const g=await db.invoices.get(v.id);if(!g?.sourceInvoiceIds||!g.salesOrderIds||g.updatedAt!==v.expectedUpdatedAt||g.billingCancelled||g.paidAmountIdr||g.creditAmountIdr||await db.payments.where('invoiceId').equals(g.id).count()||await db.cashTransactions.filter(t=>t.invoiceId===g.id).count())throw Error('Faktur telah diproses atau berubah.');
  for(const id of g.sourceInvoiceIds){const inv=await db.invoices.get(id);const o=inv?await db.salesOrders.get(inv.salesOrderId):undefined;if(!inv||inv.supersededByInvoiceId!==g.id||!o||o.groupedInvoiceId!==g.id||o.totalIdr!==inv.originalAmountIdr)throw Error('Faktur asal tidak konsisten.');await db.invoices.update(inv.id,{supersededByInvoiceId:undefined,updatedAt:next(inv.updatedAt)});await db.salesOrders.update(o.id,{groupedInvoiceId:undefined,updatedAt:next(o.updatedAt)});}
  await db.invoices.update(g.id,{billingCancelled:true,updatedAt:next(g.updatedAt)});await writeAuditLog(actor,'SPLIT_INVOICE_GROUP','invoices',g.id,v.reason);
 });
}
