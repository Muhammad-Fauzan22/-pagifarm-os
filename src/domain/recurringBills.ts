import type {CashTransaction} from '@/types/entities';
import type {WorkRow} from './worktables';
export interface Bill {rowId:string;kind:'fixed'|'payroll';name:string;amountIdr:number;description:string;extra?:string;paid?:CashTransaction;requestId:string}
const MONTHS=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
/** Senin dari minggu sebuah tanggal. */
export function weekStart(day:string):string{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);}
export const periodOf=(kind:Bill['kind'],day:string)=>kind==='fixed'?day.slice(0,7):weekStart(day);
export const periodLabel=(kind:Bill['kind'],p:string)=>{const [y,m,d]=p.split('-');return kind==='fixed'?MONTHS[Number(m)-1]+' '+y:'minggu mulai '+Number(d)+' '+MONTHS[Number(m)-1]+' '+y;};
const code=(kind:Bill['kind'],p:string)=>kind==='fixed'?p.replace('-',''):p.slice(2).replace(/-/g,'');
/** Nomor transaksi diturunkan dari baris dan periodenya, sehingga satu tagihan tidak bisa tercatat dua kali, juga dari dua HP. */
export const billId=(rowId:string,kind:Bill['kind'],period:string,attempt=0)=>rowId.slice(0,-8)+code(kind,period)+attempt.toString(16).padStart(2,'0');
export function bills(kind:Bill['kind'],rows:WorkRow[],cash:CashTransaction[],period:string):Bill[]{
 const byId=new Map(cash.map(c=>[c.id,c]));
 return rows.filter(r=>!r.archivedAt).flatMap(r=>{
  const v=r.values,amountIdr=Number(kind==='fixed'?v.monthlyIdr:v.weeklyRateIdr)||0;if(!amountIdr)return [];
  const name=String(kind==='fixed'?v.label:v.worker),bonus=kind==='payroll'?Number(v.bonusIdr)||0:0;
  let attempt=0,found=byId.get(billId(r.id,kind,period));
  // Pembayaran yang dibatalkan boleh dicatat ulang dengan nomor berikutnya.
  while(found&&(found.reversalTransactionId||found.approvalStatus==='DIBATALKAN')&&attempt<255)found=byId.get(billId(r.id,kind,period,++attempt));
  return [{rowId:r.id,kind,name,amountIdr,description:((kind==='fixed'?name:'Gaji '+name)+', '+periodLabel(kind,period)).slice(0,250),extra:bonus?String(bonus):undefined,paid:found,requestId:billId(r.id,kind,period,attempt)}];
 });
}
