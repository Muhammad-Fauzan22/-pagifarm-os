import type {WorkRow,WorkValues,Worktables} from './worktables';
import type {TrainingPackage} from './commercialWorkflow';
import type {AppSettings,CropVariety,Customer} from '@/types/entities';
/**
 * Daftar harga per tanggal berlaku. Harga baru selalu menjadi baris baru, jadi harga lama tetap bisa dilihat bertahun-tahun kemudian.
 * Tanggal kosong berarti berlaku sejak sebelum riwayat ini dimulai.
 */
export const PRICE_KINDS={sayur:'Harga jual sayur',pelatihan:'Paket pelatihan',pelanggan:'Tarif pelanggan',lain:'Lainnya'} as const;
export type PriceKind=keyof typeof PRICE_KINDS;
export interface Price {id:string;key:string;date:string;kind:PriceKind;ref:string;name:string;unit:string;priceIdr:number;note:string;by:string;stamp:string;row?:WorkRow}
export const saleUnit=(basis:'kg'|'pack',grams?:number|null)=>basis==='pack'?'pack '+(grams??0)+' g':'kg';
export const packGrams=(unit:string)=>{const m=/^pack (\d+) g$/.exec(unit);return m?Number(m[1]):null;};
export const priceKey=(kind:string,ref:string,name:string,unit:string)=>[kind,ref||name.trim().toLowerCase(),unit.trim().toLowerCase()].join('|');
export const toPrice=(r:WorkRow):Price=>{const v=r.values,kind=String(v.kind) as PriceKind,ref=String(v.ref??''),name=String(v.name),unit=String(v.unit);return {id:r.id,key:priceKey(kind,ref,name,unit),date:String(v.date??''),kind,ref,name,unit,priceIdr:Number(v.priceIdr),note:String(v.note??''),by:String(v.by??''),stamp:r.updatedAt,row:r};};
export const priceRows=(t:Worktables|undefined):Price[]=>(t?.prices??[]).filter(r=>!r.archivedAt).map(toPrice);
/** Terbaru lebih dulu. Dua harga pada tanggal yang sama: yang dicatat terakhir yang berlaku. */
export const newestFirst=(a:Price,b:Price)=>b.date.localeCompare(a.date)||b.stamp.localeCompare(a.stamp);
export const historyOf=(rows:Price[],key:string)=>rows.filter(p=>p.key===key).sort(newestFirst);
export const priceOn=(rows:Price[],key:string,date:string):Price|undefined=>historyOf(rows,key).find(p=>p.date<=date);
/** Harga jual umum satu sayuran pada tanggal itu, dipakai saat pelanggan tidak punya tarif sendiri. */
export function listPrices(rows:Price[],cropId:string,date:string):Price[]{
 const keys=[...new Set(rows.filter(p=>p.kind==='sayur'&&p.ref===cropId).map(p=>p.key))];
 return keys.flatMap(k=>priceOn(rows,k,date)??[]).sort((a,b)=>Number(a.unit!=='kg')-Number(b.unit!=='kg')||a.unit.localeCompare(b.unit,'id',{numeric:true}));
}
const dayOf=(stamp:string)=>new Date(Date.parse(stamp)+7*3600e3).toISOString().slice(0,10);
/** Harga yang sudah lewat hari pencatatannya hanya bisa diperbaiki Pemilik, supaya ingatan harga tidak berubah diam-diam. */
export function checkPrice(old:WorkRow|undefined,next:WorkValues|null,actor:{id:string;isOwner:boolean},today:string):void{
 const deny=(m:string)=>{throw Object.assign(new Error(m),{status:403});};
 if(old&&!actor.isOwner&&dayOf(old.updatedAt)<today)deny('Harga lama dikunci supaya riwayatnya utuh. Catat harga baru, atau minta Pemilik memperbaikinya.');
 if(!next)return;
 if(!(String(next.kind) in PRICE_KINDS))throw new Error('Jenis harga tidak dikenal.');
 if(!(Number(next.priceIdr)>0))throw new Error('Harga harus lebih dari nol.');
 if(!old&&next.by!==actor.id||old&&next.by!==old.values.by)deny('Nama pencatat harga tidak bisa diganti.');
}
type Source={settings?:Pick<AppSettings,'trainingPackages'|'worktables'>[];customers?:Customer[];crops?:Pick<CropVariety,'id'|'varietyName'>[]};
interface Live {key:string;kind:PriceKind;ref:string;name:string;unit:string;priceIdr:number}
/** Harga yang disimpan di tempat lain dan hanya punya angka terakhir: paket pelatihan dan tarif pelanggan. */
export function livePrices(packages:TrainingPackage[]=[],customers:Customer[]=[],crops:Source['crops']=[]):Live[]{
 const veg=new Map(crops!.map(c=>[c.id,c.varietyName])),row=(kind:PriceKind,ref:string,name:string,unit:string,priceIdr:number):Live=>({kind,ref,name:name.slice(0,200),unit,priceIdr,key:priceKey(kind,ref,name,unit)});
 return [...packages.filter(p=>p.active&&p.priceIdr>0).map(p=>row('pelatihan',p.id,p.name,p.basis,p.priceIdr)),
  ...customers.filter(c=>c.isActive).flatMap(c=>(c.tariffs??[]).map(t=>row('pelanggan',c.id+'|'+(t.cropVarietyId??'*'),c.name+' · '+(t.cropVarietyId?veg.get(t.cropVarietyId)??'Sayuran':'Semua sayuran'),saleUnit(t.basis,t.packWeightGrams),t.unitPriceIdr)))];
}
/** Dipanggil server setiap kali menyimpan: harga paket atau tarif yang berubah ditambahkan ke riwayat, bersama harga sebelumnya. */
export function rememberPrices<T extends Source>(before:Source,after:T,by:string,today:string,stamp:string,newId:()=>string):T{
 const cfg=after.settings?.[0];if(!cfg)return after;
 const read=(s:Source)=>new Map(livePrices(s.settings?.[0]?.trainingPackages,s.customers,s.crops).map(p=>[p.key,p]));
 const old=read(before),known=priceRows(cfg.worktables),add:WorkRow[]=[];
 const row=(p:Live,date:string,note:string):WorkRow=>({id:newId(),updatedAt:stamp,values:{date,kind:p.kind,ref:p.ref,name:p.name,unit:p.unit,priceIdr:p.priceIdr,note,by}});
 for(const p of read(after).values()){
  const was=old.get(p.key),last=priceOn(known,p.key,today);
  if(was&&was.priceIdr===p.priceIdr||last?.priceIdr===p.priceIdr)continue;
  if(was&&!last)add.push(row(was,'','Harga sebelum riwayat dimulai'));
  add.push(row(p,today,''));
 }
 if(!add.length)return after;
 const worktables={...cfg.worktables,prices:[...add.reverse(),...(cfg.worktables?.prices??[])]};
 return {...after,settings:[{...cfg,worktables},...after.settings!.slice(1)]};
}
