import { monday, shift, views, type Entry } from './workspace';
import { STAGES } from './noteCard';

export const sections = ['pintasan','masuk','lihat','detail','form','rencana'] as const;
export const columns = ['Sumber','Penulis / pelaksana','Status','Tenggat','Progres'] as const;
export const periods = ['Semua tenggat','Besok','Pekan ini','Pekan depan','7 hari ke depan','Rentang tanggal'] as const;
export const sorts = ['Tenggat terdekat','Terbaru','A–Z'] as const;
export const conditions = ['Semua isi','Dengan lampiran','Ada langkah terbuka','Semua langkah selesai','Belum selesai'] as const;
export type Lens={name:string;view:typeof views[number];kind:string;status:string;sort:string;period:string;condition:string;after:string;before:string;hidden:string[]};
export function checkDate(s: string) {
 return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
}
export function range(period:string,today:string,a:string,b:string):[string,string]{
 const mon=monday(today)
 switch(period){
 case 'Besok':return [shift(today,1),shift(today,1)]
 case 'Pekan ini':return [mon,shift(mon,6)]
 case 'Pekan depan':return [shift(mon,7),shift(mon,13)]
 case '7 hari ke depan':return [shift(today,1),shift(today,7)]
 case 'Rentang tanggal':return [a,b]
 default:return ['','']
 }
}
export function extra(e:Entry,[a,b]:[string,string],condition:string){
 if((a||b)&&(!e.due||e.due<a||(b&&e.due>b)))return false
 if(condition==='Dengan lampiran')return !!e.attached
 if(condition==='Belum selesai')return e.stage!==STAGES[2]
 if(condition==='Ada langkah terbuka')return !!e.steps&&e.steps.done<e.steps.total
 if(condition==='Semua langkah selesai')return !!e.steps?.total&&e.steps.done===e.steps.total
 return true
}
export function isLens(v:unknown):v is Lens {
 if(!v||typeof v!=='object')return false
 const x=v as Lens
 return typeof x.name==='string'&&!!x.name.trim()&&x.name.length<=40&&views.includes(x.view)&&
 (['','Catatan','Tugas','Milik saya']).includes(x.kind)&&['',...STAGES,'Terlambat','Hari ini','Tanpa tenggat','Disematkan'].includes(x.status)&&
 sorts.some(a=>x.sort===a)&&periods.some(a=>x.period===a)&&conditions.some(a=>x.condition===a)&&
 [x.after,x.before].every(a=>typeof a==='string'&&(!a||checkDate(a)))&&(!x.after||!x.before||x.before>=x.after)&&Array.isArray(x.hidden)&&x.hidden.every((a)=>columns.some(c=>a===c))
}
export function byGroup(items:Entry[],by:'kind'|'person'|'stage'|'due'){
 const buckets=new Map<string,Entry[]>()
 for(const x of items){const key=x[by]||'Tanpa tenggat';const rows=buckets.get(key)??[];rows.push(x);buckets.set(key,rows)}
 return Array.from(buckets)
}
export const fieldTypes=['text','number','date','choice'] as const
export type Field={label:string;type:string;choices:string;required:boolean}
export type Blueprint={title:string;fields:Field[];steps:string[];offset:string;rule:string}
export const choices=(s:string)=>Array.from(new Set(s.split('|').map(x=>x.trim()).filter(Boolean)))
export function blueprint(v:unknown):v is Blueprint{
 if(!v||typeof v!=='object')return false
 const x=v as Blueprint
 const clean=(s:unknown,n:number)=>typeof s==='string'&&!!s.trim()&&s.length<=n&&!/[\r\n]/.test(s)
 return clean(x.title,200)&&['','0','1','7'].includes(x.offset)&&['','pin','warn'].includes(x.rule)&&
 Array.isArray(x.fields)&&x.fields.length<=12&&x.fields.every(f=>f&&clean(f.label,60)&&fieldTypes.some(t=>t===f.type)&&typeof f.required==='boolean'&&typeof f.choices==='string'&&f.choices.length<=300&&(f.type!=='choice'||choices(f.choices).length>=2))&&
 new Set(x.fields.map(f=>f.label.trim().toLowerCase())).size===x.fields.length&&Array.isArray(x.steps)&&x.steps.length<=30&&x.steps.every(s=>clean(s,200))
}
export function cleanBlueprint(x:Blueprint):Blueprint {
 return {title:x.title.trim(),fields:x.fields.map(f=>({label:f.label.trim(),type:f.type,choices:f.type==='choice'?f.choices:'',required:f.required})),steps:x.steps.map(s=>s.trim()),offset:x.offset,rule:x.rule}
}
export function moveBlock(text:string,index:number,step:-1|1){
 const rows=text.split('\n'),next=index+step
 if(!Number.isInteger(index)||index<0||index>=rows.length||next<0||next>=rows.length)return text
 ;[rows[index],rows[next]]=[rows[next],rows[index]]
 return rows.join('\n')
}

// Perintah terstruktur. Teks pengguna tidak pernah masuk ke URL.
export const filters = [
 {key:'tertunda',label:'Pekerjaan terlambat',kind:'',status:'Terlambat',period:periods[0],condition:conditions[0],words:'lewat tenggat terlambat tertunda'},
 {key:'milik',label:'Pekerjaan saya pekan ini',kind:'Milik saya',status:'',period:'Pekan ini',condition:'Belum selesai',words:'tugas saya minggu ini belum selesai'},
 {key:'lampiran',label:'Catatan dengan lampiran',kind:'Catatan',status:'',period:periods[0],condition:'Dengan lampiran',words:'tautan foto link'},
 {key:'besok',label:'Pekerjaan besok',kind:'',status:'',period:'Besok',condition:'Belum selesai',words:'catatan tugas besok belum selesai'},
 {key:'langkah',label:'Catatan dengan langkah terbuka',kind:'Catatan',status:'',period:periods[0],condition:'Ada langkah terbuka',words:'ceklist daftar centang belum selesai'},
]
export function agendaDraft(rows:Entry[]){
 return rows.map(e=>'[ ] '+e.title.replace(/\s+/g,' ').trim()+(e.due?' · '+e.due:'')).join('\n')
}
