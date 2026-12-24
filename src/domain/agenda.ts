import type {AgendaCategory,AgendaEvent,UserRole} from '@/types/entities';
import {jakartaDateTime,reminderTime} from './coordination';

/** Jenis yang boleh diisi tangan. Tugas dan Pelatihan mengikuti halamannya sendiri. */
export const MANUAL_AGENDA=['KEBUN','PERSONAL','PANEN','PENGIRIMAN'] as const satisfies readonly AgendaCategory[];
export type AgendaInput={title:string;date:string;time?:string;category:AgendaCategory;notes?:string;reminderAt?:string};

/** "08.00 cek filter" menjadi jam dan judul. Tanpa jam di depan, agendanya sepanjang hari. */
export function parseAgendaText(text:string):{title:string;time?:string}{
 const clean=text.replace(/\s+/g,' ').trim(),m=/^(?:jam |pukul )?([01]?\d|2[0-3])[.:]([0-5]\d)(?: wib)?(?: |$)/i.exec(clean);
 return m?{time:m[1].padStart(2,'0')+':'+m[2],title:clean.slice(m[0].length).trim()}:{title:clean};
}
export const agendaText=(e:{title:string;time?:string})=>(e.time?e.time.replace(':','.')+' ':'')+e.title;
export const mayEditAgenda=(e:AgendaEvent,user:{id:string;role:UserRole},manage:boolean)=>
 !e.source&&!!e.creatorId&&!e.cancelledAt&&(e.category==='PERSONAL'?e.creatorId===user.id:manage);
const end=(date:string,time?:string)=>Date.parse(jakartaDateTime(date,time||'23:59'));
/** Pengingat ikut bergeser bersama agendanya. Yang sudah lewat dilepas karena tidak bisa berbunyi lagi. */
export function movedReminder(old:AgendaEvent,date:string,time?:string,now=Date.now()):string|undefined{
 if(!old.reminderAt)return undefined;
 const at=Date.parse(old.reminderAt)+end(date,time)-end(old.date,old.time);
 return at>now?new Date(at).toISOString():undefined;
}
export function defaultReminder(date:string,time:string|undefined,lead:number|null|undefined,now=Date.now()):string|undefined{
 if(lead==null)return undefined;
 const at=reminderTime(date,time||'23:59',lead);
 return at&&Date.parse(at)>now?at:undefined;
}
export function checkAgenda(input:AgendaInput,now=Date.now()):AgendaInput{
 const title=input.title.trim();
 if(!title)throw new Error('Isi judul agenda.');
 if(title.length>120)throw new Error('Judul agenda paling panjang 120 huruf. Pindahkan sisanya ke catatan.');
 const last=end(input.date,input.time);
 if(input.reminderAt&&(Date.parse(input.reminderAt)<=now||Date.parse(input.reminderAt)>last))throw new Error('Pengingat harus di masa depan dan tidak melampaui agenda.');
 return {title,date:input.date,time:input.time||undefined,category:input.category,notes:input.notes?.trim()||undefined,reminderAt:input.reminderAt};
}
