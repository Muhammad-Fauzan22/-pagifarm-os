import {appEnv} from '@/lib/env';
import {cloudClient,isCloud} from '@/repositories/cloud/client';
export type PushState='off'|'on'|'denied'|'unsupported'|'iphone';
export const pushAvailable=isCloud&&import.meta.env.PROD;
const isIphone=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const supported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function call<T>(action:string,params:object={}):Promise<T>{
 const {data}=await cloudClient().auth.getSession();if(!data.session)throw new Error('Sesi habis. Silakan masuk kembali.');
 const r=await fetch(appEnv.supabaseUrl+'/functions/v1/pagifarm-push',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:appEnv.supabasePublishableKey,Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action,...params})}).catch(()=>{throw new Error('Layanan notifikasi tidak terjangkau. Coba lagi sebentar.');});
 const body=await r.json().catch(()=>({})) as {result?:T;error?:string};
 if(!r.ok)throw new Error(body.error||'Layanan notifikasi sedang bermasalah.');
 return body.result as T;
}
const current=async()=>{const reg=await navigator.serviceWorker.getRegistration();return (await reg?.pushManager.getSubscription())??null;};
const bytes=(key:string)=>Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const label=()=>{const u=navigator.userAgent;return isIphone()?'iPhone atau iPad':/Android/.test(u)?'HP Android':/Windows/.test(u)?'Laptop Windows':/Mac/.test(u)?'Mac':'Perangkat lain';};
async function save(s:PushSubscription){const k=s.toJSON().keys;await call('save',{endpoint:s.endpoint,p256dh:k?.p256dh,auth:k?.auth,label:label()});}
export async function pushState():Promise<PushState>{
 // Di iPhone, Safari baru menyediakan notifikasi setelah aplikasi dipasang ke Layar Utama.
 if(!supported())return isIphone()?'iphone':'unsupported';
 if(Notification.permission==='denied')return 'denied';
 return Notification.permission==='granted'&&await current()?'on':'off';
}
export async function enablePush(){
 // Izin diminta paling awal, langsung dari ketukan tombol; iPhone menolak bila didahului proses lain.
 const answer=await Notification.requestPermission();
 if(answer!=='granted')throw new Error('Izin notifikasi belum diberikan.');
 const reg=await navigator.serviceWorker.ready;
 const s=await current()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(await call<string>('key'))});
 try{await save(s);}catch(e){await s.unsubscribe();throw e;}
}
export async function disablePush(){const s=await current();if(!s)return;await call('remove',{endpoint:s.endpoint}).catch(()=>undefined);await s.unsubscribe();}
export async function testPush(){const s=await current();if(!s)throw new Error('Aktifkan dulu di perangkat ini.');await call('test',{endpoint:s.endpoint});}
/** Setelah masuk: perangkat yang sudah aktif dicatat atas nama akun yang sekarang dipakai. */
export async function claimDevice(){if(!pushAvailable||!supported()||Notification.permission!=='granted')return;const s=await current();if(s)await save(s);}
/** Sebelum keluar: HP ini berhenti menerima pemberitahuan akun tersebut. Tidak boleh menahan proses keluar. */
export async function releaseDevice(){
 if(!pushAvailable||!supported())return;
 await Promise.race([(async()=>{const s=await current();if(s){await s.unsubscribe();await call('remove',{endpoint:s.endpoint});}})().catch(()=>undefined),new Promise(done=>setTimeout(done,3000))]);
}
