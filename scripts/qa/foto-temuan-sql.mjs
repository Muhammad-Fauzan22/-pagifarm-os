// Menguji 0022_incident_photos.sql di Postgres sementara dalam memori, data sintetis. Tidak menyentuh database asli.
// PF_PGLITE_MODULE=<lokasi @electric-sql/pglite> node scripts/qa/foto-temuan-sql.mjs
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PF_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite(),ids=Object.fromEntries(['own','man','op1','op2','mkt','off','no','plus'].map(k=>[k,randomUUID()]));
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;grant usage on schema auth,storage to authenticated,anon;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;
create table public.pf_runtime_state(id smallint primary key,payload jsonb);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,owner_id text default (auth.uid())::text,unique(bucket_id,name));alter table storage.objects enable row level security;grant select,insert,delete on storage.objects to authenticated,anon;`);
const who=(k,role,o={})=>({id:ids[k],role,isActive:true,...o});
await db.query('insert into public.pf_runtime_state values(1,$1)',[{staff:[who('own','OWNER'),who('man','MANAGER'),who('op1','OPERATOR'),who('op2','OPERATOR'),who('mkt','MARKETING'),who('off','OPERATOR',{isActive:false}),who('no','OPERATOR',{permissionOverrides:{grant:[],revoke:['incidents.view']}}),who('plus','MARKETING',{permissionOverrides:{grant:['incidents.view'],revoke:[]}})],
 incidents:[{id:'t1',reporterId:ids.op1,responsibleId:ids.man}]}]);
await db.exec(readFileSync('supabase/handoff/0022_incident_photos.sql','utf8'));
await db.exec("insert into storage.objects(bucket_id,name,owner_id) values('pf-website-media','public-images/x.webp','x')");
const as=async(k,q,p)=>{await db.exec(`set qa.uid='${ids[k]??''}';set role ${k==='anon'?'anon':'authenticated'}`);try{return await db.query(q,p);}finally{await db.exec('reset role');}};
const add=(k,name=`t1/${randomUUID()}.webp`,bucket='pf-incident-photos')=>as(k,'insert into storage.objects(bucket_id,name) values($1,$2)',[bucket,name]),see=async k=>(await as(k,'select * from storage.objects')).rows.length,drop=async k=>(await as(k,"delete from storage.objects")).affectedRows;
const denied=/row-level security|permission denied/;
await add('op1');await add('man');await add('own');
for(const k of ['op2','mkt','off','no','plus','anon'])await assert.rejects(()=>add(k),denied,k);
for(const bad of ['t2/'+randomUUID()+'.webp','t1/a.webp','t1/../'+randomUUID()+'.webp','t1/'+randomUUID()+'.svg','%/'+randomUUID()+'.webp'])await assert.rejects(()=>add('own',bad),denied,bad);
await assert.rejects(()=>add('own','public-images/'+randomUUID()+'.webp','pf-website-media'),denied);
for(const [k,n] of [['own',3],['op1',3],['op2',3],['plus',3],['mkt',0],['off',0],['no',0],['anon',0]])assert.equal(await see(k),n,k);
for(let i=0;i<3;i++)await add('op1');await assert.rejects(()=>add('own'),denied,'paling banyak enam');
assert.equal(await drop('op2'),0);assert.equal(await drop('op1'),4,'hanya miliknya');assert.equal(await drop('man'),2);
assert.equal((await db.query('select * from storage.objects')).rows.length,1,'foto website tidak tersentuh');
await db.close();console.log('LULUS hak lihat, tambah, hapus, batas enam foto, dan foto website terpisah');
