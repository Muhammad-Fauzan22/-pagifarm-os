// Menguji 0020_website_pages.sql di Postgres sementara dalam memori. Tidak menyentuh database asli.
// npm ci --prefix scripts/qa/isolated-postgres, lalu node scripts/qa/website-sql.mjs
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PF_PGLITE_MODULE||'./isolated-postgres/node_modules/@electric-sql/pglite/dist/index.js');
const db=new PGlite(),read=f=>readFileSync('supabase/handoff/'+f,'utf8');
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to anon,authenticated,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table public.pf_runtime_state(id integer primary key,payload jsonb,version integer not null default 0);grant select,update on public.pf_runtime_state to service_role;");
await db.query('insert into public.pf_runtime_state values(1,$1)',[{inventoryItems:[],staff:[{id:'owner',role:'OWNER',isActive:true},{id:'editor',role:'MANAGER',isActive:true,permissionOverrides:{grant:['cms.manage']}},{id:'lain',role:'MANAGER',isActive:true}]}]);
await db.exec(read('0014_private_cms.sql'));
await db.exec(read('0020_website_pages.sql'));await db.exec(read('0020_website_pages.sql'));
await db.exec('set role service_role');
const call=async(sql,a)=>(await db.query('select '+sql+' r',a)).rows[0].r;let rev=0;
const save=async(g,id,d,who='editor')=>{const r=await call('public.pf_cms_mutate($1,$2,$3,$4,$5)',[who,rev,g,id,d]);rev=r.revision;return r;};
const publish=who=>call('public.pf_cms_publish($1,$2)',[who,rev]);
const live=async()=>(await db.query('select payload from public.pf_website_publication')).rows[0].payload;
const p={name:'A',category:'sayuran-segar',status:'ready',rights_confirmed:true,inventory_item_id:'sudah-hilang',review_note:'RAHASIA',price_idr:10000,reference_price_idr:12000,price_confirmed:true,price_valid_until:'2099-01-01'};
await save('catalog_products','a',p);
await save('catalog_products','b',{...p,inventory_item_id:'',price_valid_until:'2020-01-01'});
await save('catalog_products','c',{...p,price_valid_until:null,until_changed:true});
await save('catalog_products','d',{...p,status:'draft'});
await assert.rejects(publish('editor'),/ditolak/);await assert.rejects(save('pages','home',{},'lain'),/ditolak/);
await publish('owner');let v=await live();
assert.deepEqual(v.catalog_products.map(x=>[x.id,x.price_idr,x.reference_price_idr]),[['a',10000,12000],['b',null,null],['c',10000,null]]);
assert.ok(!/RAHASIA|sudah-hilang|rights/.test(JSON.stringify(v)));assert.ok(!('pages' in v)&&!('articles' in v),'isi bawaan tetap dipakai');
await save('pages','home',{title:'T',sections:[{id:'a'},{id:'b',hidden:true},{id:'c',hidden:false}]});
await assert.rejects(save('pages','xyz',{sections:[]}));await assert.rejects(save('pages','shop',{x:'x'.repeat(61000)}));
await save('articles','satu',{title:'1',sort_order:2,status:'ready'});await save('articles','dua',{title:'2',sort_order:1,status:'ready'});await save('articles','tiga',{title:'DRAF',sort_order:0,status:'draft'});
await publish('owner');v=await live();
assert.deepEqual(v.pages.home.sections,[{id:'a'},{id:'c'}]);assert.deepEqual(v.articles,[{id:'dua',title:'2',sort_order:1},{id:'satu',title:'1',sort_order:2}]);
await assert.rejects(call('public.pf_cms_mutate($1,$2,$3,$4,$5)',['owner',0,'pages','home',{}]),/Revisi/);
const before=rev;await assert.rejects(call('public.pf_cms_save($1,$2,$3)',['editor',rev,JSON.stringify([{group:'articles',id:'empat',data:{status:'draft',sort_order:1}},{group:'salah',id:'x',data:{}}])]),/Grup/);
assert.equal((await db.query('select revision from public.pf_cms_revision')).rows[0].revision,before,'gagal satu berarti batal semua');
const many=await call('public.pf_cms_save($1,$2,$3)',['editor',rev,JSON.stringify([{group:'articles',id:'empat',data:{status:'draft',sort_order:1}},{group:'articles',id:'tiga',data:null}])]);rev=many.revision;
assert.deepEqual(many.groups.articles.map(x=>x.id),['dua','empat','satu']);assert.equal(rev,before+2);
const h=await call('public.pf_cms_history($1)',['owner']);assert.equal((await call('public.pf_cms_version($1,$2)',['owner',h.publications.at(-1).id])).payload.catalog_products.length,3);
await assert.rejects(call('public.pf_cms_version($1,$2)',['editor',h.publications[0].id]),/ditolak/);
for(const role of ['anon','authenticated']){await db.exec('reset role;set role '+role);for(const q of ['select * from public.pf_cms_pages','select * from public.pf_cms_articles',"select public.pf_cms_save('owner',1,'[]')","select public.pf_cms_version('owner',1)","select public.pf_cms_offer('a','{}')"])await assert.rejects(db.query(q),/permission denied/);}
console.log('LULUS halaman, artikel, harga, produk tanpa persediaan, versi lama, dan hak akses');await db.close();
