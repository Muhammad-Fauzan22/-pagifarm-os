import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
export async function exercise(handler){
const {chromium}=await import(process.env.PF_PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({executablePath:process.env.PF_CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
const local='http://127.0.0.1:'+process.env.PF_QA_PORT;
const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
page.setDefaultTimeout(4500);
let failOnce=true;
await page.route('**/*',async route=>{
 const req=route.request(),url=new URL(req.url());
 if(url.origin===local)return route.continue();
 const headers={'access-control-allow-origin':local,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
 const user={id:'qa-owner',email:'qa@example.invalid',role:'authenticated',user_metadata:{},app_metadata:{}};
 if(url.pathname==='/auth/v1/token')return route.fulfill({headers,json:{user,access_token:'qa-owner',refresh_token:'qa-only',expires_in:3600,token_type:'bearer'}});
 if(url.pathname==='/auth/v1/user')return route.fulfill({headers,json:user});
 if(url.pathname==='/functions/v1/pagifarm-api'){
 if(req.postDataJSON().command==='importBatch'&&failOnce){
 failOnce=false;return route.fulfill({status:503,headers,json:{error:'Simulasi layanan tidak tersedia'}});
 }
 const r=await handler(new Request(local+url.pathname,{method:'POST',headers:req.headers(),body:req.postData()}));
 return route.fulfill({headers,status:r.status,json:await r.json()});
 }
 return route.abort();
});
page.on('dialog',dialog=>dialog.accept());
try{
 await page.goto(local+'/impor');
 await page.getByPlaceholder('nama@email.com').fill('qa@example.invalid');
 await page.getByPlaceholder('Masukkan kata sandi').fill('QA-only-isolated');
 await page.getByText('Masuk ke PagiFarm OS').click();
 await page.getByText('Terhubung',{exact:true}).first().waitFor({state:'visible'});
 const file=page.getByLabel('Pilih XLSX atau CSV');
 const save=page.getByRole('button',{name:'Simpan ke Supabase'});
 for(const ext of ['csv','xlsx']){
 await page.goto(local+'/impor');
 const name='Isolated '+ext;
 const data=[['kategori','nama','kontak','telepon','termin_hari'],['RETAIL',name,'','0812','12']];
 const grid='<worksheet><sheetData>'+data.map((row,i)=>'<row>'+row.map((s,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+s+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
 const buffer=ext==='csv'?Buffer.from(data.map(v=>v.join(',')).join('\n')):Buffer.from(zipSync({'xl/worksheets/sheet1.xml':strToU8(grid)}));
 const f={name:'qa.'+ext,buffer,mimeType:ext==='csv'?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
 await file.setInputFiles(f);await page.getByText('1 baris · 0 bermasalah').waitFor();
 if(ext==='csv'){
 const cell=page.getByRole('button',{name:'Ubah sel nama baris 2'});
 await cell.dblclick();await save.click();await page.getByText(/Tekan Enter atau Escape/).waitFor();
 await page.getByLabel('nama baris 2',{exact:true}).press('Escape');
 await save.click();await page.getByText('Gagal simpan',{exact:true}).waitFor();
 assert(failOnce===false);console.log('PASS open cell prevents submit, HTTP 503 shown, preview retained');
 }
 await save.click();await page.getByText('Tersimpan',{exact:true}).first().waitFor();await page.getByText('1 baris tersimpan di Supabase.').first().waitFor();
 await page.goto(local+'/pelanggan');await page.getByText(name,{exact:true}).first().waitFor();
 await page.reload();await page.getByText(name,{exact:true}).first().waitFor();
 await page.goto(local+'/impor');await file.setInputFiles(f);await page.getByText('1 baris · 1 bermasalah').waitFor();assert(await save.isDisabled());
 console.log('PASS isolated production UI + compiled Edge with mock Auth/database, mobile '+ext+' commit, reload, duplicate blocked');
 }
}catch(e){console.log((await page.locator('body').innerText()).slice(-450));throw e;}finally{await browser.close();}
}
