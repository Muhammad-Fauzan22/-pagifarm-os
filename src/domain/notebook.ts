import type {WorkRow,WorkValues} from './worktables';
export const NOTE_COLORS={putih:'Putih',kuning:'Kuning',hijau:'Hijau',biru:'Biru',merah:'Merah'} as const;
export type NoteColor=keyof typeof NOTE_COLORS;
export interface NoteActor {id:string;isOwner:boolean;manages:boolean}
const deny=(m:string):never=>{throw Object.assign(new Error(m),{status:403});};
/** Catatan pribadi hanya untuk penulisnya, termasuk dari Pemilik. */
export const mayReadNote=(r:WorkRow,userId:string|undefined)=>r.values.shared===1||!!userId&&r.values.by===userId;
export function checkNote(old:WorkRow|undefined,next:WorkValues|null,actor:NoteActor):void{
 const mine=!old||old.values.by===actor.id;
 if(old&&!mayReadNote(old,actor.id))deny('Catatan ini milik orang lain.');
 if(!next){if(!mine&&!actor.isOwner)deny('Hanya penulisnya atau Pemilik yang bisa menghapus catatan bersama.');return;}
 if(!old&&next.by!==actor.id||old&&next.by!==old.values.by)deny('Nama penulis catatan tidak bisa diganti.');
 if(old&&!mine&&next.shared!==old.values.shared)deny('Hanya penulisnya yang bisa mengubah siapa yang boleh melihat.');
 if(!String(next.title).trim()&&!String(next.body).trim())throw new Error('Catatan masih kosong.');
 if(!(String(next.color) in NOTE_COLORS)||![0,1].includes(Number(next.pinned))||![0,1].includes(Number(next.shared)))throw new Error('Pilihan catatan tidak dikenal.');
}
/** Baris daftar centang ditulis "[ ] teks" atau "[x] teks", sehingga tetap terbaca sebagai teks biasa. */
export const parseLines=(body:string)=>body.split('\n').map(text=>{const m=/^\[( |x)\] ?(.*)$/.exec(text);return m?{check:true,done:m[1]==='x',text:m[2]}:{check:false,done:false,text};});
export const toggleLine=(body:string,at:number)=>body.split('\n').map((l,i)=>i!==at?l:l.startsWith('[x]')?'[ ]'+l.slice(3):l.startsWith('[ ]')?'[x]'+l.slice(3):l).join('\n');
export const asChecklist=(body:string)=>{const lines=body.split('\n'),all=lines.filter(l=>l.trim()).every(l=>/^\[( |x)\]/.test(l))&&!!body.trim();return lines.map(l=>all?l.replace(/^\[( |x)\] ?/,''):!l.trim()||/^\[( |x)\]/.test(l)?l:'[ ] '+l).join('\n')||'[ ] ';};

const DAY=864e5,span=(from:string,to:string)=>Math.round((Date.parse(to)-Date.parse(from))/DAY)+1;
export const sameWorker=(a:unknown,b:unknown)=>String(a).trim().toLowerCase().replace(/\s+/g,' ')===String(b).trim().toLowerCase().replace(/\s+/g,' ');
export const workSpan=(from:string,to:string)=>from&&to&&to>=from?span(from,to):0;
/** Satu orang tidak bisa bekerja lebih dari satu hari pada tanggal yang sama. */
export function checkWorkday(rows:WorkRow[],old:WorkRow|undefined,next:WorkValues|null,actor:NoteActor,today:string,id:string):void{
 if(old&&old.values.by!==actor.id&&!actor.manages)deny('Hanya pencatatnya atau pengelola tugas yang bisa mengubah hari kerja ini.');
 if(!next)return;
 if(!old&&next.by!==actor.id||old&&next.by!==old.values.by)deny('Nama pencatat hari kerja tidak bisa diganti.');
 const from=String(next.date),to=String(next.until),days=Number(next.days);
 if(to<from)throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
 if(to>today)throw new Error('Hari kerja yang belum terjadi belum bisa dicatat.');
 if(days*2%1||days<0.5||days>span(from,to))throw new Error('Jumlah hari harus kelipatan setengah dan tidak lebih dari '+span(from,to)+' hari.');
 for(const r of rows){
  if(r.archivedAt||r.id===id||!sameWorker(r.values.worker,next.worker)||String(r.values.until)<from||String(r.values.date)>to)continue;
  const single=from===to&&r.values.date===r.values.until;
  const onDay=single?rows.filter(x=>!x.archivedAt&&x.id!==id&&sameWorker(x.values.worker,next.worker)&&x.values.date===from&&x.values.until===from).reduce((n,x)=>n+Number(x.values.days),0):1;
  if(!single||onDay+days>1)throw new Error('Hari kerja '+String(next.worker).trim()+' pada tanggal itu sudah dicatat.');
 }
}
export interface WorkerTotal {worker:string;days:number;first:string;last:string;jobs:string[]}
/** Jawaban untuk "sudah kerja berapa hari?", dihitung dari baris yang sedang ditampilkan. */
export function workTotals(rows:WorkRow[]):WorkerTotal[]{
 const out:WorkerTotal[]=[];
 for(const r of rows){const v=r.values,job=String(v.job??'').trim();let t=out.find(x=>sameWorker(x.worker,v.worker));if(!t)out.push(t={worker:String(v.worker).trim(),days:0,first:String(v.date),last:String(v.until),jobs:[]});
  t.days+=Number(v.days);if(String(v.date)<t.first)t.first=String(v.date);if(String(v.until)>t.last)t.last=String(v.until);if(job&&!t.jobs.includes(job))t.jobs.push(job);}
 return out.sort((a,b)=>b.last.localeCompare(a.last)||a.worker.localeCompare(b.worker,'id'));
}
