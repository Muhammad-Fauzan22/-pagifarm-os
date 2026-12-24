// Edge Function pagifarm-website: semua kebutuhan Website Manager dan gambar website.
// Terpisah dari pagifarm-api supaya kecil, cepat, dan bisa diperbarui tanpa menyentuh data operasional.
// Hak akses diperiksa database lewat pf_cms_check_actor (akun aktif, izin cms.manage, dan Pemilik untuk menerbitkan).
import {createClient} from 'npm:@supabase/supabase-js@2.98.0';
import {z} from 'zod';
import {parseCmsMutation} from '../src/domain/websiteCms.ts';
import {cmsRpcError} from '../src/domain/catalogMapping.ts';
import {mediaBase,previews,serveImage} from './websiteMedia.mjs';
const HEADERS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:HEADERS});
z.config(z.locales.id());
class Stop extends Error{constructor(message,status=400){super(message);this.status=status;}}
const TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const whole=(v,max=2147483646)=>{if(!Number.isInteger(v)||v<0||v>max)throw new Stop('Permintaan tidak valid.');return v;};
function check(group,id,data){
 try{return parseCmsMutation(group,id,data);}
 catch(e){const issue=e?.issues?.[0];throw new Stop((issue?.message??(e instanceof Error?e.message:'Isi belum valid.')).slice(0,300));}
}
async function handle(req){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:HEADERS});
 const base=Deno.env.get('SUPABASE_URL'),admin=createClient(base,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
 if(req.method==='GET')return serveImage(admin,base,new URL(req.url).searchParams.get('media')).catch(()=>new Response(null,{status:503}));
 if(req.method!=='POST')return reply({error:'Metode tidak diizinkan.'},405);
 const rpc=async(name,params)=>{const r=await admin.rpc(name,params);if(r.error){const e=cmsRpcError(r.error);throw new Stop(e.message,e.status);}return r.data;};
 try{
  const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)throw new Stop('Silakan masuk kembali.',401);
  const text=await req.text();if(text.length>1500000)throw new Stop('Isi terlalu besar.',413);
  let body;try{body=JSON.parse(text);}catch{throw new Stop('Permintaan tidak valid.');}
  const auth=await admin.auth.getUser(token);if(auth.error||!auth.data.user)throw new Stop('Silakan masuk kembali.',401);
  const p_actor=auth.data.user.id;
  const draft=async data=>{await previews(admin,base,data).catch(()=>undefined);return reply({result:data});};
  switch(body?.action){
   case 'read':return draft(await rpc('pf_cms_read',{p_actor}));
   case 'save':{
    if(!Array.isArray(body.changes)||!body.changes.length||body.changes.length>60)throw new Stop('Simpan paling banyak 60 perubahan sekaligus.');
    const p_changes=body.changes.map(c=>check(c?.group,c?.id,c?.data??null));
    if(p_changes.some(c=>c.data===null&&c.group.startsWith('catalog_')))throw new Stop('Produk dan program diarsipkan, bukan dihapus.');
    return draft(await rpc('pf_cms_save',{p_actor,p_expected:whole(body.revision),p_changes}));
   }
   case 'publish':{
    const now=await rpc('pf_cms_read',{p_actor});
    // Satu isian rusak membuat website menolak seluruh versi terbit, jadi semuanya diperiksa dulu.
    for(const [group,rows] of Object.entries(now.groups))for(const r of rows)try{check(group,r.id,r.data);}catch(e){throw new Stop('Belum bisa diterbitkan. Periksa '+(r.data.name??r.data.title??r.id)+': '+e.message);}
    return draft(await rpc('pf_cms_publish',{p_actor,p_expected:whole(body.revision)}));
   }
   case 'history':return reply({result:await rpc('pf_cms_history',{p_actor,p_limit:60})});
   case 'version':return reply({result:await rpc('pf_cms_version',{p_actor,p_id:whole(body.id,Number.MAX_SAFE_INTEGER)})});
   case 'upload':{
    await rpc('pf_cms_check_actor',{p_actor,p_publish:false});
    const ext=TYPES[body.type];if(!ext)throw new Stop('Pilih foto JPG, PNG, atau WebP.');
    if(whole(body.size)<1||body.size>5242880)throw new Stop('Ukuran foto paling besar 5 MB.');
    const name=crypto.randomUUID()+'.'+ext,r=await admin.storage.from('pf-website-media').createSignedUploadUrl('public-images/'+name,{upsert:false});
    if(r.error)throw new Stop('Penyimpanan foto belum tersedia.',503);
    return reply({result:{path:'public-images/'+name,token:r.data.token,url:mediaBase(base)+name}});
   }
   // Alamat sementara untuk foto yang baru diunggah dan belum disimpan di draf mana pun.
   case 'view':{
    await rpc('pf_cms_check_actor',{p_actor,p_publish:false});
    if(typeof body.url!=='string'||!body.url.startsWith(mediaBase(base)))throw new Stop('Foto tidak dikenal.');
    const data={groups:[body.url]};await previews(admin,base,data);if(!data.previews?.[body.url])throw new Stop('Foto belum tersedia.',404);
    return reply({result:data.previews[body.url]});
   }
   default:throw new Stop('Perintah tidak dikenal.');
  }
 }catch(e){return e instanceof Stop?reply({error:e.message},e.status):reply({error:'Layanan website sedang bermasalah. Coba lagi sebentar.'},500);}
}
Deno.serve(handle);
