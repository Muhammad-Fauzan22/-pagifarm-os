import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const os=process.argv[2];
const db=new PGlite();
const read=p=>readFileSync(os+'/'+p,'utf8');
await db.exec("create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon,authenticated,service_role;");
for(const file of ['supabase/migrations/0005_runtime_pilot.sql','supabase/handoff/0008_website_cms_candidate.sql','supabase/handoff/0010_website_publication_audit_candidate.sql','supabase/handoff/catalog_mapping_publish_review.sql']){
 await db.exec(read(file));console.log('PASS migration syntax/execution:',file);
}
const payload={staff:[{id:'qa-owner',role:'OWNER',isActive:true,mustChangePassword:false},{id:'qa-manager',role:'MANAGER',isActive:true,mustChangePassword:false}],inventoryItems:[{id:'qa-harvest',name:'QA STAGING ONLY local fixture',sku:'QA',category:'HASIL_PANEN',unit:'kg',isActive:true},{id:'qa-seed',name:'QA SEED',sku:'QA-SEED',category:'BENIH',unit:'pack',isActive:true}]};
await db.query("update public.pf_runtime_state set version=30,payload=$1::jsonb where id=1",[JSON.stringify(payload)]);
await db.exec("update public.pf_cms_revision set revision=17 where id=1; select public.pf_cms_publish('qa-owner',17);");
const results=await db.exec(read('supabase/tests/staging_catalog_publish_rollback.sql'));
console.log(JSON.stringify(results.at(-1).rows));
await db.exec("set role anon");
const result=await db.query("select revision,jsonb_array_length(payload->'catalog_products') as products from public.pf_website_publication");
console.log('PASS anon publication:',result.rows);
try{await db.query("select public.pf_cms_read('qa-owner')");throw Error('Unexpected anon execute');}catch(e){if(e.code!=='42501')throw e;console.log('PASS anon denied CMS RPC');}
await db.exec('reset role');
await db.close();
