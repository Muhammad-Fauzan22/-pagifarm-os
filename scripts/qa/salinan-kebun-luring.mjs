// Uji buka tanpa internet pada build mode server, memakai server tiruan dan data contoh. Pratinjau di port 5191.
// PW=<modul playwright> node scripts/qa/salinan-kebun-luring.mjs <data-contoh.json> <ref proyek>
import fs from 'node:fs';
const {chromium}=await import(process.env.PW).then(m=>m.default??m);
const [,,datafile,ref]=process.argv,data=JSON.parse(fs.readFileSync(datafile,'utf8')),me=data.staff.find(s=>s.role==='OWNER'),uid=me.id;
const user={id:uid,aud:'authenticated',role:'authenticated',email:'uji@example.test',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),exp=Math.floor(Date.now()/1000)+36000,key='sb-'+ref+'-auth-token';
const session={access_token:b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:uid,exp,role:'authenticated'})+'.tiruan',refresh_token:'tiruan',token_type:'bearer',expires_in:36000,expires_at:exp,user};
// Alamat server asli dibelokkan ke port mati, jadi tidak ada yang bisa sampai ke sana.
const b=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP *.supabase.co 127.0.0.1:9'],executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
let mode='baik',bad=0;const say=(n,ok,x='')=>{if(!ok)bad++;console.log((ok?'LULUS ':'GAGAL ')+n+(x?' | '+x:''));};
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'},base='http://127.0.0.1:5191';
const c=await b.newContext({viewport:{width:390,height:844}});
await c.route(u=>u.hostname.endsWith('supabase.co'),async r=>{const q=r.request(),u=new URL(q.url());if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
 const js=(s,o)=>r.fulfill({status:s,headers:cors,contentType:'application/json',body:JSON.stringify(o)});
 if(u.pathname.endsWith('/pagifarm-api'))return mode==='tolak'?js(401,{error:'Sesi tidak valid.'}):js(200,{user:me,version:7,snapshotAt:new Date().toISOString(),data});
 if(u.pathname.startsWith('/auth/v1/user'))return js(200,user);if(u.pathname.startsWith('/auth/v1/token'))return js(200,session);if(u.pathname.startsWith('/auth/v1/logout'))return r.fulfill({status:204,headers:cors});return js(200,[]);});
const p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message.slice(0,150)));
const text=()=>p.locator('body').innerText(),login=()=>p.getByText('Masuk ke PagiFarm OS').count();
const copy=()=>p.evaluate(()=>new Promise(res=>{const o=indexedDB.open('PagiFarmOS_SalinanKebun');o.onerror=()=>res(null);o.onsuccess=()=>{const d=o.result;if(!d.objectStoreNames.contains('copies')){d.close();return res(null);}const g=d.transaction('copies').objectStore('copies').get('salinan');g.onsuccess=()=>{d.close();res(g.result??null);};g.onerror=()=>{d.close();res(null);};};}));
const signIn=async()=>{await p.goto(base+'/login');await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key,JSON.stringify(session)]);await p.goto(base+'/');await p.getByText('Kerjakan sekarang').waitFor({timeout:15000});await p.waitForTimeout(700);};
await signIn();const s=await copy();
say('salinan tersimpan saat masuk',!!s,s?Object.entries(s.data).map(([k,v])=>k+':'+v.length).join(' '):'');
const raw=JSON.stringify(s??{}),secret=[...data.customers.map(x=>x.name),...data.customers.map(x=>x.phone),...data.staff.map(x=>x.email)].filter(x=>x&&String(x).length>4);
say('tanpa data pelanggan, uang, atau email',!!s&&!['customers','salesTransactions','payments','invoices','cashTransactions','auditLogs'].some(k=>k in s.data)&&!secret.some(x=>raw.includes(x))&&!/Idr"/.test(raw));
await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>1));await p.reload();await p.waitForTimeout(8000);
await c.setOffline(true);await p.goto(base+'/').catch(e=>errs.push('buka: '+e.message.slice(0,80)));await p.waitForTimeout(2500);
let t=await text();say('terbuka tanpa internet',/salinan data kebun/i.test(t)&&/monitoring/i.test(t),new URL(p.url()).pathname);
for(const r of ['/peta-kebun','/penanaman','/meja/area-b1']){await p.goto(base+r).catch(()=>{});await p.waitForTimeout(1500);t=await text();say(r+' tanpa internet',/salinan data kebun/i.test(t)&&!/Akses ditolak|tidak memiliki akses|gagal dimuat/i.test(t)&&!await login());}
for(const r of ['/pelanggan','/arus-kas']){await p.goto(base+r).catch(()=>{});await p.waitForTimeout(1200);t=await text();say(r+' tertutup tanpa internet',!data.customers.some(x=>t.includes(x.name)),t.replace(/\s+/g,' ').slice(-90));}
await c.setOffline(false);await p.goto(base+'/');await p.getByText('Kerjakan sekarang').waitFor({timeout:15000});say('kembali penuh saat internet ada',!/salinan data kebun/i.test(await text()));
const out=()=>p.locator('button:visible').filter({hasText:/^\s*Keluar/}).or(p.locator('button[aria-label="Keluar akun"]:visible')).first();if(!await out().count())await p.getByText('Lainnya',{exact:true}).last().click({timeout:4000});await out().click({timeout:5000});await p.waitForTimeout(2000);say('salinan terhapus saat keluar akun',await copy()===null&&await login()>0);
await p.locator('input').first().fill('uji@example.test');await p.locator('input[type=password]').first().fill('sandi-tiruan-uji');await p.getByRole('button',{name:/^Masuk/}).first().click();
const back=await p.getByText('Kerjakan sekarang').waitFor({timeout:12000}).then(()=>true,()=>false);say('masuk lagi lewat formulir setelah keluar',back,back?'':(await text()).replace(/\s+/g,' ').slice(0,200));await p.waitForTimeout(700);say('salinan tersimpan lagi',!!await copy());mode='tolak';await p.goto(base+'/');await p.waitForTimeout(3500);say('ditolak server: ke layar masuk dan salinan terhapus',await login()>0&&await copy()===null);
console.log('kesalahan',bad,errs.slice(0,5));await b.close();
