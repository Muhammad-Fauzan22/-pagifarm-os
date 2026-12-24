// Uji Website Manager dari ujung ke ujung di browser sungguhan: aplikasi ini, layanan server/website.mjs yang asli,
// Postgres sementara dalam memori dengan 0014 dan 0020, dan website sungguhan di dalam bingkai. Tidak menyentuh internet.
// node scripts/qa/website-manager.mjs [--foto=folder]   (butuh npm ci --prefix scripts/qa/isolated-postgres dan website yang sudah di-build)
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {extname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const SITE=resolve(process.env.PF_WEBSITE_DIR||'../pagifarm-living-experience'),API=54399,APP=4199,WEB=4173,shots=process.argv.find(a=>a.startsWith('--foto='))?.slice(7);
if(shots)mkdirSync(shots,{recursive:true});
const {PGlite}=await import('./isolated-postgres/node_modules/@electric-sql/pglite/dist/index.js');
const now=new Date().toISOString(),staff=[['11111111-1111-4111-8111-111111111111','OWNER','Pemilik Uji'],['22222222-2222-4222-8222-222222222222','MANAGER','Rekan Uji']].map(([id,role,fullName])=>({id,role,fullName,email:role.toLowerCase()+'@example.invalid',isActive:true,permissionOverrides:{grant:['cms.manage']},createdAt:now,updatedAt:now}));
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to anon,authenticated,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table public.pf_runtime_state(id integer primary key,payload jsonb,version integer not null default 0);grant select,update on public.pf_runtime_state to service_role;");
await db.query('insert into public.pf_runtime_state values(1,$1)',[{inventoryItems:[],staff}]);
for(const f of ['0014_private_cms.sql','0020_website_pages.sql'])await db.exec(readFileSync('supabase/handoff/'+f,'utf8'));
// Isi awal diambil dari salinan versi terbit yang memang sudah umum.
const live=JSON.parse(readFileSync(join(SITE,'src/content/snapshot.json'),'utf8')).payload;let seed=0;
const put=async(g,id,d)=>{seed=(await db.query('select public.pf_cms_mutate($1,$2,$3,$4,$5) r',[staff[0].id,seed,g,id,d])).rows[0].r.revision;};
const omit=(o,...k)=>Object.fromEntries(Object.entries(o).filter(([x])=>!k.includes(x)));
for(const g of ['catalog_products','catalog_programs'])for(const r of live[g])await put(g,r.id,{review_note:'',...(g==='catalog_products'?{inventory_item_id:''}:{}),...omit(r,'id'),status:'ready',rights_confirmed:true,price_confirmed:r.price_idr!==null});
if(Object.keys(live.settings).length)await put('site_settings','global',live.settings);
for(const p of live.posts)await put('content_posts',p.id,{...omit(p,'id','media_type','tags'),status:'ready',rights_confirmed:true});
for(const p of live.placements)await put('content_placements',p.id,omit(p,'id'));
await db.query('select public.pf_cms_publish($1,$2)',[staff[0].id,seed]);
// Layanan asli dengan Supabase tiruan.
const files=new Map(),lokal='http://localhost:'+API,origin='https://uji.supabase.co',ok=data=>({data,error:null}),bad=message=>({data:null,error:{message}});
const store={createSignedUploadUrl:async p=>ok({token:p}),createSignedUrls:async ps=>ok(ps.filter(p=>files.has(p)).map(p=>({path:p,signedUrl:origin+'/berkas/'+p}))),download:async p=>files.has(p)?ok(new Blob([files.get(p)])):bad('tidak ada')};
globalThis.__admin={auth:{getUser:async t=>{const u=staff.find(s=>t.endsWith(s.id));return u?ok({user:{id:u.id}}):bad('x');}},storage:{from:()=>store},
 rpc:async(name,p)=>{const keys=Object.keys(p);try{return ok((await db.query(`select public.${name}(${keys.map((k,i)=>k+' => $'+(i+1)).join(',')}) r`,keys.map(k=>k==='p_changes'?JSON.stringify(p[k]):p[k]))).rows[0].r);}catch(e){return {data:null,error:{message:e.message,code:e.code}};}},
 from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>ok((await db.query('select payload from public.pf_website_publication where id=1')).rows[0])})})})};
