// Pemeriksaan kenyamanan otomatis di browser sungguhan, mode demo dengan data contoh.
// Jalankan: PF_PLAYWRIGHT_MODULE=<lokasi playwright> node scripts/qa/kenyamanan.mjs   (server: npm run preview)
// PF_QA_RUSAK=1 sengaja merusak menu tabel untuk membuktikan skrip ini menangkapnya.
// Hanya mencetak yang bermasalah. Tidak membuat tangkapan layar.
import {randomUUID} from 'node:crypto';
const {chromium}=await import(process.env.PF_PLAYWRIGHT_MODULE||'playwright').then(m=>m.default??m);
const base='http://127.0.0.1:'+(process.env.PF_QA_PORT||4173);
const routes=['/','/peta-kebun','/area-tanam','/komoditas','/persemaian','/penanaman','/estimasi-panen','/realisasi-panen','/pengemasan','/monitoring','/temuan','/tugas','/persediaan','/pembelian','/penjualan','/pelanggan','/piutang','/pelatihan','/kalender','/arus-kas','/pemasukan','/pengeluaran','/laporan','/riwayat-aktivitas','/pengguna','/pengaturan'];
const sizes={laptop:{width:1366,height:768},hp:{width:390,height:844}};
const browser=await chromium.launch({headless:true,...(process.env.PF_CHROMIUM_EXECUTABLE?{executablePath:process.env.PF_CHROMIUM_EXECUTABLE}:{})});
const problems=[];
const note=(size,route,text)=>problems.push(size+' '+route+': '+text);
async function open(size){
 const context=await browser.newContext({viewport:sizes[size],hasTouch:size==='hp',isMobile:size==='hp',serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror',e=>note(size,new URL(page.url()).pathname,'kesalahan aplikasi: '+e.message.slice(0,160)));
 await page.route('**/*',r=>/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const pw='Qa!'+randomUUID(),fill=(name,v)=>page.getByLabel(name,{exact:true}).fill(v);
 await page.goto(base);await fill('Nama lengkap pemilik','QA');await fill('Username login','pemilik.uji');await fill('Email','qa@example.invalid');await fill('Kata sandi (minimal 8 karakter)',pw);await fill('Ulangi kata sandi',pw);
 await page.getByRole('button',{name:'Buat Akun Pemilik & Mulai'}).click();await page.locator('main').first().waitFor({timeout:15000});
 if(process.env.PF_QA_RUSAK)await page.addInitScript(()=>addEventListener('DOMContentLoaded',()=>{const c=document.createElement('style');c.textContent='.pf-app main .pf-grid-bar{position:static!important}';document.head.append(c);}));
 return page;
}
const measure=()=>{
 const out=[],w=innerWidth,phone=w<640,main=document.querySelector('main')??document.body;
 const seen=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&s.opacity!=='0'&&!e.closest('[hidden],.sr-only,[aria-hidden="true"]');};
 const scrolls=e=>{for(let p=e.parentElement;p&&p!==document.documentElement;p=p.parentElement){if(/auto|scroll/.test(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth)return true;}return false;};
 const name=e=>(e.getAttribute('aria-label')||e.textContent||e.tagName).trim().replace(/\s+/g,' ').slice(0,40);
 if(document.documentElement.scrollWidth>w+1)out.push('halaman bergeser ke samping '+(document.documentElement.scrollWidth-w)+' px');
 const controls=[...main.querySelectorAll('button,a[href],input,select')].filter(seen);
 const cut=controls.filter(e=>{const r=e.getBoundingClientRect();return (r.right>w+1||r.left<-1)&&!scrolls(e);});
 if(cut.length)out.push(cut.length+' tombol keluar layar: '+[...new Set(cut.map(name))].slice(0,3).join(' | '));
 // Meja di denah mengikuti bentuk aslinya. Yang dijaga: tidak saling menutupi, dan minimal 20 px. Tombol besar ada di tampilan Daftar.
 const beds=controls.filter(e=>e.dataset.mapId).map(e=>({n:e.dataset.mapId,r:e.getBoundingClientRect()})),over=beds.filter((a,i)=>beds.some((b,j)=>i<j&&Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)>3&&Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)>3)),tiny=phone?beds.filter(b=>b.r.height<20):[];
 if(over.length)out.push(over.length+' meja di denah saling menutupi: '+over.slice(0,3).map(b=>b.n).join(' | '));
 if(tiny.length)out.push(tiny.length+' meja di denah terlalu kecil: '+tiny.slice(0,3).map(b=>b.n).join(' | '));
 if(phone){const small=controls.filter(e=>!e.dataset.mapId&&!e.closest('table')&&!/checkbox|radio/.test(e.type??'')&&!(e.tagName==='A'&&getComputedStyle(e).display==='inline')&&Math.min(e.getBoundingClientRect().height,999)<32);if(small.length)out.push(small.length+' tombol lebih pendek dari 32 px: '+[...new Set(small.map(name))].slice(0,3).join(' | '));}
 const pages=document.documentElement.scrollHeight/innerHeight;if(pages>(phone?8:5))out.push('panjang halaman '+pages.toFixed(1)+' layar');
 for(const bar of main.querySelectorAll('.pf-grid-bar')){const box=bar.parentElement;if(!seen(bar))continue;box.scrollTop=60;const top=bar.getBoundingClientRect().top-box.getBoundingClientRect().top;if(top<-2)out.push('menu tabel terpotong '+Math.round(-top)+' px saat digulir');
  const head=box.querySelector('thead');if(head&&seen(head)&&box.scrollTop>0&&head.getBoundingClientRect().top<bar.getBoundingClientRect().bottom-2)out.push('judul kolom tertutup menu tabel');box.scrollTop=0;}
 for(const table of main.querySelectorAll('table'))if(!table.dataset.grid)out.push('ada tabel tanpa fitur seperti Excel');
 return out;
};
async function checkSize(size){
 const page=await open(size);
 for(const route of routes){await page.goto(base+route);await page.locator('main h1, main h2').first().waitFor({timeout:10000}).catch(()=>note(size,route,'tidak terbuka'));await page.waitForTimeout(250);for(const p of await page.evaluate(measure))note(size,route,p);}
 if(size==='laptop')await tableFlow(page);
 await page.context().close();
}
/** Gerakan mouse dan papan ketik yang tidak bisa diuji tanpa browser sungguhan. */
async function tableFlow(page){
 const need=(ok,text)=>{if(!ok)note('laptop','/pelanggan',text);};
 await page.goto(base+'/pelanggan');const cells=page.locator('tbody tr[data-row-id]:nth-child(-n+3) td:nth-child(3)');await cells.first().waitFor();
 await cells.nth(0).hover();await page.mouse.down();await cells.nth(2).hover();await page.mouse.up();
 need(await page.locator('td[data-in-range]').count()===3,'menyeret mouse tidak memilih blok sel');need(await page.getByRole('dialog').count()===0,'menyeret membuka formulir');
 await cells.nth(0).dblclick();const input=cells.nth(0).locator('input');need(await input.count()===1,'klik dua kali tidak membuka isian di sel');
 if(await input.count()){await input.fill('QA Ubah Nama');await input.press('Enter');await cells.nth(0).getByText('QA Ubah Nama').waitFor({timeout:4000}).catch(()=>need(false,'Enter tidak menyimpan'));await page.waitForTimeout(150);need(await cells.nth(1).evaluate(td=>td.contains(document.activeElement)),'Enter tidak turun ke sel berikutnya');}
 await cells.nth(0).click({button:'right'});need(await page.getByRole('menu').count()===1,'klik kanan tidak membuka menu');await page.keyboard.press('Escape');
 const th=page.locator('thead th').nth(2),b=await th.boundingBox();await page.mouse.move(b.x+b.width-3,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width+77,b.y+b.height/2,{steps:4});await page.mouse.up();
 need(Math.abs((await th.boundingBox()).width-b.width-80)<12,'menarik tepi judul tidak mengubah lebar kolom');need(await page.getByRole('menu').count()===0,'menarik lebar kolom ikut membuka menu');
}
try{await Promise.all(Object.keys(sizes).map(checkSize));}catch(e){problems.push('skrip berhenti: '+e.message.slice(0,400));}finally{await browser.close();}
console.log(problems.length?problems.join('\n'):'LULUS '+routes.length+' halaman di laptop dan HP');process.exitCode=problems.length?1:0;
