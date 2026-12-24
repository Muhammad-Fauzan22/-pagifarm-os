// Edge Function pagifarm-push: mendaftarkan perangkat dan mengirim pemberitahuan ke HP. Tidak pernah mengubah data operasional.
import {createClient} from 'npm:@supabase/supabase-js@2.98.0';
import {createKeys,push,pushHost} from './webPush.mjs';
const HEADERS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:HEADERS}),SUBJECT='https://pagifarm-os.netlify.app';
class Stop extends Error{constructor(message,status=400){super(message);this.status=status;}}
const word=(v,max)=>{if(typeof v!=='string'||!v||v.length>max)throw new Stop('Permintaan tidak valid.');return v;};
const failed=e=>{console.error('Push gagal',e?.name,e?.message);return 'fail';};
async function handle(req){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:HEADERS});
 if(req.method!=='POST')return reply({error:'Metode tidak diizinkan.'},405);
 const admin=createClient(Deno.env.get('SUPABASE_URL'),Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
 const rpc=async(name,params)=>{const r=await admin.rpc(name,params);if(r.error)throw new Stop(r.error.code==='42501'?'Akses ditolak.':'Layanan notifikasi belum siap.',r.error.code==='42501'?403:503);return r.data;};
 const keys=async()=>{const saved=await rpc('pf_push_keys',{p_public:null,p_private:null});if(saved.publicKey)return saved;const made=await createKeys();return rpc('pf_push_keys',{p_public:made.publicKey,p_private:made.privateKey});};
 try{
  const raw=await req.text();if(raw.length>5000)throw new Stop('Permintaan tidak valid.',413);
  let body;try{body=JSON.parse(raw);}catch{throw new Stop('Permintaan tidak valid.');}
  // Dipanggil jadwal database. Aman tanpa kunci: hanya mengirim yang memang sudah waktunya, sekali saja, tanpa mengembalikan isinya.
  if(body?.action==='send'){
   const list=await rpc('pf_push_claim',{});if(!list.length)return reply({ok:true});
   const k=await keys(),gone=[];
   for(let i=0;i<list.length;i+=20)await Promise.all(list.slice(i,i+20).map(async d=>{if(await push(d,d.message,k,SUBJECT).catch(failed)==='gone')gone.push(d.endpoint);}));
   if(gone.length)await rpc('pf_push_remove',{p_user:null,p_endpoints:gone});
   return reply({ok:true});
  }
  const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)throw new Stop('Silakan masuk kembali.',401);
  const auth=await admin.auth.getUser(token);if(auth.error||!auth.data.user)throw new Stop('Silakan masuk kembali.',401);
  const p_user=auth.data.user.id;
  if(body?.action==='key')return reply({result:(await keys()).publicKey});
  const endpoint=word(body?.endpoint,1000);
  if(body.action==='remove'){await rpc('pf_push_remove',{p_user,p_endpoints:[endpoint]});return reply({result:true});}
  if(body.action==='save'){
   if(!pushHost(endpoint))throw new Stop('Peramban ini belum didukung. Pakai Chrome, Edge, Firefox, atau Safari.');
   if(!/^[\w-]{86,88}$/.test(body.p256dh??'')||!/^[\w-]{20,24}$/.test(body.auth??''))throw new Stop('Permintaan tidak valid.');
   await rpc('pf_push_save',{p_user,p_endpoint:endpoint,p_p256dh:body.p256dh,p_auth:body.auth,p_label:String(body.label??'').slice(0,60)});return reply({result:true});
  }
  if(body.action==='test'){
   const d=await rpc('pf_push_mine',{p_user,p_endpoint:endpoint});if(!d)throw new Stop('Perangkat ini belum terdaftar. Matikan lalu aktifkan lagi.',404);
   if(await push(d,{title:'Notifikasi PagiFarm aktif',body:'Pengingat tugas dan arahan akan muncul seperti ini.',link:'/notifikasi',tag:'contoh'},await keys(),SUBJECT).catch(failed)!=='ok')throw new Stop('Contoh belum terkirim. Matikan lalu aktifkan lagi.',502);
   return reply({result:true});
  }
  throw new Stop('Perintah tidak dikenal.');
 }catch(e){return reply({error:e instanceof Stop?e.message:'Layanan notifikasi sedang bermasalah.'},e instanceof Stop?e.status:500);}
}
Deno.serve(handle);
