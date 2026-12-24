import 'fake-indexeddb/auto';
import {afterEach,beforeAll,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import type {UserRole} from '@/types/entities';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {hasPermission,type Permission} from '@/domain/policies';
import {ROUTE_PERMISSIONS} from '@/app/router/routePermissions';
import {AppLayout} from '@/app/layouts/AppLayout';
import {DashboardPage} from '@/features/dashboard/DashboardPage';
import {SalesPage} from '@/features/sales/SalesPage';
import {BookingPanel} from '@/features/training/BookingPanel';
import {addCalendarDays,getJakartaToday} from '@/utils/format';

const state=vi.hoisted(()=>({role:'OWNER',notify:vi.fn(),user:{id:'qa',fullName:'QA',isActive:true,role:'OWNER',username:'qa'}}));
vi.mock('@/app/providers/AppContext',()=>{const can=(p:Permission)=>hasPermission(state.role as UserRole,p);return {useApp:()=>({currentUser:Object.assign(state.user,{role:state.role}),can,notify:state.notify,isOnline:true,dataMode:'supabase',logout:vi.fn()})};});
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}});
vi.setConfig({testTimeout:30000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
beforeEach(()=>{state.role='OWNER';});afterEach(()=>{cleanup();vi.clearAllMocks();});
const allowed=(role:string,to:string)=>{const need=ROUTE_PERMISSIONS[to.split(/[?#]/)[0]];return !need||hasPermission(role as UserRole,need);};

it.each([['OWNER',['Kebun','Tugas']],['OPERATOR',['Kebun','Tugas']],['FINANCE',['Arus Kas','Penjualan']],['MARKETING',['Penjualan','Piutang']]])('menu bawah %s hanya halaman yang boleh dibuka',async(role,names)=>{
 state.role=role;render(<MemoryRouter><AppLayout/></MemoryRouter>);const nav=await screen.findByRole('navigation',{name:'Navigasi bawah'});
 expect(within(nav).getAllByRole('link').map(a=>a.textContent)).toEqual(['Beranda',...names]);
 for(const a of screen.getAllByRole('link'))expect(allowed(role,a.getAttribute('href')!)).toBe(true);
});
it.each(['OPERATOR','FINANCE','MARKETING','MANAGER'])('Dashboard %s tidak menautkan halaman yang tertutup',async role=>{
 state.role=role;render(<MemoryRouter><DashboardPage/></MemoryRouter>);await screen.findByRole('heading',{name:'Hari ini'},{timeout:15000});
 const links=screen.getAllByRole('link').map(a=>a.getAttribute('href')!);for(const to of links)expect(allowed(role,to),role+' '+to).toBe(true);
 expect(screen.queryByRole('button',{name:/^Tugas Belum Selesai/})!==null).toBe(allowed(role,'/tugas'));
});
it('pesanan baru hanya menampilkan isian wajib, sisanya terlipat',async()=>{
 render(<MemoryRouter initialEntries={['/penjualan?action=new']}><SalesPage/></MemoryRouter>);const dialog=await screen.findByRole('dialog');const more=dialog.querySelector('details')!;
 expect(more.open).toBe(false);const main=[...dialog.querySelectorAll('input,select,textarea')].filter(e=>!more.contains(e));expect(main.length).toBeLessThanOrEqual(6);
 fireEvent.invalid(more.querySelector('input')!);await waitFor(()=>expect(more.open).toBe(true));
});
it('booking mengisi tenggat dari tanggal kegiatan dan menyimpan',async()=>{
 const c=(await db.customers.toArray()).find(x=>x.isActive)!,today=getJakartaToday(),day=addCalendarDays(today,30);
 render(<MemoryRouter><BookingPanel/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:'Booking baru'}));const dialog=await screen.findByRole('dialog'),more=dialog.querySelector('details')!;
 expect([...dialog.querySelectorAll('input,select,textarea')].filter(e=>!more.contains(e)).length).toBeLessThanOrEqual(7);
 const set=(name:RegExp,value:string)=>fireEvent.change(within(dialog).getByLabelText(name),{target:{value}});
 await within(dialog).findByRole('option',{name:c.name});set(/^Instansi/,c.id);set(/^Nama kegiatan/,'Uji booking');set(/^Tanggal kegiatan/,addCalendarDays(today,3));set(/^Tanggal kegiatan/,day);set(/^Peserta/,'10');set(/^Tarif per/,'50000');
 fireEvent.submit(dialog.querySelector('form')!);await waitFor(async()=>expect((await db.trainingEvents.toArray()).some(e=>e.title==='Uji booking')).toBe(true));
 expect((await db.trainingEvents.toArray()).find(e=>e.title==='Uji booking')!.booking).toMatchObject({eventDate:day,dpDueDate:addCalendarDays(day,-7),dueDate:day,priceIdr:50000,participants:10});
});