let handler;globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?origin:'kunci-palsu'},serve:f=>{handler=f;}};
mkdirSync('node_modules/.cache',{recursive:true});const bundled=resolve('node_modules/.cache/website-uji.mjs');
await build({entryPoints:['server/website.mjs'],bundle:true,platform:'node',format:'esm',tsconfig:'tsconfig.app.json',outfile:bundled,logLevel:'error',plugins:[{name:'tiruan',setup(b){b.onResolve({filter:/^npm:@supabase/},()=>({path:'sb',namespace:'t'}));b.onLoad({filter:/.*/,namespace:'t'},()=>({contents:'export const createClient=()=>globalThis.__admin'}));}}]});
await import(pathToFileURL(bundled).href);
const jwt=u=>[{alg:'HS256',typ:'JWT'},{sub:u.id,exp:Math.floor(Date.now()/1000)+86400,role:'authenticated'}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.'+u.id;
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},calls=[];
const body=q=>new Promise(d=>{const c=[];q.on('data',x=>c.push(x)).on('end',()=>d(Buffer.concat(c)));});
createServer(async(q,r)=>{
 const u=new URL(q.url,origin),b=await body(q),send=(code,v,type='application/json')=>{r.writeHead(code,{...cors,'content-type':type});r.end(type==='application/json'?JSON.stringify(v):v);};
 if(q.method==='OPTIONS')return send(200,{});
 const who=staff.find(s=>(q.headers.authorization??'').endsWith(s.id)),user=s=>({id:s.id,aud:'authenticated',role:'authenticated',email:s.email,app_metadata:{},user_metadata:{},created_at:now});
 if(u.pathname==='/auth/v1/token'){const s=staff.find(x=>x.email===JSON.parse(b).email);return s?send(200,{access_token:jwt(s),token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,refresh_token:'r',user:user(s)}):send(400,{error:'x'});}
 if(u.pathname==='/auth/v1/user')return who?send(200,user(who)):send(401,{});
 if(u.pathname==='/functions/v1/pagifarm-api')return who?send(200,{user:who,version:1,snapshotAt:now,data:{staff},result:null}):send(401,{error:'x'});
 if(u.pathname==='/functions/v1/pagifarm-website'){if(b.length)calls.push(JSON.parse(b).action);const a=await handler(new Request(u,{method:q.method,headers:q.headers,body:b.length?b:undefined}));r.writeHead(a.status,{...Object.fromEntries(a.headers),...cors});return r.end(Buffer.from(await a.arrayBuffer()));}
 if(u.pathname==='/rest/v1/pf_website_publication')return send(200,(await db.query('select revision,published_at,payload from public.pf_website_publication')).rows);
 if(u.pathname.startsWith('/storage/v1/object/upload/sign/pf-website-media/')){const p=u.pathname.split('pf-website-media/')[1];let bytes=b;if(/multipart/.test(q.headers['content-type']??'')){const f=await new Request(u,{method:'POST',headers:{'content-type':q.headers['content-type']},body:b}).formData();bytes=Buffer.from(await [...f.values()].find(x=>typeof x!=='string').arrayBuffer());}files.set(p,bytes);return send(200,{Key:p});}
 if(u.pathname.startsWith('/berkas/')){const f=files.get(u.pathname.slice(8));return f?send(200,f,'image/webp'):send(404,{});}
 send(404,{});
}).listen(API);
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.json':'application/json'};
if(!process.env.PF_TANPA_BUILD)execSync('npx vite build --outDir node_modules/.cache/website-uji --emptyOutDir --logLevel error',{stdio:'inherit',env:{...process.env,VITE_DATA_MODE:'supabase',VITE_SUPABASE_URL:origin,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_uji_lokal',VITE_WEBSITE_URL:'http://localhost:'+WEB}});
const root=resolve('node_modules/.cache/website-uji');
const csp=/Content-Security-Policy = "([^"]+)"/.exec(readFileSync('netlify.toml','utf8'))[1].replace(/https:\/\/pagifarm-living-experience\.netlify\.app/g,'http://localhost:'+WEB);
createServer((q,r)=>{const p=new URL(q.url,'http://x').pathname;let f=join(root,p);if(p.includes('..')||!existsSync(f)||!statSync(f).isFile())f=join(root,'index.html');r.writeHead(200,{'content-type':T[extname(f)]??'application/octet-stream','content-security-policy':csp});r.end(readFileSync(f));}).listen(APP);
const home=process.cwd();process.chdir(SITE);const {serve}=await import(pathToFileURL(join(SITE,'scripts/serve.mjs')).href);await serve(WEB);
{
 const {default:pw}=await import(pathToFileURL(join(SITE,'node_modules/@playwright/test/index.js')).href),browser=await pw.chromium.launch({channel:process.env.PF_CHANNEL||(existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')?'chrome':undefined)}),problems=[];
 const photo=await (async()=>{const p=await browser.newPage();const d=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1800;const x=c.getContext('2d');x.fillStyle='#2e7d32';x.fillRect(0,0,2400,1800);return c.toDataURL('image/jpeg').split(',')[1];});await p.close();return Buffer.from(d,'base64');})();
 const need=(ok,text)=>{if(!ok)problems.push(text);console.log((ok?'ok   ':'GAGAL ')+text);};
 const open=async(size,email='owner@example.invalid')=>{const c=await browser.newContext({viewport:size,serviceWorkers:'block',hasTouch:size.width<600,isMobile:size.width<600}),p=await c.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>problems.push('kesalahan: '+e.message.slice(0,200)));p.on('console',m=>{if(m.type()==='error'&&/Content Security|Refused/.test(m.text())&&!/localhost:4173/.test(m.location().url))problems.push('CSP: '+m.text().slice(0,200));});
  await p.route('**/*',async r=>{const u=r.request().url();if(u.startsWith(origin))return r.fulfill({response:await r.fetch({url:u.replace(origin,lokal)})}).catch(()=>undefined);return /^(http:\/\/localhost|data:|blob:)/.test(u)?r.continue():r.abort();});
  await p.goto(`http://localhost:${APP}/website`);await p.locator('input[type=email],input[name=email],input').first().fill(email);await p.locator('input[type=password]').fill('Sandi-uji-1');await p.locator('button[type=submit]').click();await p.waitForTimeout(800);if(!p.url().endsWith('/website'))await p.goto(`http://localhost:${APP}/website`);await p.getByRole('tab',{name:'Halaman'}).waitFor();return p;};
 const snap=async(p,n)=>{if(shots)await p.screenshot({path:join(home,shots,n+'.png')});};
 const tab=(p,n)=>p.getByRole('tab',{name:n,exact:true}).click();
 const wide=async(p,n)=>{const w=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);need(w<=1,n+' tidak bergeser ke samping'+(w>1?' ('+w+' px)':''));};
 const rev=async()=>(await db.query('select payload from public.pf_website_publication')).rows[0].payload;
 const pick=(process.env.PF_KASUS||'').split(',').filter(Boolean);
 const cases={
  async halaman(){
   const p=await open({width:1440,height:900}),f=p.frameLocator('iframe[title="Hasil di website"]');await f.locator('h1').first().waitFor();
   const row=p.locator('ol > li').first();await row.getByRole('button').first().click();const title=row.getByLabel('Judul',{exact:true});await title.fill('Sayur uji coba hari ini');
   await f.getByText('Sayur uji coba hari ini').first().waitFor();need(true,'ketikan langsung terlihat di website dalam bingkai');await snap(p,'halaman');
   need(!JSON.stringify(await rev()).includes('Sayur uji coba'),'ketikan belum terbit');
   await p.getByRole('button',{name:'Simpan draf'}).click();await p.getByText('Ada draf yang belum diterbitkan').waitFor();
   await p.getByRole('button',{name:'Terbitkan'}).click();const d=p.getByRole('dialog');await d.getByText(/Halaman Beranda.*Sayur uji coba hari ini.*(diubah)/).waitFor();need(await d.locator('li').count()===1,'daftar terbit hanya berisi yang berubah');await snap(p,'terbit');
   await d.getByRole('button',{name:'Terbitkan sekarang'}).click();await p.getByText('Pengunjung sudah melihat isi terbaru').waitFor();need(JSON.stringify(await rev()).includes('Sayur uji coba hari ini'),'isi baru terbit');
   await p.getByLabel('Halaman',{exact:true}).selectOption('contact');await f.locator('h1').first().waitFor();await p.locator('ol > li').nth(1).getByRole('button').first().click();
   await tab(p,'Riwayat');await p.getByText('Yang pernah terbit').waitFor();await p.getByRole('button',{name:'Ambil isi lama'}).first().click();await p.getByRole('dialog').getByLabel('Halaman Beranda').waitFor();await snap(p,'riwayat');need(true,'riwayat bisa dibuka');
   await p.context().close();},
  async kosong(){
   const p=await open({width:1440,height:900});await p.getByLabel('Halaman',{exact:true}).selectOption('farm');const row=p.locator('ol > li').first();await row.getByRole('button').first().click();await row.getByLabel('Judul',{exact:true}).fill('');await p.getByRole('button',{name:'Simpan draf'}).click();
   await p.getByText(/belum lengkap/).waitFor();need(true,'judul kosong ditolak dengan penjelasan');console.log('     pesan: '+await p.getByText(/belum lengkap/).first().innerText());
   await row.getByLabel('Judul',{exact:true}).fill('Isian belum disimpan');await tab(p,'Produk');await tab(p,'Halaman');await p.getByLabel('Halaman',{exact:true}).selectOption('farm');await p.locator('ol > li').first().getByRole('button').first().click();need(await p.locator('ol > li').first().getByLabel('Judul',{exact:true}).inputValue()==='Isian belum disimpan','isian tetap ada setelah pindah tab');await p.context().close();},
  async produk(){
   const p=await open({width:1440,height:900});await tab(p,'Produk');const c=p.locator('tbody tr[data-row-id]').first().locator('td').nth(3);await c.dblclick();const i=c.locator('input');await i.fill('12345');await i.press('Enter');await p.getByText('Rp12.345').first().waitFor();need(true,'harga diubah langsung di sel');await snap(p,'produk');await wide(p,'Produk di laptop');
   const s=p.locator('tbody tr[data-row-id]').first().locator('td').nth(6);await s.dblclick();await s.locator('select').selectOption('available');await s.locator('select').press('Enter').catch(()=>undefined);await p.waitForTimeout(700);need((await s.innerText()).startsWith('Tersedia'),'ketersediaan diubah di sel');
   await p.getByRole('button',{name:'Tambah produk'}).first().click();const d=p.getByRole('dialog');await d.getByLabel('Nama produk').fill('Sawi Uji');await d.getByLabel('Deskripsi').fill('Sawi untuk uji coba.');await d.getByLabel('Harga (Rp)',{exact:true}).fill('9000');await d.getByLabel('Di website').selectOption('ready');await d.getByRole('button',{name:'Pilih foto'}).click();
   await p.locator('input[type=file]').last().setInputFiles({name:'a.jpg',mimeType:'image/jpeg',buffer:photo});await p.waitForTimeout(1500);need(files.size===1,'foto terunggah');need([...files.values()][0]?.length<photo.length||[...files.keys()][0]?.endsWith('.webp'),'foto diperkecil dulu');
   const src=await d.locator('img').first().getAttribute('src');need(!!src?.includes('/berkas/'),'foto baru langsung terlihat');await snap(p,'produk-baru');await d.getByLabel('Keterangan foto').fill('Sawi hijau');await d.getByRole('button',{name:'Simpan draf'}).click();await p.locator('tbody').getByText('Sawi Uji').first().waitFor();need(true,'produk baru tersimpan');await p.context().close();
   const h=await open({width:390,height:844});await tab(h,'Produk');await h.getByRole('button',{name:'Ganti foto Pakcoy'}).last().click();const g=h.getByRole('dialog');await g.locator('input[type=file]').setInputFiles({name:'b.jpg',mimeType:'image/jpeg',buffer:photo});await g.waitFor({state:'detached'});
   const row=h.getByRole('listitem').filter({hasText:'Pakcoy'});need((await row.locator('img').getAttribute('src'))?.includes('/berkas/'),'foto produk diganti langsung dari kartu di HP');await snap(h,'hp-ganti-foto');
   await h.getByRole('button',{name:'Buka Pakcoy'}).click();const isi=await h.getByRole('dialog').getByLabel('Deskripsi').inputValue();need(!/ilustrasi/i.test(isi)&&isi.includes('Konfirmasi ketersediaan'),'tulisan gambar ilustrasi terhapus sendiri');await h.context().close();},
  async lain(){
   const p=await open({width:1440,height:900});await tab(p,'Pelatihan');await p.locator('tbody tr[data-row-id]').first().waitFor();await snap(p,'pelatihan');await wide(p,'Pelatihan');
   await tab(p,'Panduan');need(await p.locator('tbody tr[data-row-id]').count()===13,'13 panduan bawaan terlihat');await snap(p,'panduan');await p.getByRole('button',{name:'Tulis panduan'}).click();await p.getByLabel('Judul',{exact:true}).fill('Panduan uji');await p.getByLabel('Ringkasan',{exact:true}).fill('Ringkasan uji.');await p.getByLabel('Isi',{exact:true}).fill('Isi panduan uji.');await p.getByLabel('Di website',{exact:true}).selectOption('ready');await p.frameLocator('iframe').getByText('Isi panduan uji.').first().waitFor();need(true,'panduan baru terlihat di bingkai');await snap(p,'panduan-tulis');
   await p.getByRole('button',{name:'Simpan draf'}).click();await p.waitForTimeout(900);console.log('     '+(await p.locator('[role=alert]').allInnerTexts()).join('|'));if(await p.getByText('Pilih foto').count())await p.getByRole('button',{name:'Pilih foto'}).click().then(()=>p.getByRole('dialog').locator('button:has(img)').first().click()).then(()=>p.getByRole('button',{name:'Simpan draf'}).click()).catch(()=>undefined);await p.waitForTimeout(900);await p.getByRole('button',{name:'Semua panduan'}).click();need(await p.locator('tbody tr[data-row-id]').count()===14,'panduan baru tersimpan bersama 13 bawaan');
   await tab(p,'Video');await p.getByRole('button',{name:'Tambah video'}).first().click();const d=p.getByRole('dialog').first();await d.getByLabel('Tautan video').fill('https://www.instagram.com/reel/DhSdtuRSzok/?igsh=abc');await d.getByLabel('Judul video').fill('Menyemai');await d.getByRole('button',{name:'Pilih foto'}).click();await p.getByRole('button',{name:/Sampul video menyemai/}).click();await d.getByRole('button',{name:'Simpan draf'}).click();await p.locator('tbody').getByText('Menyemai').first().waitFor();need(true,'video tersimpan');await snap(p,'video');
   await tab(p,'Foto');await p.locator('figure').first().waitFor();await p.waitForTimeout(800);await snap(p,'foto');const broken=await p.evaluate(()=>[...document.querySelectorAll('main img')].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src));need(!broken.length,'semua foto terbuka '+broken.join(' '));
   await tab(p,'Pengaturan');await p.getByLabel('Pengumuman').fill('Libur tanggal 1 Januari.');await p.getByRole('button',{name:'Simpan draf'}).click();await p.getByRole('button',{name:'Simpan draf'}).waitFor({state:'detached'});need(true,'pengaturan tersimpan');await snap(p,'pengaturan');await p.context().close();},
  async hp(){
   const p=await open({width:390,height:844},'manager@example.invalid');need(await p.getByRole('button',{name:'Terbitkan'}).count()===0&&await p.getByRole('tab',{name:'Riwayat'}).count()===0,'rekan tidak bisa menerbitkan');
   for(const n of ['Halaman','Produk','Pelatihan','Panduan','Video','Foto','Pengaturan']){await tab(p,n);await p.waitForTimeout(400);await wide(p,n+' di HP');await snap(p,'hp-'+n.toLowerCase());}
   await tab(p,'Halaman');await p.locator('ol > li').first().getByRole('button').first().click();await snap(p,'hp-isi');await p.getByRole('button',{name:'Lihat hasil'}).click();await p.frameLocator('iframe').locator('h1').first().waitFor();await p.waitForTimeout(600);await snap(p,'hp-hasil');need(true,'hasil terlihat di HP');await p.context().close();},
 };
 for(const [n,run] of Object.entries(cases))if(!pick.length||pick.includes(n)){try{await run();}catch(e){need(false,n+' berhenti: '+e.message.split('\n').slice(0,4).join(' ').slice(0,400));for(const c of browser.contexts()){for(const p of c.pages())await snap(p,'gagal-'+n);await c.close();}}}
 // Hitungan di layar harus sama persis dengan yang diterbitkan database.
 const hitung=resolve(home,'node_modules/.cache/website-hitung.mjs');process.chdir(home);await build({entryPoints:['src/domain/websiteDraft.ts'],bundle:true,platform:'node',format:'esm',tsconfig:'tsconfig.app.json',outfile:hitung,logLevel:'error'});
 const {sitePayload}=await import(pathToFileURL(hitung).href),draft=(await db.query('select public.pf_cms_read($1) r',[staff[0].id])).rows[0].r;await db.query('select public.pf_cms_publish($1,$2)',[staff[0].id,draft.revision]);
 try{assert.deepEqual(JSON.parse(JSON.stringify(sitePayload(draft.groups))),await rev());need(true,'hitungan layar sama dengan database');}catch(e){need(false,'hitungan layar berbeda dari database: '+e.message.slice(0,600));}
 await browser.close();console.log(problems.length?'\nBERMASALAH\n'+problems.join('\n'):'\nLULUS Website Manager');process.exit(problems.length?1:0);
}
