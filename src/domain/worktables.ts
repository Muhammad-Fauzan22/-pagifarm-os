import {z} from 'zod';
import type {Permission} from './policies';
import {checkRequest} from './purchaseRequests';
import {checkPrice} from './priceBook';
import {checkNote,checkWorkday,mayReadNote} from './notebook';
import {checkDataCheck} from './dataUpdates';
type Field={key:string;label:string;kind:'text'|'long'|'date'|'number'|'money';min?:number;step?:number;optional?:boolean};
type Definition={title:string;read:Permission;write:Permission;fields:Field[];limit?:number;total?:{label:string;value:(v:WorkValues)=>number}};
export type WorkValues=Record<string,string|number>;
const text=(key:string,label:string,optional=false):Field=>({key,label,kind:'text',optional});
const long=(key:string,label:string):Field=>({key,label,kind:'long',optional:true});
const date=(key:string,label:string,optional=false):Field=>({key,label,kind:'date',optional});
const num=(key:string,label:string,min=0,step=1):Field=>({key,label,kind:'number',min,step});
const money=(key:string,label:string):Field=>({key,label,kind:'money',min:0,step:1});
const n=(v:WorkValues,key:string)=>Number(v[key]||0);
export const WORKTABLES={
 fixed:{title:'Beban tetap bulanan',read:'finance.view',write:'finance.manage',fields:[text('label','Nama beban'),money('monthlyIdr','Nominal bulanan (Rp)')],total:{label:'Komitmen bulanan',value:v=>n(v,'monthlyIdr')}},
 payroll:{title:'Perencanaan gaji mingguan',read:'finance.view',write:'finance.manage',fields:[text('worker','Nama pekerja'),money('weeklyRateIdr','Tarif per minggu (Rp)'),num('weeks','Jumlah minggu',1),money('bonusIdr','Bonus (Rp)')],total:{label:'Total rencana gaji',value:v=>n(v,'weeklyRateIdr')*n(v,'weeks')+n(v,'bonusIdr')}},
 rab:{title:'RAB instalasi hidroponik',read:'finance.view',write:'finance.manage',fields:[text('item','Nama material'),num('qty','Jumlah',0.001,0.001),money('unitPriceIdr','Harga satuan (Rp)')],total:{label:'Total estimasi RAB',value:v=>Math.round(n(v,'qty')*n(v,'unitPriceIdr'))}},
 office:{title:'Aset kantor & servis',read:'inventory.view',write:'inventory.manage',fields:[text('name','Nama aset'),num('qty','Jumlah',1),text('condition','Kondisi'),num('serviceIntervalDays','Interval servis (hari)'),date('lastServiceDate','Servis terakhir',true)]},
 facilities:{title:'Sarana kebun',read:'inventory.view',write:'inventory.manage',fields:[text('name','Nama sarana'),num('qty','Jumlah',1),text('condition','Kondisi')]},
 electricity:{title:'Pemakaian listrik',read:'inventory.view',write:'inventory.manage',fields:[date('date','Tanggal'),num('kwh','kWh',0,0.001),money('costIdr','Biaya (Rp)'),text('note','Keterangan',true)],total:{label:'Total biaya dicatat',value:v=>n(v,'costIdr')}},
 hydro:{title:'Catatan margin produk hidroponik',read:'sales.view',write:'sales.manage',fields:[date('date','Tanggal'),text('productName','Nama produk'),text('sourceName','Sumber / pemasok'),money('costIdr','Modal (Rp)'),money('revenueIdr','Pendapatan (Rp)')],total:{label:'Margin catatan',value:v=>n(v,'revenueIdr')-n(v,'costIdr')}},
 requests:{title:'Permintaan belanja',read:'inventory.view',write:'inventory.view',fields:[date('date','Tanggal'),text('item','Barang'),num('qty','Jumlah',0.001,0.001),text('unit','Satuan'),text('reason','Untuk apa',true),text('status','Status'),text('by','Diminta oleh'),text('decision','Keputusan',true)]},
 subscriptions:{title:'Pesanan langganan',read:'sales.view',write:'sales.manage',fields:[text('orderId','Pesanan contoh'),num('weekday','Hari kirim',1),date('startDate','Mulai'),text('note','Catatan',true)]},
 invoiceTemplates:{title:'Template invoice',read:'receivables.view',write:'receivables.manage',fields:[text('name','Nama template'),text('title','Judul'),text('notes','Catatan',true),text('signer','Penanda tangan'),num('hideBenefits','Sembunyikan fasilitas')]},
 prices:{title:'Daftar harga',read:'sales.view',write:'sales.manage',limit:5000,fields:[date('date','Berlaku mulai',true),text('kind','Jenis'),text('ref','Acuan',true),text('name','Nama'),text('unit','Satuan'),money('priceIdr','Harga (Rp)'),text('note','Keterangan',true),text('by','Dicatat oleh')]},
 notes:{title:'Catatan',read:'dashboard.view',write:'dashboard.view',fields:[date('date','Tanggal'),text('title','Judul',true),long('body','Isi'),text('color','Warna'),num('pinned','Disematkan'),num('shared','Dibagikan ke tim'),text('by','Penulis')]},
 workdays:{title:'Hari kerja',read:'dashboard.view',write:'dashboard.view',limit:5000,fields:[date('date','Dari'),date('until','Sampai'),text('worker','Nama pekerja'),num('days','Jumlah hari',0.5,0.5),text('job','Pekerjaan',true),text('by','Dicatat oleh')]},
 checks:{title:'Data yang sudah dicek',read:'dashboard.view',write:'dashboard.view',fields:[date('date','Tanggal'),text('key','Hal'),text('by','Dicek oleh')]},
} satisfies Record<string,Definition>;
export type WorktableKey=keyof typeof WORKTABLES;
export interface WorkRow {id:string;values:WorkValues;updatedAt:string;archivedAt?:string}
export type Worktables=Partial<Record<WorktableKey,WorkRow[]>>;
export const worktableKeySchema=z.enum(['fixed','payroll','rab','office','facilities','electricity','hydro','requests','subscriptions','invoiceTemplates','prices','notes','workdays','checks']);
const recordSchema=z.strictObject({group:worktableKeySchema,id:z.string().uuid(),expectedUpdatedAt:z.string().max(50).nullable(),values:z.record(z.string(),z.union([z.string(),z.number()])),archive:z.boolean()});
export function worktableDefinition(key:WorktableKey):Definition{return WORKTABLES[key];}
export function parseWorkrow(input:unknown){
 const p=recordSchema.parse(input);const config=worktableDefinition(p.group);
 if(p.archive){if(!p.expectedUpdatedAt)throw new Error('Baris baru tidak dapat diarsipkan.');return p;}
 const out:WorkValues={};
 if(Object.keys(p.values).length!==config.fields.length)throw new Error('Kolom tidak cocok.');
 for(const f of config.fields){
  const v=p.values[f.key];
  if(f.kind==='text'){out[f.key]=z.string().trim().min(f.optional?0:1,f.label+' wajib diisi.').max(200).parse(v);}
  else if(f.kind==='long'){out[f.key]=z.string().max(4000,f.label+' maksimal 4.000 huruf.').parse(v);}
  else if(f.kind==='date'){out[f.key]=z.string().refine(s=>!!f.optional&&s===''||/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s,'Tanggal tidak valid.').parse(v);}
  else {const x=z.number().finite().min(f.min??0).max(f.kind==='money'?1e10:1e6).parse(v);if(f.step===1&&!Number.isInteger(x)||f.step!==1&&Math.abs(x*1000-Math.round(x*1000))>1e-6)throw new Error('Ketelitian angka tidak valid.');out[f.key]=x;}
 }
 if(config.total&&!Number.isSafeInteger(config.total.value(out)))throw new Error('Total melampaui batas nominal.');
 return {...p,values:out};
}
export function updateWorktable(current:Worktables,input:unknown,stamp:string):Worktables{
 const p=parseWorkrow(input),rows=current[p.group]??[],old=rows.find(r=>r.id===p.id);
 if(old?.archivedAt||old&&old.updatedAt!==p.expectedUpdatedAt||!old&&p.expectedUpdatedAt!==null)throw new Error('Data telah berubah. Muat ulang baris dan coba kembali.');
 const limit=worktableDefinition(p.group).limit??1000;
 if(!old&&rows.length>=limit)throw new Error('Batas '+limit+' catatan per tabel tercapai.');
 const next:WorkRow={id:p.id,values:p.archive?old!.values:p.values,updatedAt:stamp,...(p.archive?{archivedAt:stamp}:{})};
 return {...current,[p.group]:old?rows.map(r=>r.id===p.id?next:r):[next,...rows]};
}
export function visibleWorktables(current:Worktables,can:(p:Permission)=>boolean,userId?:string):Worktables{
 return Object.fromEntries(Object.entries(current).filter(([key])=>worktableKeySchema.safeParse(key).success&&can(worktableDefinition(key as WorktableKey).read)).map(([key,rows])=>[key,rows.filter(r=>!r.archivedAt&&(key!=='notes'||mayReadNote(r,userId)))]));
}
/** Aturan tiap tabel di luar bentuk kolomnya. Dipakai aplikasi sebelum mengirim dan server sebelum menyimpan. */
export function checkWorkrow(current:Worktables,p:ReturnType<typeof parseWorkrow>,actor:{id:string;isOwner:boolean;can:(x:Permission)=>boolean},today:string):void{
 const rows=current[p.group]??[],old=rows.find(r=>r.id===p.id),next=p.archive?null:p.values as WorkValues,who={id:actor.id,isOwner:actor.isOwner,manages:actor.can('tasks.manage')};
 if(p.group==='requests')checkRequest(old,next,{id:actor.id,canDecide:actor.can('purchasing.manage')});
 if(p.group==='prices')checkPrice(old,next,who,today);
 if(p.group==='notes')checkNote(old,next,who);
 if(p.group==='workdays')checkWorkday(rows,old,next,who,today,p.id);
 if(p.group==='checks')checkDataCheck(next,actor,today);
}
