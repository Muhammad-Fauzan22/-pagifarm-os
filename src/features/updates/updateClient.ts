import { CURRENT_RELEASE, parseRelease, requiresUpdate, type WorkerRelease } from '@/domain/appRelease';
import { freezeCriticalWork, unfreezeCriticalWork } from './criticalWork';

type State={release:WorkerRelease|null;required:boolean;deferred:boolean;checking:boolean;applying:boolean;status:string;available:boolean};
let state:State={release:null,required:false,deferred:false,checking:false,applying:false,status:'Belum memeriksa pembaruan.',available:false};
const listeners=new Set<()=>void>();
const emit=(part:Partial<State>)=>{state={...state,...part};listeners.forEach(fn=>fn());};
export const getUpdateState=()=>state;
export function subscribeUpdate(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
let registration:ServiceWorkerRegistration|undefined;
let started=false;
let wanted:string|undefined;
let activationTimer:ReturnType<typeof setTimeout>|undefined;
let deferredTimer:ReturnType<typeof setTimeout>|undefined;
let memoryDeferral:{revision:string;until:number}|undefined;
const deferralKey='pagifarm_update_deferred_v1';
const waitMs=4*60*60*1000;
function deferred(revision:string){
 if(memoryDeferral?.revision===revision&&memoryDeferral.until>Date.now())return true;
 try{const d=JSON.parse(localStorage.getItem(deferralKey)||'null');return d?.revision===revision&&Number.isFinite(d.until)&&d.until>Date.now();}catch{return false;}
}
function message(worker:ServiceWorker,msg:unknown,timeout=5000):Promise<unknown>{
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  const timer=setTimeout(()=>{channel.port1.close();reject(new Error('Pembaruan belum dapat dipastikan. Coba lagi.'));},timeout);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
  try{worker.postMessage(msg,[channel.port2]);}catch(e){clearTimeout(timer);channel.port1.close();reject(e);}
 });
}
let inspection=0;
async function inspect(){
 const ticket=++inspection,waiting=registration?.waiting;
 if(!waiting||!navigator.serviceWorker.controller){
  if(!state.applying)emit({release:null,required:false,deferred:false,status:'Tidak ada pembaruan siap dipasang.'});
  return;
 }
 try{
  const r=parseRelease(await message(waiting,{type:'PF_RELEASE_INFO'}));
  if(ticket!==inspection||registration?.waiting!==waiting)return;
  if(!r){emit({status:'Informasi pembaruan tidak valid. Hubungi administrator.'});return;}
  const required=requiresUpdate(CURRENT_RELEASE.version,r);
  const postpone=deferred(r.revision);
  emit({release:r,required,deferred:!required&&postpone,status:'Pembaruan siap dipasang.'});
 }catch{if(ticket===inspection)emit({status:'Informasi pembaruan belum tersedia. Coba periksa kembali.'});}
}
export async function checkForUpdate(manual=false){
 if(!registration||state.checking||state.applying)return;
 if(manual){memoryDeferral=undefined;try{localStorage.removeItem(deferralKey);}catch{/* restricted storage */}}
 emit({checking:true,...(manual?{deferred:false}:{})});
 try{
  if(!navigator.onLine){emit({status:'Tidak dapat memeriksa versi saat offline.'});return;}
  await registration.update();await inspect();
  if(manual&&state.release&&!state.required)emit({deferred:false});
 }catch{emit({status:'Gagal memeriksa pembaruan. Coba kembali saat online.'});}
 finally{emit({checking:false});}
}
function watch(worker:ServiceWorker|null){
 if(!worker)return;
 worker.addEventListener('statechange',()=>{if(worker.state==='installed'||worker.state==='redundant')void inspect();});
}
export function initAppUpdates(){
 if(started)return;started=true;
 if(!('serviceWorker' in navigator)||!import.meta.env.PROD){emit({status:'Pemeriksaan versi tersedia pada aplikasi yang dibangun.',available:false});return;}
 emit({available:true});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  const worker=navigator.serviceWorker.controller;const expected=wanted;
  if(!worker||!expected)return; // first install and all non-initiating windows never reload
  void message(worker,{type:'PF_RELEASE_INFO'}).then(raw=>{
   if(wanted!==expected||parseRelease(raw)?.revision!==expected)return;
   clearTimeout(activationTimer);wanted=undefined;window.location.reload();
  }).catch(()=>{ /* timeout recovers without forcing a reload */ });
 });
 const start=async()=>{
  try{
   registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
   registration.addEventListener('updatefound',()=>watch(registration?.installing??null));
   watch(registration.installing);await inspect();void checkForUpdate();
  }catch{emit({available:false,status:'Pemeriksaan versi belum tersedia. Buka kembali aplikasi saat online.'});}
 };
 if(document.readyState==='complete')void start();else window.addEventListener('load',()=>void start(),{once:true});
 const maybeCheck=()=>{if(document.visibilityState==='visible')void checkForUpdate();};
 window.addEventListener('focus',maybeCheck);
 window.addEventListener('online',maybeCheck);
 document.addEventListener('visibilitychange',maybeCheck);
 setInterval(maybeCheck,5*60*1000);
}
export function postponeUpdate(){
 if(!state.release||state.required||state.applying)return;
 memoryDeferral={revision:state.release.revision,until:Date.now()+waitMs};
 try{localStorage.setItem(deferralKey,JSON.stringify(memoryDeferral));}catch{/* session only */}
 emit({deferred:true});
 clearTimeout(deferredTimer);deferredTimer=setTimeout(()=>{emit({deferred:false});void checkForUpdate();},waitMs);
}
function failed(status:string){
 clearTimeout(activationTimer);wanted=undefined;unfreezeCriticalWork();emit({applying:false,status});
}
export async function activateUpdate(){
 const waiting=registration?.waiting,release=state.release;
 if(!waiting||!release||state.applying)return;
 if(!freezeCriticalWork()){emit({status:'Penyimpanan masih berlangsung. Tunggu hingga selesai.'});return;}
 wanted=release.revision;emit({applying:true,deferred:false,status:'Memasang pembaruan…'});
 activationTimer=setTimeout(()=>failed('Pembaruan belum terkonfirmasi. Tutup aplikasi setelah menyimpan pekerjaan, lalu buka kembali.'),15000);
 try{
  const reply=await message(waiting,{type:'PF_ACTIVATE_RELEASE',revision:release.revision}) as {ok?:boolean;reason?:string};
  if(!reply?.ok)failed(reply?.reason==='other-windows'?'Tutup jendela PagiFarm OS lain pada perangkat ini, lalu coba lagi.':'Pembaruan belum dapat dipasang. Coba lagi.');
 }catch(e){failed(e instanceof Error?e.message:'Pembaruan belum dapat dipasang.');}
}
