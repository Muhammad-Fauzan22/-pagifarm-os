import {z} from 'zod';
import type {Customer,FinancialAccount,Payment} from '@/types/entities';
const key=z.string().min(1).max(120);
export const money=z.number().int().min(0).max(1_000_000_000_000);
export const dateField=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;},'Tanggal tidak valid.');
export const tariffSchema=z.strictObject({cropVarietyId:key.nullable(),basis:z.enum(['kg','pack']),packWeightGrams:z.number().int().min(1).max(1000000).nullable(),unitPriceIdr:money.min(1)}).refine(x=>x.basis==='pack'?x.packWeightGrams!==null:x.packWeightGrams===null,'Berat kemasan wajib hanya untuk pack.');
export type CustomerTariff=z.infer<typeof tariffSchema>;
export const tariffsSchema=z.array(tariffSchema).max(100).refine(a=>new Set(a.map(x=>x.cropVarietyId)).size===a.length,'Tarif komoditas tidak boleh ganda.');
export function findTariff(c:Customer|undefined,crop:string){return c?.tariffs?.find(t=>t.cropVarietyId===crop)||c?.tariffs?.find(t=>t.cropVarietyId===null);}
export const paymentMethods=['TRANSFER_BANK','TUNAI','QRIS','EWALLET'] as const;
export const methodLabels={TRANSFER_BANK:'Transfer bank',TUNAI:'Tunai',QRIS:'QRIS',EWALLET:'E-Wallet'};
export type PaymentMapping=Partial<Record<Payment['method'],string>>;
export const mappingSchema=z.strictObject({TRANSFER_BANK:key.optional(),TUNAI:key.optional(),QRIS:key.optional(),EWALLET:key.optional()});
export function compatibleAccount(a:FinancialAccount,method:Payment['method']){return a.isActive&&(method==='TUNAI'?a.type==='KAS_TUNAI':method==='TRANSFER_BANK'?a.type==='REKENING_BANK':method==='EWALLET'?a.type==='EWALLET':a.type==='REKENING_BANK'||a.type==='EWALLET');}
export function resolveAccount(accounts:FinancialAccount[],mapping:PaymentMapping|undefined,method:Payment['method']){
 const eligible=accounts.filter(a=>compatibleAccount(a,method));
 const configured=mapping?.[method];return configured?eligible.find(a=>a.id===configured):undefined;
}
export const facilities=['Materi dasar hidroponik','Materi bisnis hidroponik','Praktik langsung (hands-on)','Snack','Makan siang','Minum','Sayur','Kit hidroponik','Angkot / odong-odong'] as const;
const facilityList=z.array(z.enum(facilities)).max(facilities.length).refine(v=>new Set(v).size===v.length);
export const trainingPackageSchema=z.strictObject({id:key,name:z.string().trim().min(2).max(120),syllabus:z.string().trim().max(2000),basis:z.enum(['peserta','paket']),priceIdr:money,facilities:facilityList,active:z.boolean()});
export type TrainingPackage=z.infer<typeof trainingPackageSchema>;
export const bookingSchema=z.strictObject({id:z.uuid(),expectedUpdatedAt:z.string().nullable(),customerId:key,packageId:key.nullable(),title:z.string().trim().min(2).max(120),syllabus:z.string().trim().max(2000),bookingDate:dateField,eventDate:dateField,participants:z.number().int().min(1).max(100000),companions:z.number().int().min(0).max(100000),basis:z.enum(['peserta','paket']),priceIdr:money.min(1),facilities:facilityList,dpRequiredIdr:money,dpDueDate:dateField,dueDate:dateField}).refine(v=>v.bookingDate<=v.dpDueDate&&v.dpDueDate<=v.eventDate&&v.dueDate>=v.dpDueDate&&v.bookingDate<=v.eventDate&&v.dpRequiredIdr<=bookingTotal(v),'Periksa tanggal dan nominal DP.');
export type BookingInput=z.infer<typeof bookingSchema>;
export function bookingTotal(v:{priceIdr:number;basis:'peserta'|'paket';participants:number}){return v.priceIdr*(v.basis==='peserta'?v.participants:1);}
export type TrainingBooking=Omit<BookingInput,'expectedUpdatedAt'> & {invoiceId:string;status:'BOOKED'|'COMPLETED'|'CANCELLED'};
