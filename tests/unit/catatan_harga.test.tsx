import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {db} from '@/repositories/local/db';
import {NotesPage} from '@/features/notes/NotesPage';
import {PricesPage} from '@/features/prices/PricesPage';
import {SalesPage} from '@/features/sales/SalesPage';
import {NotificationsPage} from '@/features/notifications/NotificationsPage';
import {listPrices,priceKey,priceOn,priceRows,rememberPrices} from '@/domain/priceBook';
import {asChecklist,toggleLine,workTotals} from '@/domain/notebook';
import {checkWorkrow,parseWorkrow,visibleWorktables,type WorkRow,type WorkValues,type Worktables,type WorktableKey} from '@/domain/worktables';
import awal from '@/features/website/isi/awal.json';
import {CONTENT_PICKS} from '@/features/website/isi/pilihanKonten';
import {checkedUntilNow,dataUpdates} from '@/domain/dataUpdates';
import {addCalendarDays,getJakartaToday} from '@/utils/format';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.setConfig({testTimeout:60000});
const at='2026-01-01T00:00:00.000Z',today=getJakartaToday(),day=(n:number)=>addCalendarDays(today,n),uuid=()=>crypto.randomUUID();
const row=(values:WorkValues,updatedAt=at):WorkRow=>({id:uuid(),values,updatedAt});
const price=(date:string,priceIdr:number,o:object={},stamp=at)=>row({date,kind:'sayur',ref:'c1',name:'Pakcoy',unit:'kg',priceIdr,note:'',by:'qa',...o},stamp);
const note=(o:object={})=>row({date:today,title:'Tanya ayah',body:'',color:'putih',pinned:0,shared:0,by:'qa',...o});
const work=(from:string,to:string,days:number,o:object={})=>row({date:from,until:to,worker:'Pak Asep',days,job:'rangka',by:'qa',...o});
const as=(id:string,role='OPERATOR',perms:string[]=[])=>({id,isOwner:role==='OWNER',can:(p:string)=>role==='OWNER'||perms.includes(p)});
const check=(t:Worktables,group:WorktableKey,values:WorkValues|null,who:ReturnType<typeof as>,old?:WorkRow)=>checkWorkrow(t,parseWorkrow({group,id:old?.id??uuid(),expectedUpdatedAt:old?.updatedAt??null,values:values??{},archive:!values}),who as never,today);
const tables=async()=>(await db.settings.toCollection().first())!.worktables!;
beforeEach(async()=>{localStorage.clear();for(const t of db.tables)await t.clear();await db.staff.add(app.currentUser as never);await db.settings.add({id:'s',updatedAt:at,worktables:{}} as never);
 await db.crops.bulkAdd([{id:'c1',varietyName:'Pakcoy',cropName:'Pakcoy',isActive:true,verificationStatus:'verified'},{id:'c2',varietyName:'Selada',cropName:'Selada',isActive:true,verificationStatus:'verified'}] as never);
 await db.customers.add({id:'p1',name:'Kafe Pagi',isActive:true,paymentTermsDays:7,phone:'08'} as never);});
afterEach(()=>{cleanup();vi.clearAllMocks();});

