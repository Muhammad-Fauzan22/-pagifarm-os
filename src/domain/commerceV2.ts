import type { Purchase,SalesOrder } from '@/types/entities';
import { z } from 'zod';
import { isBusinessDate } from './dateRange';
import { getJakartaToday } from '@/utils/format';
const key=z.string().trim().min(1).max(120);
const date=z.string().refine(isBusinessDate,'Tanggal tidak valid.');
const actualDate=date.refine(v=>v<=getJakartaToday(),'Tanggal aktual tidak boleh di masa depan.');
const idr=z.number().int().min(0).max(1_000_000_000_000);
const positiveIdr=idr.min(1);
const weight=z.number().int().min(1).max(1_000_000_000);
export const saleLineSchema=z.strictObject({
  cropVarietyId:key,inventoryItemId:key.nullable(),quantityGrams:weight,
  packCount:z.number().int().min(1).max(1_000_000).nullable(),packWeightGrams:weight.nullable(),unitPriceIdr:positiveIdr,
}).refine(v=>(v.packCount===null&&v.packWeightGrams===null)||(v.packCount!==null&&v.packWeightGrams!==null&&v.packCount*v.packWeightGrams===v.quantityGrams),'Jumlah pack dan berat tidak konsisten.');
export type SaleLineInput=z.infer<typeof saleLineSchema>;
export const salesV2Schema=z.strictObject({
  requestId:z.uuid(),customerId:key,orderDate:actualDate,deliveryDate:date,
  items:z.array(saleLineSchema).min(1).max(30),discountIdr:idr,deliveryFeeIdr:idr,notes:z.string().trim().max(500),
}).refine(v=>v.deliveryDate>=v.orderDate,'Tanggal pengiriman tidak boleh sebelum tanggal pesanan.');
export type SalesV2Input=z.infer<typeof salesV2Schema>;
export const dispatchSaleSchema=z.strictObject({salesOrderId:key,deliveryDate:actualDate,stockTargets:z.array(key).min(1).max(30)});
export type DispatchSaleInput=z.infer<typeof dispatchSaleSchema>;
export const purchaseV2Schema=z.strictObject({
 requestId:z.uuid(),supplierId:key,purchaseDate:actualDate,receivedDate:actualDate.nullable(),
 items:z.array(z.strictObject({inventoryItemId:key,quantityMilli:z.number().int().min(1).max(1_000_000_000),unitPriceIdr:positiveIdr})).min(1).max(30),
 discountIdr:idr,additionalCostIdr:idr,notes:z.string().trim().max(500)
}).refine(v=>v.receivedDate===null||v.receivedDate>=v.purchaseDate,'Tanggal terima tidak boleh sebelum pembelian.')
  .refine(v=>new Set(v.items.map(i=>i.inventoryItemId)).size===v.items.length,'Gabungkan jumlah item yang sama dalam satu baris.');
export type PurchaseV2Input=z.infer<typeof purchaseV2Schema>;
export const receivePurchaseSchema=z.strictObject({purchaseId:key,receivedDate:actualDate});
export type ReceivePurchaseInput=z.infer<typeof receivePurchaseSchema>;
export const payPurchaseSchema=z.strictObject({
 requestId:z.uuid(),purchaseId:key,paymentDate:actualDate,amountIdr:positiveIdr,source:z.enum(['FARM_CASH','PERSONAL_MONEY']),
 cashAccountId:key.nullable(),paidByStaffId:key.nullable(),method:z.enum(['TRANSFER_BANK','TUNAI','QRIS','EWALLET']),notes:z.string().trim().max(500)
}).refine(v=>v.source==='FARM_CASH'?v.cashAccountId!==null&&v.paidByStaffId===null:v.cashAccountId===null&&v.paidByStaffId!==null,'Tentukan akun kas kebun atau pegawai yang membayar.');
export type PayPurchaseInput=z.infer<typeof payPurchaseSchema>;
export const reimbursePurchaseSchema=z.strictObject({
 requestId:z.uuid(),purchaseId:key,purchasePaymentId:key,reimburseDate:actualDate,cashAccountId:key,method:z.enum(['TRANSFER_BANK','TUNAI','QRIS','EWALLET'])
});
export type ReimbursePurchaseInput=z.infer<typeof reimbursePurchaseSchema>;
/** Money from integer quantity (thousandths) and IDR; rounded half up, no float drift. */
export function moneyFromMilli(quantityMilli:number,priceIdr:number):number{
 if(!Number.isSafeInteger(quantityMilli)||quantityMilli<=0||!Number.isSafeInteger(priceIdr)||priceIdr<=0)throw new Error('Jumlah dan harga harus valid.');
 const total=(BigInt(quantityMilli)*BigInt(priceIdr)+500n)/1000n;
 if(total<=0n||total>1_000_000_000_000n)throw new Error('Subtotal di luar batas nominal yang didukung.');
 return Number(total);
}
export function saleSubtotal(input:SaleLineInput):number{
 const v=saleLineSchema.parse(input);
 return moneyFromMilli(v.packCount===null?v.quantityGrams:v.packCount*1000,v.unitPriceIdr);
}
export function totalMoney(subtotals:number[],discount:number,fee:number):number{
 const subtotal=subtotals.reduce((s,n)=>s+n,0);
 if(!Number.isSafeInteger(subtotal)||discount>subtotal||subtotal-discount+fee<=0||subtotal-discount+fee>1_000_000_000_000)throw new Error('Diskon atau total transaksi tidak valid.');
 return subtotal-discount+fee;
}
export function milliFromInput(value:string):number{
 if(!/^\d+(?:[.,]\d{1,3})?$/.test(value.trim()))throw new Error('Jumlah harus positif dengan maksimal tiga desimal.');
 const [whole,decimal='']=value.trim().replace(',','.').split('.');
 const n=Number(whole)*1000+Number(decimal.padEnd(3,'0'));
 if(!Number.isSafeInteger(n)||n<=0||n>1_000_000_000)throw new Error('Jumlah di luar batas.');
 return n;
}
export const cashV2Schema=z.strictObject({
 requestId:z.uuid(),transactionDate:actualDate,type:z.enum(['PEMASUKAN','PENGELUARAN','TRANSFER_INTERNAL','SETORAN_MODAL','PENARIKAN_PEMILIK']),
 category:z.string().trim().min(1).max(120),description:z.string().trim().min(3).max(250),amountIdr:positiveIdr,
 accountId:key,destinationAccountId:key.nullable(),paymentMethod:z.enum(['TRANSFER_BANK','TUNAI','QRIS','EWALLET']),
}).refine(v=>v.type==='TRANSFER_INTERNAL'?v.destinationAccountId!==null&&v.destinationAccountId!==v.accountId:v.destinationAccountId===null,'Akun tujuan transfer wajib berbeda.');
export type CashV2Input=z.infer<typeof cashV2Schema>;

