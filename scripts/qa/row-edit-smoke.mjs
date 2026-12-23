import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const {chromium}=await import(process.env.PF_PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({...(process.env.PF_CHROMIUM_EXECUTABLE?{executablePath:process.env.PF_CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844}});
const local='http://127.0.0.1:'+(process.env.PF_QA_PORT||4173);
await page.route('**/*',r=>r.request().url().startsWith(local)||r.request().url().startsWith('data:')?r.continue():r.abort());
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
const label=name=>page.getByLabel(name,{exact:true});
const btn=name=>page.getByRole('button',{name,exact:true});
try{
 await page.goto(local);const pw='Qa!'+randomUUID();
 await label('Nama lengkap pemilik').fill('QA Row Editor');await label('Username login').fill('qa-rows');await label('Email').fill('qa-rows@example.invalid');
 await label('Kata sandi (minimal 8 karakter)').fill(pw);await label('Ulangi kata sandi').fill(pw);await btn('Buat Akun Pemilik & Mulai').click();await page.getByText('Akun pemilik "qa-rows" berhasil dibuat.',{exact:true}).waitFor();
 await page.goto(local+'/pelanggan');
 await page.getByRole('row',{name:'Edit pelanggan Restoran Hijau Asri (Demo)',exact:true}).click();
 await label('Nama Pelanggan').fill('QA Pelanggan Edit');await btn('Simpan').click();await page.getByText('QA Pelanggan Edit',{exact:true}).waitFor();
 await page.reload();await page.getByText('QA Pelanggan Edit',{exact:true}).waitFor();
 await page.goto(local+'/pembelian');
 await page.getByRole('row',{name:'Edit pemasok CV Agro Tani Mandiri',exact:true}).press('Enter');await label('Nama pemasok').fill('QA Pemasok Edit');await btn('Simpan Pemasok').click();
 await page.getByRole('row',{name:'Edit pemasok QA Pemasok Edit',exact:true}).waitFor();
 await page.goto(local+'/persediaan');await page.getByRole('row',{name:'Edit barang Benih Bayam Hijau',exact:true}).press('Enter');
 await label('Nama barang').fill('QA Benih Edit');await label('Saldo fisik aktual').fill('12');await label('Alasan koreksi stok').fill('Hitung fisik QA');await btn('Simpan Perubahan').click();
 await page.getByRole('row',{name:'Edit barang QA Benih Edit',exact:true}).waitFor();await page.reload();await page.getByRole('row',{name:'Edit barang QA Benih Edit',exact:true}).waitFor();
 const result=await page.evaluate(()=>new Promise((resolve,reject)=>{const request=indexedDB.open('PagiFarmOS_LocalDB');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['inventoryItems','inventoryMovements']),item=tx.objectStore('inventoryItems').get('inv-1'),mov=tx.objectStore('inventoryMovements').getAll();tx.oncomplete=()=>{db.close();resolve({item:item.result,mov:mov.result.filter(m=>m.itemId==='inv-1'&&m.notes==='Hitung fisik QA')});};};}));
 assert.equal(result.item.currentStock,12);assert.equal(result.mov.length,1);assert.equal(result.mov[0].quantity,2);assert.equal(result.mov[0].direction,'OUT');
 assert.deepEqual(errors,[]);console.log('PASS customer, supplier and stock row selection/edit, reload persistence, exactly one stock movement and no page errors');
}catch(e){console.error(e);console.error((await page.locator('body').innerText()).slice(-2200));process.exitCode=1;}finally{await browser.close();}
