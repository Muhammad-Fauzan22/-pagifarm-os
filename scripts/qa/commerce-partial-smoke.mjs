// Local-only synthetic demo, no calls to Supabase or production.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const { chromium }=await import(process.env.PF_PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({...(process.env.PF_CHROMIUM_EXECUTABLE?{executablePath:process.env.PF_CHROMIUM_EXECUTABLE}:{}),headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const local='http://127.0.0.1:'+(process.env.PF_QA_PORT||4173);
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',r=>r.request().url().startsWith(local)||r.request().url().startsWith('data:')?r.continue():r.abort());
const button=name=>page.getByRole('button',{name,exact:true});
const label=name=>page.getByLabel(name,{exact:true});
const date=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const selectFirst=async el=>{const value=await el.locator('option:not([value=""])').first().getAttribute('value');await el.selectOption(value);};
const checkpoint=async (table,id)=>page.evaluate(async ({table,id})=>new Promise((resolve,reject)=>{const req=indexedDB.open('PagiFarmOS_LocalDB');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result;const r=db.transaction(table).objectStore(table).get(id);r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>reject(r.error);};}),{table,id});
try{
 await page.goto(local);
 await page.getByText('Data mode lokal tersimpan di perangkat ini',{exact:false}).waitFor();
 const password='Qa!'+randomUUID();
 await label('Nama lengkap pemilik').fill('QA Transaksi Lokal');
 await label('Username login').fill('qa-commerce');
 await label('Email').fill('qa-commerce@example.invalid');
 await label('Kata sandi (minimal 8 karakter)').fill(password);
 await label('Ulangi kata sandi').fill(password);
 await button('Buat Akun Pemilik & Mulai').click();
 await page.getByText('Akun pemilik "qa-commerce" berhasil dibuat.',{exact:true}).waitFor({timeout:20000});
 await page.goto(local+'/pembelian');
 await button('Catat Pembelian').click();
 await label('Pemasok').selectOption('sup-1');await label('Item Barang').selectOption('inv-1');
 await label('Jumlah (pack)').fill('3');await label('Harga Satuan (Rp)').fill('10000');
 const start=(await checkpoint('inventoryItems','inv-1')).currentStock;
 await button('Simpan Pembelian').click();await button('Terima Barang').waitFor();
 let row=page.getByRole('row').filter({has:button('Terima Barang')});
 assert.equal(await row.count(),1);
 const purchaseCode=(await row.locator('td').first().innerText()).split('\n')[0].trim();row=page.getByRole('row').filter({hasText:purchaseCode});
 await row.press('Enter');
 await label('Harga Satuan (Rp)').fill('12000');await label('Alasan koreksi').fill('QA harga pembelian keliru');await button('Simpan Koreksi Pembelian').click();await page.getByText('Koreksi pembelian disimpan.',{exact:true}).waitFor();
 await page.reload();await row.getByText(/Rp\s*36\.000/).first().waitFor();
 assert.equal((await checkpoint('inventoryItems','inv-1')).currentStock,start);
 console.log('PASS purchase row correction, recalculated total and no stock change');
 for(const [qty,status,delta] of [['1','Diterima sebagian',1],['2','Diterima lengkap',3]]){
  await row.getByRole('button',{name:'Terima Barang',exact:true}).click();
  await label('Tanggal Terima Aktual').fill(date());await label('Terima Benih Bayam Hijau (pack)').fill(qty);
  await button('Simpan Penerimaan').click();await row.getByText(status,{exact:true}).waitFor();
  assert.equal((await checkpoint('inventoryItems','inv-1')).currentStock,start+delta);
 }
 console.log('PASS purchase actual receipt 1 + 2 packs; inventory verified after each');
 const pRow=row;
 await pRow.getByRole('button',{name:'Catat Pembayaran',exact:true}).click();
 await label('Tanggal Bayar Aktual').fill(date());await label('Nominal Aktual (Rp)').fill('10000');
 await label('Sumber Dana').selectOption('FARM_CASH');await selectFirst(label('Akun Kas'));await label('Metode Bayar').selectOption('TUNAI');
 await button('Simpan Pembayaran').click();await button('Balikkan Pembayaran').waitFor();
 await button('Balikkan Pembayaran').click();await label('Alasan koreksi (wajib)').fill('QA koreksi salah input');
 await button('Konfirmasi Pembalikan').click();await page.getByText('Dibalikkan',{exact:true}).waitFor();
 await page.reload();await page.getByText('Dibalikkan',{exact:true}).waitFor();
 assert.match(await pRow.innerText(),/Sisa Rp\s*36\.000/);
 console.log('PASS supplier payment correction, persisted history and restored payable');
 await page.goto(local+'/penjualan');await button('Buat Pesanan').click();
 await selectFirst(label('Pelanggan'));await label('Tanggal Pesan').fill(date());await label('Rencana Pengiriman').fill(date());
 const crop=label('Komoditas');const cropOpt=crop.locator('option').filter({hasText:/selada|lollo/i}).first();
 if(await cropOpt.count())await crop.selectOption(await cropOpt.getAttribute('value'));else throw Error('Expected demo crop unavailable');
 await label('Item stok (boleh ditentukan saat pengiriman)').selectOption('inv-17');await label('Satuan jual').selectOption('pack');
 await label('Jumlah pack').fill('3');await label('Berat per pack (gram)').fill('250');await label('Harga per pack (Rp)').fill('10000');
 const opening=(await checkpoint('inventoryItems','inv-17')).currentStock;
 await button('Simpan Pesanan').click();await button('Catat Pengiriman').waitFor();
 let saleRow=page.getByRole('row').filter({has:button('Catat Pengiriman')});assert.equal(await saleRow.count(),1);
 const saleCode=(await saleRow.locator('td').first().innerText()).split('\n')[0].trim();saleRow=page.getByRole('row').filter({hasText:saleCode});
 await saleRow.press('Enter');
 await label('Harga per pack (Rp)').fill('12000');await label('Alasan koreksi').fill('QA harga jual keliru');await button('Simpan Koreksi Pesanan').click();await page.getByText('Koreksi pesanan dan faktur disimpan.',{exact:true}).waitFor();
 await page.reload();await saleRow.getByText(/Rp\s*36\.000/).first().waitFor();
 assert.equal((await checkpoint('inventoryItems','inv-17')).currentStock,opening);
 console.log('PASS sales row correction, total and no stock change');
 for(const [qty,status,grams] of [['1','Dikirim sebagian',250],['2','Dikirim lengkap',750]]){
  await saleRow.getByRole('button',{name:'Catat Pengiriman',exact:true}).click();
  await label('Tanggal Pengiriman Aktual').fill(date());await label('Jumlah pack dikirim').fill(qty);
  await button('Simpan Pengiriman').click();await saleRow.getByText(status,{exact:true}).waitFor();
  assert.equal((await checkpoint('inventoryItems','inv-17')).currentStock,opening-grams/1000);
 }
 await page.reload();await saleRow.getByText('Dikirim lengkap',{exact:true}).waitFor();await saleRow.press('Enter');await page.getByRole('heading',{name:'Detail Pesanan '+saleCode}).waitFor();await page.getByText('QA harga jual keliru',{exact:true}).waitFor();await button('Tutup').click();
 for(const w of [360,390,768,1280]){await page.setViewportSize({width:w,height:844});await page.waitForTimeout(100);const d=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert(d<=1,'page overflow '+w+' '+d);}
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS dispatch 1 + 2 packs, exact grams, reload, responsive widths and zero page errors');
}catch(e){console.error(e);console.error('PAGE',page.url(),(await page.locator('body').innerText()).slice(-4500));process.exitCode=1;}
finally{await browser.close();}
