// Menguji 0021_phone_push.sql di Postgres sementara dalam memori, data sintetis. Tidak menyentuh database asli.
// PF_PGLITE_MODULE=<lokasi @electric-sql/pglite> node scripts/qa/notifikasi-sql.mjs
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PF_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite(),one=async(q,p)=>(await db.query(q,p)).rows[0],ago=m=>new Date(Date.now()-m*60000).toISOString();
await db.exec(`create role anon;create role authenticated;create role service_role;
create table public.pf_runtime_state(id smallint primary key,version integer,payload jsonb)`);
const person=(id,role,o={})=>({id,role,isActive:true,...o}),n=(id,o)=>({id,title:'Judul '+id,message:'Isi',linkPath:'/tugas',createdAt:ago(1),...o});
const staff=[person('own','OWNER'),person('op1','OPERATOR'),person('op2','OPERATOR'),person('fin','FINANCE'),person('off','OPERATOR',{isActive:false}),person('no','OPERATOR',{permissionOverrides:{revoke:['notifications.view']}})];
const notifications=[n('direct',{targetUserId:'op1',senderId:'own'}),n('role',{targetRole:'OPERATOR',senderId:'op2'}),n('all',{targetRole:'ALL',senderId:'own'}),n('later',{targetUserId:'op1',scheduledAt:ago(-30)}),n('old',{targetUserId:'op1',createdAt:ago(90)}),
 n('due',{targetUserId:'op1',createdAt:ago(600),scheduledAt:ago(2),taskId:'t1'}),n('closed',{targetUserId:'op1',createdAt:ago(600),scheduledAt:ago(2),taskId:'t2'}),n('cancel',{targetUserId:'op1',cancelledAt:ago(1)}),n('private',{privateToUser:true,senderId:'own'}),n('broken',{targetUserId:'op1',createdAt:'kemarin'})];
await db.query('insert into public.pf_runtime_state values(1,1,$1)',[{staff,notifications,tasks:[{id:'t1',status:'BELUM_DIKERJAKAN'},{id:'t2',status:'SELESAI'}]}]);
await db.exec(readFileSync('supabase/handoff/0021_phone_push.sql','utf8').split('-- == JADWAL ==')[0]);
await db.exec('set role service_role');
for(const u of ['own','op1','op2','fin','no'])await db.query("select public.pf_push_save($1,$2,'k','a','HP')",[u,'https://x/'+u]);
await assert.rejects(()=>db.query("select public.pf_push_save('off','https://x/off','k','a','HP')"),/Akses ditolak/);
const claim=async()=>(await one('select public.pf_push_claim() r')).r.map(x=>x.message.tag+'>'+x.endpoint.slice(10)).sort();
assert.deepEqual(await claim(),['all>fin','all>op1','all>op2','direct>op1','due>op1','role>op1']);
assert.deepEqual(await claim(),[],'tidak pernah dikirim dua kali');
// Kunci dibuat sekali saja; perangkat yang dipakai akun lain berpindah pemilik.
await db.query("select public.pf_push_keys('satu','{\"a\":1}')");assert.equal((await one("select public.pf_push_keys('dua','{}') r")).r.publicKey,'satu');
await db.query("select public.pf_push_save('op2','https://x/op1','k','a','HP')");assert.equal((await one("select public.pf_push_mine('op1','https://x/op1') r")).r,null);
await db.query("select public.pf_push_remove('op1',array['https://x/op1'])");assert.ok((await one("select public.pf_push_mine('op2','https://x/op1') r")).r,'orang lain tidak bisa menghapusnya');
await db.query("select public.pf_push_remove(null,array['https://x/op1'])");assert.equal((await one("select public.pf_push_mine('op2','https://x/op1') r")).r,null);
for(let i=0;i<14;i++)await db.query("select public.pf_push_save('fin',$1,'k','a','HP')",['https://x/f'+i]);
await assert.rejects(()=>db.query('select * from pagifarm_push.device'),/permission denied/);
await db.exec('reset role');assert.equal((await one("select count(*)::int n from pagifarm_push.device where user_id='fin'")).n,10);
for(const role of ['anon','authenticated']){await db.exec('set role '+role);for(const q of ['select public.pf_push_claim()',"select public.pf_push_keys(null,null)","select public.pf_push_save('op1','https://x/z','k','a','')",'select * from pagifarm_push.config'])await assert.rejects(()=>db.query(q),/permission denied/);await db.exec('reset role');}
await db.close();console.log('LULUS sasaran, sekali kirim, kunci, perpindahan perangkat, dan hak akses');
