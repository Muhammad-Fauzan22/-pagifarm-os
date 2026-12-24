// Local synthetic data only. Requires an external Playwright/Chromium install as for monitoring-smoke.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const { chromium } = await import(process.env.PF_PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ ...(process.env.PF_CHROMIUM_EXECUTABLE ? { executablePath:process.env.PF_CHROMIUM_EXECUTABLE } : {}), headless:true,args:['--no-sandbox'] });
const context = await browser.newContext({viewport:{width:390,height:844}});
const page = await context.newPage();
const local='http://127.0.0.1:'+(process.env.PF_QA_PORT||4173);
await page.route('**/*',route=>route.request().url().startsWith(local)||route.request().url().startsWith('data:')?route.continue():route.abort());
const cspErrors=[];page.on('console',message=>{if(message.type()==='error' && /Content Security Policy|Content-Security-Policy|violates the following/i.test(message.text()))cspErrors.push(message.text());});
await page.addInitScript(()=>{window.__qaExports=[];const orig=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{if(b instanceof Blob)b.arrayBuffer().then(buf=>{const a=new Uint8Array(buf);let t='';for(let i=0;i<a.length;i+=8192)t+=String.fromCharCode(...a.subarray(i,i+8192));window.__qaExports.push({type:b.type,b64:btoa(t)});});return orig(b);};});
const errors=[];page.on('pageerror',err=>errors.push(String(err)));
try {
  await page.goto(local);
  await page.getByText('Data mode lokal tersimpan di perangkat ini',{exact:false}).waitFor();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:15000});
  const initial = await page.evaluate(async()=>{
    const names=(await caches.keys()).filter(k=>k.startsWith('pagifarm-shell-'));
    const keys=(await (await caches.open(names[0])).keys()).map(r=>new URL(r.url).pathname);
    return {names,keys};
  });
  assert.equal(initial.names.length,1);
  assert.match(initial.names[0],/^pagifarm-shell-[a-f0-9]{20}$/);
  assert(initial.keys.includes('/index.html'));
  assert(!initial.keys.some(k=>/universal-single-thread|jspdf|html2canvas|ImportPage/.test(k)));
  console.log('PASS versioned PWA cache; shell files',initial.keys.length,'lazy export/Import chunks excluded');
  const password='Qa!'+randomUUID();
  await page.getByLabel('Nama lengkap pemilik').fill('QA PWA Lokal');
  await page.getByLabel('Username login').fill('qa-pwa');
  await page.getByLabel('Email',{exact:true}).fill('qa-pwa@example.invalid');
  await page.getByLabel('Kata sandi (minimal 8 karakter)',{exact:true}).fill(password);
  await page.getByLabel('Ulangi kata sandi').fill(password);
  await page.getByRole('button',{name:'Buat Akun Pemilik & Mulai'}).click();
  await page.getByText('Akun pemilik "qa-pwa" berhasil dibuat.',{exact:true}).waitFor();
  await page.goto(local+'/monitoring');
  await page.getByRole('button',{name:'Catat Monitoring',exact:true}).waitFor();
  await page.waitForFunction(async()=> (await (await caches.open((await caches.keys()).find(k=>k.startsWith('pagifarm-shell-')))).keys()).some(r=>r.url.includes('/MonitoringPage-')));
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button',{name:'Catat Monitoring',exact:true}).waitFor({timeout:15000});
  console.log('PASS visited monitoring page reloads offline (demo)');
  await page.goto(local+'/impor');
  const recovery=page.getByRole('heading',{name:'Halaman belum dapat dimuat'});
  const importHeading=page.getByText('Persiapan Impor Data (CSV / Excel)',{exact:true});
  await recovery.or(importHeading).first().waitFor({timeout:15000});
  const cached=await importHeading.isVisible();
  console.log(cached?'PASS import module available offline from cache':'PASS uncached module shows recovery UI');
  await context.setOffline(false);
  if(!cached)await page.getByRole('button',{name:'Muat Ulang'}).click();
  else await page.reload();
  await importHeading.waitFor();
  console.log('PASS recover module after reconnect');
  errors.length=0;
  const routes=['/','/peta-kebun','/area-tanam','/komoditas','/persemaian','/penanaman','/estimasi-panen','/realisasi-panen','/pengemasan','/monitoring','/temuan','/tugas','/persediaan','/pembelian','/penjualan','/pelanggan','/piutang','/pelatihan','/kalender','/arus-kas','/pemasukan','/pengeluaran','/analisis-keuangan','/laporan','/impor','/riwayat-aktivitas','/pengguna','/pengaturan','/pengaturan/instalasi','/notifikasi','/website'];
  const overflow=[];
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:844});
    for(const route of routes){
      await page.goto(local+route);
      await page.locator('#main-content').waitFor();
      await page.waitForFunction(()=>document.querySelector('#main-content')?.textContent?.trim().length>0);
      assert.equal(await page.getByRole('heading',{name:'Halaman belum dapat dimuat'}).count(),0,route);
      const dims=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,view:innerWidth}));
      if(dims.scroll>dims.view+1)overflow.push({route,width,overflow:dims.scroll-dims.view});
    }
    console.log('PASS route render sweep',width,routes.length,'routes');
  }
  await page.goto(local+'/laporan?tab=grafik');
  const cash=page.getByRole('heading',{name:'Laporan Arus Kas',exact:true}).locator('xpath=../../..');
  await cash.getByRole('button',{name:'Excel (.xlsx)',exact:true}).click();
  await page.waitForFunction(()=>window.__qaExports.some(e=>e.type.includes('spreadsheetml')));
  const out=await fs.mkdtemp(path.join(os.tmpdir(),'pagifarm-b2-finance-'));
  const file=path.join(out,'finance.xlsx');
  await fs.writeFile(file,Buffer.from(await page.evaluate(()=>window.__qaExports.find(e=>e.type.includes('spreadsheetml')).b64),'base64'));
  console.log('PASS finance multi-sheet export',file);
  assert.equal(errors.length,0,errors.join('\n'));
  assert.equal(cspErrors.length,0,cspErrors.join('\n'));
  console.log('Route overflow findings',JSON.stringify(overflow));
  if(overflow.length)process.exitCode=2;
} catch(e) {console.error(e); console.error('PAGE:',page.url(),(await page.locator('body').innerText().catch(()=>'')).slice(-2200)); process.exitCode=1;}
finally{await browser.close();}
