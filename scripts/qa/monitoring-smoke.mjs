// Optional browser smoke: isolated local demo only. Supply Playwright from an external QA installation if desired.
const { chromium } = await import(process.env.PF_PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
const out=await fs.mkdtemp(path.join(os.tmpdir(),'pagifarm-qa-'));
const password='Qa!'+randomUUID();
const browser=await chromium.launch({...(process.env.PF_CHROMIUM_EXECUTABLE?{executablePath:process.env.PF_CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
const cspErrors=[];page.on('console',message=>{if(message.type()==='error' && /Content Security Policy|Content-Security-Policy|violates the following/i.test(message.text()))cspErrors.push(message.text());});
await page.addInitScript(()=>{window.__qaExports=[];const orig=URL.createObjectURL.bind(URL);URL.createObjectURL=b=>{if(b instanceof Blob)b.arrayBuffer().then(buf=>{const a=new Uint8Array(buf);let t='';for(let i=0;i<a.length;i+=8192)t+=String.fromCharCode(...a.subarray(i,i+8192));window.__qaExports.push({type:b.type,b64:btoa(t)});});return orig(b);};});
const local='http://127.0.0.1:'+(process.env.PF_QA_PORT||4173);page.route('**/*',route=>route.request().url().startsWith(local)||route.request().url().startsWith('data:')?route.continue():route.abort());
try{
 await page.goto(local);
 await page.getByText('Data mode lokal tersimpan di perangkat ini', {exact:false}).waitFor();
 await page.getByLabel('Nama lengkap pemilik').fill('QA Test Lokal');
 await page.getByLabel('Username login').fill('qa-local');
 await page.getByLabel('Email',{exact:true}).fill('qa-local@example.invalid');
 await page.getByLabel('Kata sandi (minimal 8 karakter)',{exact:true}).fill(password);
 await page.getByLabel('Ulangi kata sandi').fill(password);
 await page.getByRole('button',{name:'Buat Akun Pemilik & Mulai'}).click();
 await page.getByText('Akun pemilik "qa-local" berhasil dibuat.',{exact:true}).waitFor({timeout:20000});
 await page.goto(local+'/monitoring');
 await page.getByRole('button',{name:'Catat Monitoring',exact:true}).click();
 await page.getByLabel('Area Tanam',{exact:true}).selectOption('area-b2');
 await page.locator('#measurement-phBefore').fill('6,2');
 await page.locator('#measurement-ppmBefore').fill('780');
 await page.locator('#measurement-nutrientAddedMl').fill('12');
 await page.locator('#measurement-phUpAddedMl').fill('0');
 await page.locator('#measurement-phAfter').fill('6.4');
 await page.locator('#measurement-ppmAfter').fill('920');
 const save=page.getByRole('button',{name:'Simpan Monitoring',exact:true});
 await save.scrollIntoViewIfNeeded();
 await save.click();
 await page.getByText('Catatan monitoring berhasil disimpan.',{exact:true}).waitFor({timeout:10000});
 await page.getByText('6.2 → 6.4',{exact:true}).first().waitFor();
 await page.reload();
 await page.getByText('6.2 → 6.4',{exact:true}).first().waitFor();
 for(const w of [360,390,430,768,1280]){
   await page.setViewportSize({width:w,height:844});
   await page.waitForTimeout(100);
   const dims=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
   assert(dims.scroll<=dims.viewport+1,JSON.stringify({w,...dims}));
   console.log('PASS viewport',w,'document overflow',dims.scroll-dims.viewport);
 }
 await page.locator('tr[aria-label^="Buka monitoring B2"]').filter({hasText:'6.2 → 6.4'}).first().click();
 await page.getByLabel('pH sesudah',{exact:true}).fill('6.6');
 await page.getByLabel('Alasan koreksi',{exact:true}).fill('Koreksi pencatatan QA');
 await page.getByRole('button',{name:'Simpan Koreksi',exact:true}).click();
 await page.getByText('Koreksi monitoring disimpan.',{exact:true}).waitFor();
 await page.getByText('6.2 → 6.6',{exact:true}).filter({visible:true}).first().waitFor();
 await page.reload();
 await page.getByText('6.2 → 6.6',{exact:true}).filter({visible:true}).first().waitFor();
 await page.locator('tr[aria-label^="Buka monitoring B2"]').filter({hasText:'6.2 → 6.6'}).first().click();
 await page.getByText('Riwayat koreksi (1)',{exact:true}).click();
 await page.getByText('Koreksi pencatatan QA',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Batal',exact:true}).click();
 console.log('PASS desktop monitoring row correction, reload persistence and correction history');
 await page.goto(local+'/laporan');
 await page.getByText('Tren Kualitas Air (pH & PPM)',{exact:true}).waitFor();
 const card=page.getByRole('heading',{name:'Laporan Monitoring Kebun',exact:true}).locator('xpath=../../..');
 async function capture(button,ext){
   const previous=await page.evaluate(()=>window.__qaExports.length);
   await button.click({timeout:10000});
   await page.waitForFunction(n=>window.__qaExports.length>n,previous,{timeout:15000});
   const data=await page.evaluate(n=>window.__qaExports[n],previous);
   await fs.writeFile(path.join(out,'report.'+ext), Buffer.from(data.b64,'base64'));
   console.log('PASS export blob',ext,data.type);
 }
 for(const [label,ext] of [['Excel (.xlsx)','xlsx'],['PDF (A4)','pdf']]) await capture(card.getByRole('button',{name:label,exact:true}),ext);
 await capture(page.getByRole('button',{name:'Unduh Semua (ZIP Periode)'}),'zip');
 await page.goto(local+'/peta-kebun');
 await page.getByText('Monitoring Terakhir',{exact:true}).waitFor();
 await page.locator('[data-map-id="B3"]').click();
 await page.getByRole('button',{name:'Catat Monitoring',exact:true}).click();
 await page.locator('#measurement-phBefore').fill('6.25');
 await page.locator('#measurement-phAfter').fill('6.5');
 await page.getByRole('button',{name:'Simpan Monitoring',exact:true}).click();
 await page.getByText('Monitoring B3 (PAGI) berhasil disimpan.',{exact:true}).waitFor();
 await page.getByText('6.25 → 6.5',{exact:true}).waitFor();
 console.log('PASS map quick monitoring save and summary');
 assert.equal(errors.length,0,errors.join('\n'));
 assert.equal(cspErrors.length,0,cspErrors.join('\n'));
 console.log('PASS local demo setup, form save, reload persistence, reporting, farm map; zero page errors; sample exports:',out);
}catch(e){console.error(e);console.error('PAGE',page.url(),(await page.locator('body').innerText()).slice(-5500));process.exitCode=1;}
finally{await browser.close();}