it('harga lama tetap terbaca pada tanggalnya, dan harga baru berlaku sejak tanggalnya',()=>{
 const book=priceRows({prices:[price('2026-01-10',20000),price('2027-01-10',26000),price('',15000),price('2026-01-10',21000,{},'2026-02-01T00:00:00.000Z'),price('2026-01-10',6000,{unit:'pack 250 g'})]}),key=priceKey('sayur','c1','Pakcoy','kg');
 expect(['2025-06-01','2026-01-10','2027-01-09','2027-01-10','2030-01-01'].map(d=>priceOn(book,key,d)?.priceIdr)).toEqual([15000,21000,21000,26000,26000]);
 expect(listPrices(book,'c1','2027-02-01').map(p=>[p.unit,p.priceIdr])).toEqual([['kg',26000],['pack 250 g',6000]]);
});
it('harga paket dan tarif yang berubah dicatat sendiri bersama harga sebelumnya, tanpa baris ganda',()=>{
 const pkg=(priceIdr:number)=>({id:'k1',name:'Private',basis:'peserta',priceIdr,active:true}),state=(p:number,t:number,worktables:Worktables={})=>({settings:[{id:'s',trainingPackages:[pkg(p)],worktables}],customers:[{id:'p1',name:'Kafe',isActive:true,tariffs:[{cropVarietyId:'c1',basis:'kg',packWeightGrams:null,unitPriceIdr:t}]}],crops:[{id:'c1',varietyName:'Pakcoy'}]}) as never;
 const keep=(a:unknown,b:unknown)=>rememberPrices(a as never,b as never,'qa','2026-12-25',at,uuid) as {settings:{worktables:Worktables}[]};
 expect(keep(state(100,20),state(100,20)).settings[0].worktables.prices).toBeUndefined();
 const one=keep(state(100,20),state(150,20)).settings[0].worktables;expect(one.prices!.map(r=>[r.values.date,r.values.priceIdr])).toEqual([['2026-12-25',150],['',100]]);
 const two=keep(state(150,20,one),state(150,25,one)).settings[0].worktables;expect(two.prices).toHaveLength(4);expect(two.prices![0].values).toMatchObject({kind:'pelanggan',priceIdr:25,name:'Kafe · Pakcoy'});
 const three=keep(state(150,25,two),state(175,25,two)).settings[0].worktables;expect(three.prices).toHaveLength(5);
});
it('harga lama dikunci selain untuk Pemilik, dan catatan pribadi tidak terlihat siapa pun selain penulisnya',()=>{
 const old=price('2026-01-10',20000),t={prices:[old]};
 expect(()=>check(t,'prices',{...old.values,priceIdr:1000},as('qa'),old)).toThrow('dikunci');expect(()=>check(t,'prices',null,as('qa'),old)).toThrow('dikunci');expect(()=>check(t,'prices',{...old.values,priceIdr:1000},as('qa','OWNER'),old)).not.toThrow();
 expect(()=>check({},'prices',{...old.values,by:'lain'},as('qa'))).toThrow('pencatat');expect(()=>check({},'prices',{...old.values,priceIdr:0},as('qa'))).toThrow('lebih dari nol');
 const mine=note(),team=note({shared:1}),notes={notes:[mine,team]},see=(id?:string)=>visibleWorktables(notes,()=>true,id).notes!.length;
 expect([see('qa'),see('bos'),see()]).toEqual([2,1,1]);expect(()=>check(notes,'notes',{...mine.values,title:'x'},as('bos','OWNER'),mine)).toThrow('milik orang lain');
 expect(()=>check(notes,'notes',{...team.values,body:'tambah'},as('lain'),team)).not.toThrow();expect(()=>check(notes,'notes',{...team.values,shared:0},as('lain'),team)).toThrow('penulisnya');expect(()=>check(notes,'notes',null,as('lain'),team)).toThrow('menghapus');
 expect(()=>check({},'notes',{...mine.values,title:' ',body:''},as('qa'))).toThrow('kosong');expect(()=>check({},'checks',{date:today,key:'meja',by:'qa'},as('qa'))).toThrow('Akses');
 expect(toggleLine('[ ] a\n[x] b',1)).toBe('[ ] a\n[ ] b');expect(asChecklist('a\nb')).toBe('[ ] a\n[ ] b');expect(asChecklist('[ ] a\n[x] b')).toBe('a\nb');
});
it('hari kerja tidak bisa tercatat dua kali, dan totalnya benar',()=>{
 const t={workdays:[work('2026-12-01','2026-12-10',8),work('2026-12-12','2026-12-12',.5)]},add=(o:object)=>()=>check(t,'workdays',{...work('2026-12-15','2026-12-15',1).values,...o},as('qa'));
 expect(add({})).not.toThrow();expect(add({date:'2026-12-12',until:'2026-12-12',days:.5,worker:' pak  asep '})).not.toThrow();expect(add({date:'2026-12-12',until:'2026-12-12'})).toThrow('sudah dicatat');expect(add({date:'2026-12-10',until:'2026-12-11',days:1})).toThrow('sudah dicatat');expect(add({date:'2026-12-10',until:'2026-12-11',days:1,worker:'Budi'})).not.toThrow();
 expect(add({days:2})).toThrow('tidak lebih dari');expect(add({days:.7})).toThrow();expect(add({date:day(1),until:day(1)})).toThrow('belum terjadi');expect(()=>check(t,'workdays',null,as('lain'),t.workdays[0])).toThrow('pencatatnya');expect(()=>check(t,'workdays',null,as('lain','MANAGER',['tasks.manage']),t.workdays[0])).not.toThrow();
 expect(workTotals([...t.workdays,work('2026-12-03','2026-12-03',1,{worker:'Budi'})]).map(x=>[x.worker,x.days,x.last])).toEqual([['Pak Asep',8.5,'2026-12-12'],['Budi',1,'2026-12-03']]);
});
it('halaman Catatan: tulis, centang, lalu catat hari kerja dan baca totalnya',async()=>{
 render(<MemoryRouter initialEntries={['/catatan']}><NotesPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'Daftar centang'}));let box=await screen.findByRole('dialog');
 fireEvent.change(within(box).getByLabelText(/^Judul/),{target:{value:'Belanja'}});fireEvent.change(within(box).getByLabelText('Isi'),{target:{value:'[ ] paku\n[ ] kawat\n[ ] '}});fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));
 fireEvent.click(await screen.findByRole('checkbox',{name:'paku'}));await waitFor(async()=>expect((await tables()).notes![0].values).toMatchObject({body:'[x] paku\n[ ] kawat',shared:0,by:'qa'}));cleanup();
 render(<MemoryRouter initialEntries={['/catatan?bagian=hari-kerja']}><NotesPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'Catat hari kerja'}));box=await screen.findByRole('dialog');
 fireEvent.change(within(box).getByLabelText('Nama pekerja'),{target:{value:'Pak Asep'}});fireEvent.change(within(box).getByLabelText('Dari'),{target:{value:day(-10)}});fireEvent.change(within(box).getByLabelText('Sampai'),{target:{value:day(-1)}});
 expect((within(box).getByLabelText('Jumlah hari') as HTMLInputElement).value).toBe('10');fireEvent.change(within(box).getByLabelText('Jumlah hari'),{target:{value:'8'}});fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));
 expect(await screen.findByText('Pak Asep: 8 hari')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Pak Asep setengah hari ini'}));expect(await screen.findByText('Pak Asep: 8,5 hari')).toBeTruthy();expect(screen.getByText('Hari ini sudah dicatat')).toBeTruthy();
});
it('harga yang dicatat dipakai saat membuat pesanan, dan tarif pelanggan tetap diutamakan',async()=>{
 render(<MemoryRouter><PricesPage/></MemoryRouter>);fireEvent.click((await screen.findAllByRole('button',{name:'Harga baru'}))[0]);const box=await screen.findByRole('dialog');
 fireEvent.change(within(box).getByLabelText('Sayuran'),{target:{value:'c1'}});fireEvent.change(within(box).getByLabelText('Harga (Rp)'),{target:{value:'24000'}});fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));
 await waitFor(async()=>expect((await tables()).prices![0].values).toMatchObject({date:today,ref:'c1',unit:'kg',priceIdr:24000}));cleanup();
 await db.customers.add({id:'p2',name:'Resto',isActive:true,paymentTermsDays:7,tariffs:[{cropVarietyId:'c1',basis:'pack',packWeightGrams:200,unitPriceIdr:7000}]} as never);
 const order=async(customer:string)=>{render(<MemoryRouter initialEntries={['/penjualan?action=new']}><SalesPage/></MemoryRouter>);const f=await screen.findByRole('dialog');fireEvent.change(within(f).getByLabelText('Pelanggan'),{target:{value:customer}});fireEvent.change(within(f).getByLabelText('Komoditas'),{target:{value:'c1'}});await waitFor(()=>expect((within(f).getByLabelText(/^Harga per/) as HTMLInputElement).value).not.toBe(''));const v=(within(f).getByLabelText(/^Harga per/) as HTMLInputElement).value;cleanup();return v;};
 expect(await order('p1')).toBe('24.000');expect(await order('p2')).toBe('7.000');
});
it('daftar yang perlu diperbarui berkurang setelah diisi atau ditandai sudah dicek, dan mengikuti hak akses',async()=>{
 const base={settings:{id:'s',worktables:{prices:[price(day(-200),20000)]}},crops:await db.crops.toArray(),customers:[],areas:[],items:[],today,pricesReady:true} as never,keys=(perms?:string[])=>dataUpdates(base,p=>!perms||perms.includes(p)).map(u=>u.key);
 expect(keys()).toEqual(expect.arrayContaining(['harga-sayur','harga-lama','paket-pelatihan','batas-air','skala-ppm','foto-website','harga-website']));expect(keys(['crops.manage'])).toEqual(['batas-air']);expect(keys([])).toEqual([]);
 render(<MemoryRouter initialEntries={['/notifikasi?bagian=perbarui']}><NotificationsPage/></MemoryRouter>);const list=await screen.findByRole('list',{name:'Data yang perlu diperbarui'}),n=within(list).getAllByRole('listitem').length;
 fireEvent.click(within(list).getByRole('button',{name:'Sudah dicek: Ganti foto produk di website'}));await waitFor(()=>expect(within(screen.getByRole('list',{name:'Data yang perlu diperbarui'})).getAllByRole('listitem')).toHaveLength(n-1));expect(screen.queryByText('Ganti foto produk di website')).toBeNull();
});
it('setiap konten pilihan punya kunci sah, dan membuka bagian Website Manager yang ada',()=>{
 expect(new Set(CONTENT_PICKS.map(p=>p.key)).size).toBe(CONTENT_PICKS.length);
 for(const p of CONTENT_PICKS){expect(()=>check({},'checks',{date:today,key:p.key,by:'qa'},as('qa','OWNER'))).not.toThrow();const q=new URLSearchParams(p.to.split('?')[1]);expect(['Halaman','Produk','Pelatihan','Panduan']).toContain(q.get('bagian'));if(q.has('halaman'))expect(Object.keys(awal.pages)).toContain(q.get('halaman'));}
});
it('konten yang dipilihkan ditinjau sekali, dan hanya oleh yang mengurus website',()=>{
 const pick={key:'konten-foto-pakcoy',title:'Tinjau foto Pakcoy',detail:'',to:'/website'} as const,d={settings:{id:'s'},crops:[],customers:[],areas:[],items:[],today,pricesReady:true,picks:[pick]} as never;
 expect(dataUpdates(d,p=>p==='cms.manage')[0]).toMatchObject({...pick,action:'Ganti'});expect(dataUpdates(d,()=>false)).toEqual([]);
 const values={date:today,key:pick.key,by:'qa'};expect(()=>check({},'checks',values,as('qa','MANAGER',['cms.manage']))).not.toThrow();expect(()=>check({},'checks',values,as('qa'))).toThrow('Akses');expect(()=>check({},'checks',{...values,key:'konten-<x>'},as('qa','OWNER'))).toThrow('tidak dikenal');expect(()=>check({},'checks',{...values,key:'toString'},as('qa','OWNER'))).toThrow('tidak dikenal');
 expect([...checkedUntilNow([row({...values,date:day(-400)}),row({...values,key:'meja',date:day(-400)})],today)]).toEqual([pick.key]);
});
