import {useSyncExternalStore} from 'react';
import {serverReady} from '@/app/serverReady';
import {createMonitoringLogV2Tx} from '@/repositories/local/store';
import {isCloud,ServerRejected} from '@/repositories/cloud/client';
import type {MonitoringV2Input} from '@/domain/monitoringMeasurements';
import type {StaffProfile} from '@/types/entities';
import {generateId} from '@/utils/id';

/** Catatan monitoring yang belum pasti sampai di server. Disimpan per akun di perangkat ini, jadi tetap ada setelah aplikasi ditutup. */
export interface PendingLog {input:MonitoringV2Input&{requestId:string;recordedAt:string};error?:string}
type Actor=Pick<StaffProfile,'id'|'fullName'|'role'>;
const PREFIX='pagifarm_monitoring_tunda:',keyOf=(user:string,id:string)=>PREFIX+user+':'+id,listeners=new Set<()=>void>();
let cache:{user:string;raw:string;rows:PendingLog[]}|null=null;
/** Sedang dikirim langsung dari formulir, jadi belum terhitung tertunda. */
const sending=new Set<string>();
export const isSending=(p:PendingLog)=>sending.has(p.input.requestId);
const changed=()=>listeners.forEach(f=>f());
export function readPending(user:string):PendingLog[]{
 try{
  const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)??'').filter(k=>k.startsWith(PREFIX+user+':')),raw=keys.sort().map(k=>localStorage.getItem(k)).join('\n');
  if(cache?.user!==user||cache.raw!==raw)cache={user,raw,rows:raw?raw.split('\n').flatMap(t=>{try{return [JSON.parse(t) as PendingLog];}catch{return [];}}).sort((a,b)=>a.input.recordedAt.localeCompare(b.input.recordedAt)):[]};
  return cache.rows;
 }catch{return [];}
}
const keep=(user:string,row:PendingLog)=>{localStorage.setItem(keyOf(user,row.input.requestId),JSON.stringify(row));changed();};
export const dropPending=(user:string,id:string)=>{try{localStorage.removeItem(keyOf(user,id));}catch{/* penyimpanan dibatasi */}changed();};
export const usePending=(user:string)=>useSyncExternalStore(f=>{listeners.add(f);window.addEventListener('storage',f);return()=>{listeners.delete(f);window.removeEventListener('storage',f);};},()=>readPending(user));

/** Ditolak berarti server menjawab dengan alasan. Sesi habis, versi lama, dan gangguan server dicoba lagi nanti. */
const refused=(e:unknown)=>e instanceof ServerRejected&&e.status>=400&&e.status<500&&![401,408,409,426,429].includes(e.status);
async function send(input:PendingLog['input'],actor:Actor){
 // Data yang berubah di perangkat lain dimuat ulang dulu oleh lapisan cloud, lalu catatan yang sama dikirim lagi.
 for(let i=0;;i++)try{return await createMonitoringLogV2Tx(input,actor);}catch(e){if(!(e instanceof ServerRejected&&e.status===409)||i>=2)throw e;}
}
/** 'terkirim' bila sudah di server, 'ditunda' bila menunggu internet. Penolakan server dilempar agar bisa diperbaiki di formulir. */
export async function saveMonitoring(v:MonitoringV2Input,actor:Actor,isOffline:boolean):Promise<'terkirim'|'ditunda'>{
 if(!isCloud||!serverReady){await createMonitoringLogV2Tx(v,actor,isOffline);return 'terkirim';}
 if(readPending(actor.id).some(p=>p.input.areaId===v.areaId&&p.input.inspectionDate===v.inspectionDate&&p.input.shift===v.shift))throw new Error('Meja ini sudah dicatat pada tanggal dan shift itu, dan sedang menunggu internet.');
 const input={...v,requestId:generateId(),recordedAt:new Date().toISOString()};
 sending.add(input.requestId);let stored=true;try{keep(actor.id,{input});}catch{stored=false;}
 try{await send(input,actor);dropPending(actor.id,input.requestId);return 'terkirim';}
 catch(e){if(refused(e)){dropPending(actor.id,input.requestId);throw e;}if(!stored)throw new Error('Belum terkirim, dan perangkat ini tidak bisa menyimpan sementara. Jangan tutup formulir, lalu coba lagi.');return 'ditunda';}
 finally{sending.delete(input.requestId);changed();}
}
let running:Promise<number>|null=null;
/** Mengirim semua yang tertunda satu per satu. Yang ditolak server tetap disimpan bersama alasannya. */
export function flushPending(actor:Actor,retryRefused=false):Promise<number>{
 if(running)return running;
 const work=(async()=>{let sent=0;for(const p of readPending(actor.id)){
  if(sending.has(p.input.requestId)||p.error&&!retryRefused)continue;
  try{await send(p.input,actor);dropPending(actor.id,p.input.requestId);sent++;}
  catch(e){if(!refused(e))break;keep(actor.id,{...p,error:(e as Error).message});}
 }return sent;})();
 // Dilepas lewat finally pada janji, karena antrean kosong selesai sebelum penanda ini terpasang.
 return running=work.finally(()=>{running=null;});
}
