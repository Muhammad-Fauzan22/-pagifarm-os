// Real Chromium with two isolated browser contexts (two simulated devices). No cloud.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
const {chromium}=await import(process.env.PF_PLAYWRIGHT_MODULE||'playwright');
const fixture=process.env.PF_UPDATE_FIXTURES;
if(!fixture)throw Error('PF_UPDATE_FIXTURES required');
const csp=fs.readFileSync('netlify.toml','utf8').match(/^\s*Content-Security-Policy = "([^"]+)"/m)[1];
let release='a';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const root=path.resolve(fixture,release);
 let file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){
  if(req.url.startsWith('/assets/')){res.writeHead(404);res.end();return;}
  file=path.join(root,'index.html');
 }
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':csp,'Cache-Control':req.url.startsWith('/assets/')?'public, max-age=0, must-revalidate':'no-store'});
 fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const local='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.PF_CHROMIUM_EXECUTABLE?{executablePath:process.env.PF_CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
const errors=[];
const contexts=[];
const settings=async p=>{await p.goto(local+'/pengaturan');await p.getByRole('heading',{name:'Pembaruan Aplikasi',exact:true}).waitFor();};
const notice=(p,hard=false)=>p.getByRole(hard?'alertdialog':'status',{name:hard?'Pembaruan wajib':'Pembaruan tersedia'});
const apply=p=>p.getByRole('button',{name:'Perbarui sekarang',exact:true});
const check=async p=>{await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});};
const version=async (p,v)=>{await p.getByText(v,{exact:true}).first().waitFor({timeout:20000});};
async function setup(name){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});contexts.push(context);
 await context.route('**/*',r=>r.request().url().startsWith(local)||r.request().url().startsWith('data:')?r.continue():r.abort());
 const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(local);
 await page.getByLabel('Nama lengkap pemilik').fill('QA '+name);
 await page.getByLabel('Username login').fill('qa-'+name);
 await page.getByLabel('Email',{exact:true}).fill(name+'@example.invalid');
 const pw='Qa!'+randomUUID();
 await page.getByLabel('Kata sandi (minimal 8 karakter)',{exact:true}).fill(pw);
 await page.getByLabel('Ulangi kata sandi').fill(pw);
 await page.getByRole('button',{name:'Buat Akun Pemilik & Mulai'}).click();
 await page.getByText('Akun pemilik "qa-'+name+'" berhasil dibuat.',{exact:true}).waitFor();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await settings(page);await version(page,'2.1.4');
 return {page,context};
}
try{
 const A=await setup('device-a'),B=await setup('device-b');
 const a=A.page,b=B.page;
 // Create an actual draft in a form, then detect an update.
 await a.goto(local+'/pembelian');
 await a.getByRole('button',{name:'Catat Pembelian',exact:true}).click();
 await a.getByLabel('Pemasok',{exact:true}).selectOption('sup-1');
 await a.getByLabel('Item Barang',{exact:true}).selectOption('inv-1');
 await a.getByLabel('Jumlah (pack)',{exact:true}).fill('3');
 release='b';await check(a);
 await notice(a).waitFor({timeout:15000});assert.equal(await apply(a).count(),0);
 assert.equal(await a.getByLabel('Jumlah (pack)',{exact:true}).inputValue(),'3');
 await a.getByRole('button',{name:'Tutup dialog',exact:true}).click();
 await a.getByRole('button',{name:'Nanti',exact:true}).click();
 await notice(a).waitFor({state:'hidden'});
 console.log('PASS soft update detected with open draft; input preserved; defer is available');
 // A real separate context installs B; A retains A until permission.
 await check(b);await notice(b).waitFor({timeout:15000});
 await apply(b).click();await version(b,'2.1.5');
 await b.getByText('QA device-b',{exact:true}).first().waitFor({state:'attached'});
 await settings(a);await version(a,'2.1.4');
 await a.getByRole('button',{name:'Periksa Pembaruan',exact:true}).click();
 await notice(a).waitFor({timeout:15000});
 const other=await A.context.newPage();await settings(other);await version(other,'2.1.4');
 await apply(a).click();await notice(a).getByText('Tutup jendela PagiFarm OS lain pada perangkat ini, lalu coba lagi.',{exact:true}).waitFor();
 await other.close();
 await apply(a).click();await version(a,'2.1.5');
 await a.getByText('QA device-a',{exact:true}).first().waitFor({state:'attached'});
 console.log('PASS separate devices update independently; multiple windows safely rejected; version and login retained');
 // Hard update: both must update, but no data loss or reload while draft open.
 await a.goto(local+'/penjualan');
 await a.getByRole('button',{name:'Buat Pesanan',exact:true}).click();
 const select=a.getByLabel('Pelanggan',{exact:true});await select.selectOption(await select.locator('option:not([value=""])').first().getAttribute('value'));
 release='c';await check(a);
 await a.getByRole('status',{name:'Pembaruan wajib'}).waitFor();
 assert.equal(await apply(a).count(),0);assert.equal(await a.getByRole('button',{name:'Nanti',exact:true}).count(),0);
 await a.getByRole('button',{name:'Tutup dialog',exact:true}).click();await notice(a,true).waitFor();
 assert(await a.locator('#root > div[inert]').count()>0 || await a.evaluate(()=>!!document.querySelector('[inert]')));
 await Promise.all([a.waitForEvent('load'),apply(a).click()]);await settings(a);await version(a,'2.1.6');
 assert.equal(await a.evaluate(async()=> (await caches.keys()).filter(k=>k.startsWith('pagifarm-shell-')).length),1);
 await settings(b);await check(b);await notice(b,true).waitFor();
 await apply(b).click();await version(b,'2.1.6');
 await b.getByText('QA device-b',{exact:true}).first().waitFor({state:'attached'});
 assert.deepEqual(errors,[]);
 console.log('PASS mandatory update cannot defer; draft safe, app inert when ready; both simulated devices updated; old cache removed; zero page errors');
}catch(e){console.error(e);for(const c of contexts)for(const p of c.pages())console.error('PAGE',p.url(),(await p.locator('body').innerText().catch(()=> '')).slice(-2500));process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.close(r));}
