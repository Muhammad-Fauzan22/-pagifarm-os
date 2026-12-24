import type {CropVariety,InventoryCategory,InventoryItem,InventoryMovement,InventoryUnit,MonitoringLog,NurseryBatch} from '@/types/entities';
import {addCalendarDays,formatDateShort} from '@/utils/format';
import {activeMovements,formatQty} from './stockWork';

/** Pekerjaan lama tidak ditawarkan lagi, karena biasanya stoknya sudah dihitung ulang. */
export const OFFER_DAYS=14;
export interface UseSource {
 /** Tetap sama untuk pekerjaan yang sama di semua perangkat. */
 id:string;date:string;label:string;unit:'ml'|'biji'|'baki';
 /** Yang belum dikurangi dari stok. */
 left:number;
 /** Urutan pengurangan untuk pekerjaan ini. Ikut menjadi kunci, sehingga dua orang yang menyimpan bersamaan hanya tercatat sekali. */
 round:number;categories:InventoryCategory[];
}
const MONITORING=[['nutrisi','Nutrisi','nutrientAddedMl',['NUTRISI_A','NUTRISI_B']],['ph-up','pH Up','phUpAddedMl',['BAHAN_PERAWATAN']],['ph-down','pH Down','phDownAddedMl',['BAHAN_PERAWATAN']]] as const;
const PREFIX='kerja|',KEY=/^kerja\|([^|]+)\|(\d+)\|(\d+)$/,NOTE=/: ([\d,]+) (?:ml|biji|baki)( \(\d+ dari \d+\))?$/;
export const workKey=(s:Pick<UseSource,'id'|'round'>,slot:number)=>`${PREFIX}${s.id}|${s.round}|${slot}`;
/** Jumlah di akhir catatan dibaca lagi untuk mengetahui berapa yang sudah dikurangi. Barang terakhir tidak diberi "1 dari 2". */
export const workNote=(s:Pick<UseSource,'date'|'label'|'left'|'unit'>,slot=1,of=1)=>`${s.label} ${formatDateShort(s.date)}: ${String(s.left).replace('.',',')} ${s.unit}${slot<of?` (${slot} dari ${of})`:''}`;

/**
 * Berapa yang sudah dikurangi untuk satu pekerjaan. Barang disimpan berurutan, jadi satu putaran baru selesai bila barang terakhirnya ada.
 * Putaran yang sebagian barangnya dibatalkan tetap dianggap sudah dikurangi, supaya barang lainnya tidak terpotong dua kali.
 */
function progress(all:InventoryMovement[]):Map<string,{covered:number;round:number}>{
 const active=new Set(activeMovements(all).map(m=>m.id)),rounds=new Map<string,Map<number,{done:boolean;alive:boolean;dead:boolean;amount:number}>>();
 for(const m of all){const k=KEY.exec(m.idempotencyKey??'');if(!k)continue;
  const id=k[1],own=rounds.get(id)??new Map(),r=own.get(+k[2])??{done:false,alive:false,dead:false,amount:0},note=NOTE.exec(m.notes??'');
  if(active.has(m.id))r.alive=true;else r.dead=true;
  if(note&&(!note[2]||!r.done))r.amount=Number(note[1].replace(',','.'));if(note&&!note[2])r.done=true;
  own.set(+k[2],r);rounds.set(id,own);}
 return new Map([...rounds].map(([id,own])=>{let covered=0,round=0;
  for(const [n,r] of own){if(r.alive&&(r.done||r.dead))covered+=r.amount;round=Math.max(round,r.done||r.dead?n+1:n);}
  return [id,{covered,round}];}));
}
const tidy=(n:number)=>Math.round(n*1000)/1000;
export function pendingUse(d:{logs:MonitoringLog[];nursery:NurseryBatch[];crops:CropVariety[];movements:InventoryMovement[]},today:string):UseSource[]{
 const since=addCalendarDays(today,-OFFER_DAYS),seen=progress(d.movements),out:UseSource[]=[],inRange=(x:string)=>x>=since&&x<=today;
 for(const [key,label,field,categories] of MONITORING){const sums=new Map<string,number>();
  for(const l of d.logs)if(inRange(l.inspectionDate)&&l[field])sums.set(l.inspectionDate,(sums.get(l.inspectionDate)??0)+l[field]!);
  for(const [date,total] of sums){const id=date+'-'+key,p=seen.get(id),left=tidy(total-(p?.covered??0));if(left>0)out.push({id,date,label,unit:'ml',left,round:p?.round??0,categories:[...categories]});}}
 const crops=new Map(d.crops.map(c=>[c.id,c.varietyName]));
 for(const b of d.nursery){if(!inRange(b.sowingDate))continue;const left=b.seedsSown??b.trayCount??0,p=seen.get('semai-'+b.id);if(left>0&&!p?.covered)out.push({id:'semai-'+b.id,date:b.sowingDate,label:'Semai '+(crops.get(b.cropVarietyId)??b.batchCode),unit:b.seedsSown?'biji':'baki',left,round:p?.round??0,categories:['BENIH']});}
 return out.sort((a,b)=>b.date.localeCompare(a.date)||a.label.localeCompare(b.label));
}
/** Hanya satuan yang pasti sama. Benih dalam gram atau pupuk dalam botol diisi sendiri oleh petugas. */
export function convertUse(amount:number,from:UseSource['unit'],to:InventoryUnit):number|null{
 if(from==='ml')return to==='ml'?amount:to==='liter'?tidy(amount/1000):null;
 return from==='biji'&&to==='pcs'?amount:null;
}
/** Barang diusulkan hanya bila pilihannya tidak meragukan. */
export function suggestItems(s:UseSource,items:InventoryItem[]):InventoryItem[]{
 const ready=items.filter(i=>i.isActive&&!i.stockInitializationPending&&s.categories.includes(i.category));
 if(s.categories.includes('BAHAN_PERAWATAN')){const word=s.label.replace(/\W/g,'').toLowerCase(),named=ready.filter(i=>i.name.replace(/\W/g,'').toLowerCase().includes(word));return named.length===1?named:[];}
 if(s.categories.includes('BENIH')){const crop=s.label.replace(/^Semai /,'').toLowerCase(),named=ready.filter(i=>i.name.toLowerCase().includes(crop));return named.length===1?named:[];}
 return s.categories.flatMap(c=>{const own=ready.filter(i=>i.category===c);return own.length===1?own:[];});
}
export const workText=(s:UseSource)=>`${s.label} ${formatQty(s.left)} ${s.unit}`;
