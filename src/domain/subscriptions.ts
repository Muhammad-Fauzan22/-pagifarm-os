import type {SalesOrder} from '@/types/entities';
import type {WorkRow} from './worktables';
export const WEEKDAYS=['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'];
export const weekdayOf=(day:string)=>(new Date(day+'T00:00:00Z').getUTCDay()+6)%7+1;
const add=(day:string,n:number)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
/** Nomor pesanan diturunkan dari langganan dan tanggal kirimnya, jadi satu pekan tidak bisa dibuat dua kali. */
export const subscriptionOrderId=(rowId:string,day:string)=>rowId.slice(0,-8)+day.replace(/-/g,'');
export interface DueOrder {rowId:string;source:SalesOrder;deliveryDate:string;requestId:string;note:string}
/** Kiriman langganan dalam tujuh hari ke depan yang pesanannya belum dibuat. */
export function dueSubscriptions(rows:WorkRow[],orders:SalesOrder[],today:string):DueOrder[]{
 const byId=new Map(orders.map(o=>[o.id,o]));
 return rows.filter(r=>!r.archivedAt).flatMap(r=>{
  const source=byId.get(String(r.values.orderId)),start=String(r.values.startDate);if(!source)return [];
  const from=start>today?start:today,deliveryDate=add(from,(Number(r.values.weekday)-weekdayOf(from)+7)%7),requestId=subscriptionOrderId(r.id,deliveryDate);
  return deliveryDate>add(today,7)||byId.has(requestId)?[]:[{rowId:r.id,source,deliveryDate,requestId,note:String(r.values.note??'')}];
 }).sort((a,b)=>a.deliveryDate.localeCompare(b.deliveryDate));
}
