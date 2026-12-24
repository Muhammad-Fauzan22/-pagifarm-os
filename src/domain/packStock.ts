import type {PackingBatch,SalesOrder} from '@/types/entities';
import {salesDispatchedGrams} from './commerceV2';
export interface PackStock {key:string;cropVarietyId:string;packSizeGrams:number;ready:number;reserved:number;free:number}
export const packKey=(crop:string,size:number)=>crop+'|'+size;
/**
 * Pack siap jual = hasil kemas dikurangi pack yang sudah dikirim. Stok hasil panen (kg) tetap satu-satunya
 * yang dipotong saat pengiriman, jadi barang yang sama tidak terhitung dua kali.
 */
export function packStock(batches:PackingBatch[],orders:SalesOrder[],ignoreOrderId?:string):Map<string,PackStock>{
 const out=new Map<string,PackStock>(),first=new Map<string,string>();
 for(const b of batches){const key=packKey(b.cropVarietyId,b.packSizeGrams),row=out.get(key)??{key,cropVarietyId:b.cropVarietyId,packSizeGrams:b.packSizeGrams,ready:0,reserved:0,free:0};row.ready+=b.packCount;out.set(key,row);if(b.packingDate<(first.get(key)??'9'))first.set(key,b.packingDate);}
 for(const o of orders){
  if(o.orderStatus==='DIBATALKAN'||o.id===ignoreOrderId)continue;
  o.items.forEach((l,i)=>{
   if(l.priceBasis!=='pack'||!l.packWeightGrams)return;const key=packKey(l.cropVarietyId,l.packWeightGrams),row=out.get(key);if(!row)return;
   const since=first.get(key)!,entries=o.dispatchEntries??[];
   // Kiriman sebelum pengemasan mulai dicatat tidak mengurangi pack yang dicatat sesudahnya.
   const counted=entries.length?entries.filter(e=>e.deliveryDate>=since).reduce((n,e)=>n+e.items.filter(x=>x.lineIndex===i).reduce((s,x)=>s+x.quantityGrams,0),0):o.inventoryDispatched&&(o.actualDeliveryDate??o.deliveryDate)>=since?salesDispatchedGrams(o,i):0;
   row.ready-=Math.round(counted/l.packWeightGrams);
   if(!o.inventoryDispatched)row.reserved+=Math.max(0,Math.round(((l.quantityGrams??0)-salesDispatchedGrams(o,i))/l.packWeightGrams));
  });
 }
 for(const row of out.values()){row.ready=Math.max(0,row.ready);row.free=row.ready-row.reserved;}
 return out;
}
