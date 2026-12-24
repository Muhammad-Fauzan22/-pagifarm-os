// Menguji 0019_daily_backup.sql di Postgres sementara dalam memori, data sintetis. Tidak menyentuh database asli.
// PF_PGLITE_MODULE=<lokasi @electric-sql/pglite> node scripts/qa/cadangan-sql.mjs
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PF_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite(),one=async(q,p)=>(await db.query(q,p)).rows[0],owner='00000000-0000-4000-8000-000000000001',operator='00000000-0000-4000-8000-000000000002';
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;
create table public.pf_runtime_state(id smallint primary key check(id=1),version integer not null default 0 check(version>=0),payload jsonb not null check(jsonb_typeof(payload)='object'),bootstrap_hash text,updated_at timestamptz not null default now());`);
const staff=[{id:owner,role:'OWNER',isActive:true},{id:operator,role:'OPERATOR',isActive:true}];
const original={staff,areas:[{id:'a',code:'A1'}],cashTransactions:[{id:'t1',amountIdr:30000},{id:'t2',amountIdr:75000}]};
await db.query('insert into public.pf_runtime_state(id,version,payload) values(1,5,$1)',[original]);
await db.exec(readFileSync('supabase/handoff/0019_daily_backup.sql','utf8').split('-- == JADWAL ==')[0]);
const id=(await one('select pagifarm_backup.take() id')).id,row=await one('select * from pagifarm_backup.snapshot where id=$1',[id]);
assert.deepEqual(row.payload,original);assert.ok(row.verified_at);assert.equal(row.counts.cashTransactions,2);
await db.query('select pagifarm_backup.take()');assert.equal((await one('select count(*)::int n from pagifarm_backup.snapshot')).n,1,'dua kali sehari tetap satu salinan');
// Data rusak, lalu dipulihkan utuh.
await db.query("update public.pf_runtime_state set version=6,payload=payload-'cashTransactions'");
await assert.rejects(()=>db.query('select pagifarm_backup.restore($1,5)',[id]),/sudah berubah/);
assert.equal((await one('select pagifarm_backup.restore($1,6) v',[id])).v,7);
assert.deepEqual((await one('select payload from public.pf_runtime_state')).payload,original);
assert.equal((await one("select count(*)::int n from pagifarm_backup.snapshot where kind='sebelum_pulih' and not payload ? 'cashTransactions'")).n,1,'keadaan sebelum pemulihan ikut disimpan');
// Salinan yang rusak ditolak.
await db.exec("insert into pagifarm_backup.snapshot(day,source_version,payload,checksum,counts) values('2020-01-01',1,'{\"staff\":[]}','salah','{\"staff\":0}')");
const bad=(await one("select id from pagifarm_backup.snapshot where day='2020-01-01'")).id;
assert.equal((await one('select pagifarm_backup.rehearse($1) ok',[bad])).ok,false);await assert.rejects(()=>db.query('select pagifarm_backup.restore($1,7)',[bad]),/tidak lolos/);
// Masa simpan: 14 hari terakhir, lalu satu per bulan.
await db.exec("insert into pagifarm_backup.snapshot(day,source_version,payload,checksum,counts) select ((now() at time zone 'Asia/Jakarta')::date-n),1,'{}','x','{}' from generate_series(1,300) n on conflict do nothing");
await db.query('select pagifarm_backup.take()');
const kept=await one("select count(*) filter(where day>(now() at time zone 'Asia/Jakarta')::date-14)::int recent,count(*) filter(where day<=(now() at time zone 'Asia/Jakarta')::date-14)::int monthly from pagifarm_backup.snapshot where kind='harian'");
assert.equal(kept.recent,14);assert.ok(kept.monthly>=4&&kept.monthly<=7,'bulanan '+kept.monthly);
// Hak akses.
const as=async(role,uid,q)=>{await db.exec(`set qa.uid='${uid}';set role ${role}`);try{return await one(q);}finally{await db.exec('reset role');}};
const status=(await as('authenticated',owner,'select public.pf_backup_status() s')).s;
assert.equal(status.latest.records,5);assert.ok(status.latest.verifiedAt);assert.ok(!JSON.stringify(status).includes('amountIdr'));
await assert.rejects(()=>as('authenticated',operator,'select public.pf_backup_status()'),/Akses ditolak/);
await assert.rejects(()=>as('anon','','select public.pf_backup_status()'),/permission denied/);
for(const role of ['anon','authenticated','service_role'])for(const q of ['select * from pagifarm_backup.snapshot','select pagifarm_backup.take()','select pagifarm_backup.restore(1,1)'])await assert.rejects(()=>as(role,owner,q),/permission denied/);
await db.close();console.log('LULUS cadangan, pemulihan, masa simpan, dan hak akses');
