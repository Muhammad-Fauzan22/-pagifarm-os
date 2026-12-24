import {z} from 'zod';
import type {SalesOrder} from '@/types/entities';
import {salesDispatchedGrams} from './commerceV2';
import {getJakartaToday} from '@/utils/format';
export interface SalesReturnEntry {id:string;returnDate:string;actorId:string;signature:string;reason:string;restock:boolean;creditIdr:number;items:{lineIndex:number;quantityGrams:number}[];reversal?:{date:string;actorId:string;reason:string}}
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&v<=getJakartaToday(),'Tanggal retur tidak valid.');
export const salesReturnSchema=z.strictObject({requestId:z.uuid(),salesOrderId:z.string().min(1).max(100),returnDate:day,reason:z.string().trim().min(5,'Tulis alasan retur minimal 5 huruf.').max(500),restock:z.boolean(),credit:z.boolean(),
 items:z.array(z.strictObject({lineIndex:z.number().int().min(0).max(29),quantityGrams:z.number().int().positive().max(1_000_000_000)})).min(1).max(30)}).refine(v=>new Set(v.items.map(i=>i.lineIndex)).size===v.items.length,'Baris retur tidak boleh ganda.');
export type SalesReturnInput=z.infer<typeof salesReturnSchema>;
export const reverseSalesReturnSchema=z.strictObject({salesOrderId:z.string().min(1).max(100),returnId:z.uuid(),reason:z.string().trim().min(5).max(500)});
export type ReverseSalesReturnInput=z.infer<typeof reverseSalesReturnSchema>;
export const activeReturns=(o:SalesOrder)=>(o.returnEntries??[]).filter(r=>!r.reversal);
const sumOf=(list:SalesReturnEntry[],line:number)=>list.reduce((n,r)=>n+r.items.filter(i=>i.lineIndex===line).reduce((s,i)=>s+i.quantityGrams,0),0);
export const returnedGrams=(o:SalesOrder,line:number)=>sumOf(activeReturns(o),line);
export const returnableGrams=(o:SalesOrder,line:number)=>salesDispatchedGrams(o,line)-returnedGrams(o,line);
export const returnCredit=(o:SalesOrder)=>activeReturns(o).reduce((n,r)=>n+r.creditIdr,0);
/** Nilai barang setelah diskon, sebanding dengan beratnya. Ongkos kirim tidak ikut dikembalikan. */
export function returnValue(o:SalesOrder,items:SalesReturnInput['items']):number{
 const gross=o.items.reduce((n,l)=>n+l.subtotalIdr,0),value=items.reduce((n,i)=>{const l=o.items[i.lineIndex],all=l?.quantityGrams??Math.round((l?.quantityKg??0)*1000);return all?n+l.subtotalIdr*i.quantityGrams/all:n;},0);
 return gross?Math.round(value*(gross-o.discountIdr)/gross):0;
}
