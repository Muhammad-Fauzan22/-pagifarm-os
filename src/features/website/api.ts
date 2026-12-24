import {appEnv} from '@/lib/env';
import {cloudClient} from '@/repositories/cloud/client';
import {trackCriticalWork} from '@/features/updates/criticalWork';
import type {CmsDraft,CmsGroup} from '@/domain/websiteCms';
import type {SitePayload} from '@/domain/websiteDraft';
export const SITE_URL=(import.meta.env.VITE_WEBSITE_URL as string|undefined)||'https://pagifarm-living-experience.netlify.app';
export type Change={group:CmsGroup;id:string;data:unknown};
export type History={events:{id:number;action:string;actor_id:string;group_key:string|null;record_id:string|null;revision:number;created_at:string}[];publications:{id:number;actor_id:string;revision:number;published_at:string}[]};
export type Version={id:number;revision:number;published_at:string;payload:SitePayload};
async function call<T>(action:string,params:Record<string,unknown>={}):Promise<T>{
 if(!navigator.onLine)throw new Error('Tidak ada koneksi internet. Coba lagi saat tersambung.');
 const {data}=await cloudClient().auth.getSession();if(!data.session)throw new Error('Sesi habis. Silakan masuk kembali.');
 const token=data.session.access_token;
 return trackCriticalWork(async()=>{
  const r=await fetch(appEnv.supabaseUrl+'/functions/v1/pagifarm-website',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:appEnv.supabasePublishableKey,Authorization:'Bearer '+token},body:JSON.stringify({action,...params})}).catch(()=>{throw new Error('Layanan website tidak terjangkau. Coba lagi sebentar.');});
  const body=await r.json().catch(()=>({})) as {result?:T;error?:string};
  if(!r.ok)throw new Error(body.error||'Layanan website sedang bermasalah. Coba lagi sebentar.');
  return body.result as T;
 });
}
export const readDraft=()=>call<CmsDraft>('read');
export const saveDraft=(revision:number,changes:Change[])=>call<CmsDraft>('save',{revision,changes});
export const publishDraft=(revision:number)=>call<CmsDraft>('publish',{revision});
export const readHistory=()=>call<History>('history');
export const readVersion=(id:number)=>call<Version>('version',{id});
/** Versi yang sedang dilihat pengunjung. */
export async function readLive():Promise<SitePayload|null>{
 const r=await fetch(appEnv.supabaseUrl+'/rest/v1/pf_website_publication?id=eq.1&select=payload',{cache:'no-store',headers:{apikey:appEnv.supabasePublishableKey}});
 if(!r.ok)throw new Error('Versi yang sedang tayang belum bisa dibaca. Coba lagi.');
 return ((await r.json()) as {payload:SitePayload}[])[0]?.payload??null;
}
/** Foto dari HP bisa 5–10 MB. Diperkecil di perangkat dulu supaya website tetap ringan dan kuota hemat. */
export async function shrinkPhoto(file:File,max=1600):Promise<Blob>{
 const image=await createImageBitmap(file,{imageOrientation:'from-image'}).catch(()=>{throw new Error('Berkas ini tidak terbaca sebagai foto. Pilih JPG, PNG, atau WebP.');});
 const scale=Math.min(1,max/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);image.close();
 const make=(type:string)=>new Promise<Blob|null>(done=>canvas.toBlob(done,type,0.82));
 let blob=await make('image/webp');
 // Sebagian iPhone tidak bisa membuat WebP dan diam-diam memberi PNG besar. Pakai JPG bila fotonya tidak tembus pandang.
 if(blob?.type!=='image/webp'&&file.type!=='image/png')blob=await make('image/jpeg');
 if(!blob)throw new Error('Foto gagal diproses. Coba foto lain.');
 return blob.size<file.size||!['image/jpeg','image/png','image/webp'].includes(file.type)?blob:file;
}
export async function uploadPhoto(file:File):Promise<{url:string;preview:string}>{
 const blob=await shrinkPhoto(file);
 const to=await call<{path:string;token:string;url:string}>('upload',{type:blob.type,size:blob.size});
 const {error}=await cloudClient().storage.from('pf-website-media').uploadToSignedUrl(to.path,to.token,blob,{contentType:blob.type});
 if(error)throw new Error('Foto gagal diunggah. Periksa koneksi, lalu coba lagi.');
 return {url:to.url,preview:await call<string>('view',{url:to.url})};
}
