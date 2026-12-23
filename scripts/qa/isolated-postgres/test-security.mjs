import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
const db=new PGlite({extensions:{pgcrypto}}), os=process.argv[2];
const read=p=>readFileSync(os+'/'+p,'utf8');
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
grant usage on schema auth to authenticated,anon,service_role; grant usage on schema public to anon,authenticated,service_role;`);
for(const file of ['0000_initial_schema.sql','0001_pagifarm_extensions.sql','0002_rls_and_functions.sql','0003_rls_hardening.sql','0004_rls_core_tables.sql']){
 await db.exec(read('supabase/migrations/'+file));console.log('PASS historical local setup:',file);
}
await db.exec("grant all on all tables in schema public to service_role;grant usage on schema public to service_role;");
const before=(await db.query("select count(*)::int n from pg_depend d join pg_proc f on f.oid=d.refobjid where d.classid='pg_policy'::regclass and f.proname in ('get_active_staff_role','is_finance_delegated_manager')")).rows[0].n;
await db.exec(read('supabase/handoff/rls_helper_security_review.sql'));
const after=(await db.query("select count(*)::int n from pg_depend d join pg_proc f on f.oid=d.refobjid where d.classid='pg_policy'::regclass and f.proname in ('get_active_staff_role','is_finance_delegated_manager')")).rows[0].n;
if(!before||before!==after)throw Error('policy dependency mismatch');
console.log('PASS policy dependencies preserved',before,after);
const results=await db.exec(read('supabase/tests/staging_security_rollback.sql'));
console.log(JSON.stringify(results.at(-1).rows));
await db.close();
