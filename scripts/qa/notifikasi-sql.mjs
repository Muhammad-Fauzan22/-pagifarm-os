// Menguji 0021_phone_push.sql dan 0023_morning_digest.sql di Postgres sementara dalam memori, data sintetis. Tidak menyentuh database asli.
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
// 0023: ringkasan pagi, satu pesan per orang sesuai hak aksesnya.
await db.exec(readFileSync('supabase/handoff/0023_morning_digest.sql','utf8'));
const {build}=await import('esbuild'),{pathToFileURL}=await import('node:url'),{mkdtempSync,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),dir=mkdtempSync(join(tmpdir(),'pf-'));
await build({entryPoints:['src/domain/policies.ts'],bundle:true,platform:'node',format:'esm',outfile:join(dir,'p.mjs'),tsconfig:'tsconfig.app.json',define:{'import.meta.env.VITE_DATA_MODE':'"supabase"','import.meta.env.VITE_SERVER_READY':'"19"'}});
const {hasPermission}=await import(pathToFileURL(join(dir,'p.mjs')));rmSync(dir,{recursive:true});
for(const role of ['OWNER','MANAGER','OPERATOR','FINANCE','MARKETING'])for(const p of ['harvest.view','inventory.view','receivables.view'])for(const o of [{},{financeDelegated:true},{permissionOverrides:{grant:[p]}},{permissionOverrides:{revoke:[p]}}])
 assert.equal((await one('select pagifarm_push.may($1,$2) r',[{role,...o},p])).r,hasPermission(role,p,!!o.financeDelegated,o.permissionOverrides),role+' '+p+' '+JSON.stringify(o));
await db.exec('truncate pagifarm_push.device,pagifarm_push.sent');for(const u of ['own','op1','fin','no'])await db.query("select public.pf_push_save($1,$2,'k','a','HP')",[u,'https://x/'+u]);
const farm={staff,notifications:[],plantingCycles:[{status:'TUMBUH',originalEstimatedHarvestDate:'2026-12-25'},{status:'TUMBUH',originalEstimatedHarvestDate:'2026-12-20'},{status:'TUMBUH',originalEstimatedHarvestDate:'2026-12-26'},{status:'SELESAI',originalEstimatedHarvestDate:'2026-12-01'},{status:'TUMBUH',isArchived:true,originalEstimatedHarvestDate:'2026-12-01'},{status:'TUMBUH',originalEstimatedHarvestDate:null}],
 inventoryItems:[{name:'AB Mix A',isActive:true,currentStock:1,minStock:2},{name:'Baru',isActive:true,currentStock:0,minStock:2,stockInitializationPending:true},{name:'Cukup',isActive:true,currentStock:5,minStock:2},{name:'Mati',isActive:false,currentStock:0,minStock:2}],
 invoices:[{dueDate:'2026-12-24',originalAmountIdr:100,paidAmountIdr:40,creditAmountIdr:0},{dueDate:'2026-12-25',originalAmountIdr:100,paidAmountIdr:0,creditAmountIdr:0},{dueDate:'2026-12-01',originalAmountIdr:100,paidAmountIdr:100,creditAmountIdr:0},{dueDate:'2026-12-01',originalAmountIdr:100,paidAmountIdr:0,creditAmountIdr:0,billingCancelled:true},{dueDate:'2027-01-09',dpDueDate:'2026-12-20',dpRequiredIdr:50,originalAmountIdr:100,paidAmountIdr:10,creditAmountIdr:0}]};
const setFarm=x=>db.query('update public.pf_runtime_state set payload=$1 where id=1',[x]),digest=async t=>Object.fromEntries((await db.query('select * from pagifarm_push.digest($1)',[t])).rows.map(r=>[r.n.targetUserId,r.n.message+' '+r.n.linkPath]));
await setFarm(farm);const pagi='2026-12-25T07:00:30+07:00';
assert.deepEqual(await digest(pagi),{own:'2 tanaman waktunya dipanen. Stok AB Mix A menipis. 2 invoice lewat tempo. /',op1:'2 tanaman waktunya dipanen. Stok AB Mix A menipis. /',fin:'Stok AB Mix A menipis. 2 invoice lewat tempo. /',no:'2 tanaman waktunya dipanen. Stok AB Mix A menipis. /'});
assert.deepEqual(await digest('2026-12-25T06:59:59+07:00'),{});assert.deepEqual(await digest('2026-12-25T09:00:00+07:00'),{});
await setFarm({staff,plantingCycles:'rusak',inventoryItems:[{name:'X',isActive:true,currentStock:'kosong',minStock:null}],invoices:null});assert.deepEqual(await digest(pagi),{own:'Stok X menipis. /persediaan',op1:'Stok X menipis. /persediaan',fin:'Stok X menipis. /persediaan',no:'Stok X menipis. /persediaan'});
await setFarm({staff});assert.deepEqual(await digest(pagi),{},'tidak ada urusan, tidak ada pesan');
// Lewat pengirim yang sebenarnya: jam digest dibekukan supaya uji tidak bergantung pada jam sekarang.
await setFarm({...farm,notifications:[n('biasa',{targetUserId:'op1',senderId:'own'})]});
await db.exec("create or replace function pagifarm_push.due() returns table(key text,n jsonb) language sql stable set search_path='' as $$ select key,n from pagifarm_push.due_messages() union all select key,n from pagifarm_push.digest('2026-12-25T07:00:30+07:00') $$");
await db.exec('set role service_role');assert.deepEqual(await claim(),['biasa>op1','ringkasan-2026-12-25>fin','ringkasan-2026-12-25>op1','ringkasan-2026-12-25>own'],'yang mematikan pemberitahuan tidak dikirimi');assert.deepEqual(await claim(),[]);await db.exec('reset role');
for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(()=>db.query('select * from pagifarm_push.digest()'),/permission denied/);await db.exec('reset role');}
await db.close();console.log('LULUS ringkasan pagi, sasaran, sekali kirim, kunci, perpindahan perangkat, dan hak akses');
