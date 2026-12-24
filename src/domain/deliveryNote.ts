import type {Customer,SalesOrder} from '@/types/entities';
import {salesDispatchedGrams} from './commerceV2';
import {formatDateLong,formatNumber} from '@/utils/format';

export interface DeliveryNote {number:string;date:string;planned:boolean;orderCode:string;recipient:[string,string][];rows:{name:string;unit:string;quantity:string;weight:string}[];totalWeight:string;notes:string}
/** Pengiriman yang bisa dicetak: setiap kiriman yang sudah dicatat, lalu sisa barang yang belum dikirim. */
export function deliveryChoices(o:SalesOrder):{entry:number|null;label:string}[]{
 if(o.orderStatus==='DIBATALKAN')return [];
 const sent=(o.dispatchEntries??[]).map((e,i)=>({entry:i as number|null,label:'Surat jalan kiriman '+formatDateLong(e.deliveryDate)}));
 // Pesanan lama tanpa catatan kiriman tetap bisa dicetak utuh.
 return o.inventoryDispatched&&sent.length?sent:[...sent,{entry:null,label:sent.length?'Surat jalan sisa barang':'Surat jalan'}];
}
/** Surat jalan sengaja tanpa harga, karena dibawa kurir dan dilihat penerima barang. */
export function buildDeliveryNote(o:SalesOrder,customer:Customer|undefined,entry:number|null):DeliveryNote{
 const sent=entry===null?undefined:o.dispatchEntries?.[entry];
 if(entry!==null&&!sent)throw new Error('Kiriman tidak ditemukan.');
 const recorded=!!o.dispatchEntries?.length;
 let total=0;
 const rows=o.items.flatMap((l,i)=>{
  const all=l.quantityGrams??Math.round(l.quantityKg*1000),grams=sent?sent.items.filter(x=>x.lineIndex===i).reduce((n,x)=>n+x.quantityGrams,0):all-(recorded?salesDispatchedGrams(o,i):0);
  if(grams<=0)return [];total+=grams;
  const pack=l.priceBasis==='pack'&&!!l.packWeightGrams,weight=formatNumber(grams/1000,grams%1000?grams%100?3:1:0);
  return [{name:l.productName,unit:pack?'pack '+formatNumber(l.packWeightGrams!,0)+' g':'kg',quantity:pack?formatNumber(grams/l.packWeightGrams!,0):weight,weight:weight+' kg'}];
 });
 if(!rows.length)throw new Error('Semua barang di pesanan ini sudah dikirim.');
 const recipient:[string,string][]=[['Nama',customer?.businessName||customer?.name||'—']],contact=customer?.contactPerson||(customer?.businessName?customer.name:undefined);
 if(contact)recipient.push(['Kontak',contact]);if(customer?.phone)recipient.push(['HP / WA',customer.phone]);if(customer?.address)recipient.push(['Alamat',customer.address]);
 return {number:'SJ-'+o.orderCode+'-'+((entry??(o.dispatchEntries?.length??0))+1),date:formatDateLong(sent?.deliveryDate??o.actualDeliveryDate??o.deliveryDate),planned:!sent&&!o.inventoryDispatched,orderCode:o.orderCode,recipient,rows,totalWeight:formatNumber(total/1000,total%1000?total%100?3:1:0)+' kg',notes:o.notes??''};
}