// Incremental stock posting. Existing completed V2 records keep their original semantics.
export const partialPurchaseReceiptSchema=z.strictObject({
 requestId:z.uuid(),purchaseId:key,receivedDate:actualDate,
 items:z.array(z.strictObject({inventoryItemId:key,quantityMilli:weight})).min(1).max(30)
}).refine(v=>new Set(v.items.map(i=>i.inventoryItemId)).size===v.items.length,'Item penerimaan tidak boleh duplikat.');
export type PartialPurchaseReceiptInput=z.infer<typeof partialPurchaseReceiptSchema>;
export const partialSalesDispatchSchema=z.strictObject({
 requestId:z.uuid(),salesOrderId:key,deliveryDate:actualDate,
 items:z.array(z.strictObject({lineIndex:z.number().int().min(0).max(29),inventoryItemId:key,quantityGrams:weight})).min(1).max(30)
}).refine(v=>new Set(v.items.map(i=>i.lineIndex)).size===v.items.length,'Baris pengiriman tidak boleh duplikat.');
export type PartialSalesDispatchInput=z.infer<typeof partialSalesDispatchSchema>;
export const reversePurchasePaymentSchema=z.strictObject({requestId:z.uuid(),purchaseId:key,purchasePaymentId:key,reason:z.string().trim().min(5).max(500)});
export type ReversePurchasePaymentInput=z.infer<typeof reversePurchasePaymentSchema>;
export const reverseReimbursementSchema=reversePurchasePaymentSchema.extend({reimbursementId:key});
export type ReverseReimbursementInput=z.infer<typeof reverseReimbursementSchema>;
export function purchaseReceivedMilli(p:Purchase,itemId:string):number{
 const line=p.items.find(i=>i.inventoryItemId===itemId);
 if(!line)return 0;
 if(p.inventoryReceived&&!p.receiptEntries?.length)return Math.round(line.quantity*1000);
 return (p.receiptEntries??[]).reduce((sum,e)=>sum+(e.items.find(i=>i.inventoryItemId===itemId)?.quantityMilli??0),0);
}
export function salesDispatchedGrams(o:SalesOrder,lineIndex:number):number{
 const line=o.items[lineIndex];if(!line)return 0;
 if(o.inventoryDispatched&&!o.dispatchEntries?.length)return line.quantityGrams??Math.round(line.quantityKg*1000);
 return (o.dispatchEntries??[]).reduce((sum,e)=>sum+(e.items.find(i=>i.lineIndex===lineIndex)?.quantityGrams??0),0);
}

export const saleDraftCorrectionSchema=z.strictObject({id:key,expectedUpdatedAt:z.string().min(1).max(100),reason:z.string().trim().min(5).max(500),data:salesV2Schema});
export type SaleDraftCorrectionInput=z.infer<typeof saleDraftCorrectionSchema>;
export const purchaseDraftCorrectionSchema=z.strictObject({id:key,expectedUpdatedAt:z.string().min(1).max(100),reason:z.string().trim().min(5).max(500),data:purchaseV2Schema}).refine(v=>v.data.receivedDate===null,'Catat penerimaan aktual melalui transaksi penerimaan.');
export type PurchaseDraftCorrectionInput=z.infer<typeof purchaseDraftCorrectionSchema>;
export function canCorrectSaleDraft(o:SalesOrder):boolean{return !o.groupedInvoiceId&&o.recordingVersion===2&&o.orderStatus==='DIKONFIRMASI'&&o.paymentStatus==='BELUM_DIBAYAR'&&!o.inventoryDispatched&&!o.actualDeliveryDate&&!o.dispatchEntries?.length;}
export function canCorrectPurchaseDraft(p:Purchase):boolean{return !p.cancelledAt&&p.recordingVersion===2&&p.paymentStatus==='BELUM_DIBAYAR'&&p.paidAmountIdr===0&&!p.inventoryReceived&&!p.receivedDate&&!p.initialReceivedDate&&!p.receiptEntries?.length&&!p.paymentEntries?.length;}
