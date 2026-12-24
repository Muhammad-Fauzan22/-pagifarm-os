import 'fake-indexeddb/auto';
import {afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter,Route,Routes,useLocation} from 'react-router-dom';
import type {AgendaEvent,CropVariety,MonitoringLog,PlantingCycle,UserRole} from '@/types/entities';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {hasPermission,type Permission} from '@/domain/policies';
import {ROUTE_PERMISSIONS} from '@/app/router/routePermissions';
import {agendaText,checkAgenda,movedReminder,parseAgendaText} from '@/domain/agenda';
import {searchEntries} from '@/domain/globalSearch';
import {DEFAULT_PAGE_GUIDES,guideKeyFor} from '@/domain/pageGuides';
import {cropsOnArea,lastReading,limitState,limitsText,sharedLimits} from '@/domain/waterLimits';
import {todayWork} from '@/domain/todayWork';
import {AppLayout} from '@/app/layouts/AppLayout';
import {NAV_GROUPS} from '@/app/layouts/navigation';
import {dataEntries} from '@/features/search/searchData';
import {DashboardCalendarWidget} from '@/features/dashboard/DashboardCalendarWidget';
import {SafeLimits} from '@/features/monitoring/SafeLimits';
import {MonitoringMeasurementFields} from '@/features/monitoring/MonitoringMeasurementFields';
import {emptyMeasurementForm} from '@/domain/monitoringMeasurements';
import {getJakartaToday} from '@/utils/format';

const state=vi.hoisted(()=>({role:'OWNER',notify:vi.fn(),user:{id:'qa',fullName:'QA',isActive:true,role:'OWNER',username:'qa'}}));
vi.mock('@/app/providers/AppContext',()=>{const can=(p:Permission)=>hasPermission(state.role as UserRole,p);return {useApp:()=>({currentUser:Object.assign(state.user,{role:state.role}),can,notify:state.notify,isOnline:true,dataMode:'demo',logout:vi.fn()})};});
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}});
vi.setConfig({testTimeout:30000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
beforeEach(()=>{state.role='OWNER';});afterEach(()=>{cleanup();vi.clearAllMocks();});
const today=getJakartaToday();

describe('agenda',()=>{
 it('membaca jam di depan judul',()=>{
  expect(parseAgendaText(' 8.00  cek filter ')).toEqual({time:'08:00',title:'cek filter'});expect(parseAgendaText('pukul 13:30 WIB rapat')).toEqual({time:'13:30',title:'rapat'});
  for(const t of ['cek 08.00 filter','25.00 salah','8 bibit','12.500 benih'])expect(parseAgendaText(t)).toEqual({title:t});
  expect(parseAgendaText(agendaText({title:'cek',time:'07:05'}))).toEqual({time:'07:05',title:'cek'});
 });
 it('pengingat bergeser bersama agenda dan dilepas bila sudah lewat',()=>{
  const e={id:'a',title:'x',date:'2026-12-27',category:'KEBUN',creatorId:'qa',reminderAt:'2026-12-26T16:42:00.000Z'} as AgendaEvent,now=Date.parse('2026-12-24T10:00:00Z');
  expect(movedReminder(e,'2026-12-28',undefined,now)).toBe('2026-12-27T16:42:00.000Z');expect(movedReminder(e,'2026-12-24',undefined,now)).toBeUndefined();
  expect(()=>checkAgenda({title:' ',date:'2026-12-27',category:'KEBUN'})).toThrow('judul');expect(()=>checkAgenda({title:'x',date:'2026-12-27',category:'KEBUN',reminderAt:'2026-12-28T10:00:00.000Z'},now)).toThrow('Pengingat');
 });
 it('klik dua kali pada kotak tanggal menambah, lalu mengubah tanpa menggandakan',async()=>{
  await db.agendaEvents.clear();const {container}=render(<MemoryRouter><DashboardCalendarWidget/></MemoryRouter>);
  const box=container.querySelector(`[data-day="${today}"]`)!;fireEvent.doubleClick(box);
  const input=await within(box as HTMLElement).findByRole('textbox');fireEvent.change(input,{target:{value:'23.59 cek filter'}});fireEvent.keyDown(input,{key:'Enter'});fireEvent.blur(input);
  await waitFor(async()=>expect((await db.agendaEvents.toArray()).map(e=>[e.title,e.time,e.date,e.category])).toEqual([['cek filter','23:59',today,'KEBUN']]));
  fireEvent.doubleClick(await within(box as HTMLElement).findByText('23.59 cek filter'));
  const edit=await within(box as HTMLElement).findByDisplayValue('23.59 cek filter');fireEvent.change(edit,{target:{value:'cek pompa'}});fireEvent.blur(edit);
  await waitFor(async()=>expect((await db.agendaEvents.toArray()).filter(e=>!e.cancelledAt).map(e=>[e.title,e.time])).toEqual([['cek pompa',undefined]]));
  fireEvent.doubleClick(await within(box as HTMLElement).findByText('cek pompa'));const undo=await within(box as HTMLElement).findByDisplayValue('cek pompa');
  fireEvent.change(undo,{target:{value:'salah'}});fireEvent.keyDown(undo,{key:'Escape'});fireEvent.blur(undo);await new Promise(r=>setTimeout(r,50));
  expect((await db.agendaEvents.toArray()).filter(e=>!e.cancelledAt).map(e=>e.title)).toEqual(['cek pompa']);
 });
 it('agenda orang lain tidak bisa diubah tanpa izin',async()=>{
  state.role='OPERATOR';await db.agendaEvents.clear();await db.agendaEvents.add({id:'o',title:'Milik kebun',date:today,category:'KEBUN',creatorId:'lain'});
  const {container}=render(<MemoryRouter><DashboardCalendarWidget/></MemoryRouter>);const box=container.querySelector<HTMLElement>(`[data-day="${today}"]`)!;
  fireEvent.doubleClick(await within(box).findByText('Milik kebun'));expect(within(box).getByRole('textbox',{name:/^Agenda baru/})).toHaveValue('');
  const list=screen.getAllByText('Milik kebun').find(x=>!box.contains(x))!;fireEvent.doubleClick(list);expect(state.notify).toHaveBeenCalledWith(expect.stringContaining('hanya bisa diubah'),'error');
 });
});

describe('batas aman',()=>{
 const crop=(id:string,v:Partial<CropVariety>)=>({id,varietyName:id,...v}) as CropVariety,cycle=(id:string,cropVarietyId:string,status='TUMBUH')=>({id,areaId:'a',cropVarietyId,status}) as unknown as PlantingCycle;
 it('memakai irisan batas semua sayuran yang masih tumbuh',()=>{
  const crops=[crop('selada',{phMin:5.5,phMax:6.5}),crop('kale',{phMin:6,phMax:7,ppmMax:1500}),crop('lama',{phMin:1,phMax:2})];
  const here=cropsOnArea('a',[cycle('1','selada'),cycle('2','kale'),cycle('3','lama','SELESAI')],crops);expect(here.map(c=>c.id)).toEqual(['selada','kale']);
  const l=sharedLimits(here);expect(l).toEqual({ph:{min:6,max:6.5},ppm:{min:null,max:1500}});expect(limitsText(l.ph,'ph')).toBe('6,0 sampai 6,5');expect(limitsText(l.ppm,'ppm')).toBe('paling tinggi 1.500');
  expect(sharedLimits([crop('x',{phMin:5,phMax:5.5}),crop('y',{phMin:6,phMax:7})]).ph).toEqual({min:null,max:null});
  expect([5.9,6.2,6.6].map(v=>limitState(v,l.ph))).toEqual(['rendah','aman','tinggi']);expect(limitState(6,{min:null,max:null})).toBeNull();
 });
 it('angka terakhir melewati catatan kosong dan tanggal sesudahnya',()=>{
  const log=(inspectionDate:string,shift:string,v:object)=>({areaId:'a',inspectionDate,shift,inspectionTime:'07:00',measurementVersion:2,...v}) as unknown as MonitoringLog;
  const last=lastReading([log('2026-12-20','PAGI',{phAfter:6}),log('2026-12-20','SORE',{phBefore:6.4}),log('2026-12-21','PAGI',{}),log('2026-12-25','PAGI',{phAfter:9})],'a','2026-12-22');expect([last?.ph,last?.log.shift]).toEqual([6.4,'SORE']);
 });
 it('batas bisa diubah di tempat dan yang terbalik ditolak',async()=>{
  const c=(await db.crops.toArray())[0];render(<SafeLimits crops={[c]}/>);fireEvent.click(screen.getByRole('button',{name:/batas aman/}));
  const set=(n:string,v:string)=>fireEvent.change(screen.getByLabelText(n),{target:{value:v}});set('pH terendah','7');set('pH tertinggi','6,5');fireEvent.click(screen.getByRole('button',{name:'Simpan batas'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('di bawah pH tertinggi');set('pH terendah','5,75');fireEvent.click(screen.getByRole('button',{name:'Simpan batas'}));
  await waitFor(async()=>expect(await db.crops.get(c.id)).toMatchObject({phMin:5.75,phMax:6.5}));
 });
 it('formulir memberi tahu tanpa menghalangi',()=>{
  render(<MonitoringMeasurementFields value={{...emptyMeasurementForm(),phBefore:'7,2'}} onChange={()=>{}} guide={{last:null,limits:{ph:{min:5.5,max:6.5},ppm:{min:null,max:null}}}}/>);
  expect(screen.getByText('Di atas batas aman (5,5 sampai 6,5)')).toBeInTheDocument();expect(screen.getByText('Aman 5,5 sampai 6,5')).toBeInTheDocument();
 });
 it('Operator tidak melihat tombol ubah batas',async()=>{state.role='OPERATOR';render(<SafeLimits crops={[(await db.crops.toArray())[0]]}/>);expect(screen.queryByRole('button')).toBeNull();});
});

describe('kerjakan sekarang',()=>{
 it('mendesak di atas, tugas orang lain dan halaman tertutup tidak ikut',()=>{
  const task=(id:string,assignedToId:string,dueDate:string)=>({id,title:id,assignedToId,dueDate,status:'BELUM_DIKERJAKAN'}) as never;
  const items=todayWork({today:'2026-12-24',shift:'PAGI',userId:'qa',allTasks:false,alerts:[{id:'alert-low-stock',severity:'warning',title:'stok',detail:'',linkPath:'/persediaan',category:''},{id:'alert-overdue-tasks',severity:'warning',title:'dobel',detail:'',linkPath:'/tugas',category:''}],
   areas:[{id:'a',code:'A1',occupiedHoles:3},{id:'b',code:'A2',occupiedHoles:0}] as never,logs:[],cycles:[],orders:[],customers:[],agenda:[],tasks:[task('telat','qa','2026-12-23'),task('lain','x','2026-12-23'),task('besok','qa','2026-12-25')]},to=>!to.startsWith('/persediaan'),Date.parse('2026-12-24T03:00:00Z'));
  expect(items.map(i=>[i.id,i.tone])).toEqual([['task-telat','danger'],['monitoring','warning']]);expect(items[1].to).toBe('/monitoring?action=new&area=a');
 });
});

describe('pencarian',()=>{
 it('semua kata harus cocok, judul yang tepat didahulukan',()=>{
  const e=(id:string,title:string,words='')=>({id,kind:'K',title,words,to:'/'}),rows=[e('1','Toko Kedai Sayur'),e('2','Kedai Kopi','0812-3456-7890'),e('3','Lain')];
  expect(searchEntries(rows,'kedai')[0].items.map(i=>i.id)).toEqual(['2','1']);expect(searchEntries(rows,'kopi kedai')[0].items.map(i=>i.id)).toEqual(['2']);expect(searchEntries(rows,'+62 812 3456')[0].items.map(i=>i.id)).toEqual(['2']);expect(searchEntries(rows,'  ')).toEqual([]);
 });
 it.each(['OWNER','MANAGER','OPERATOR','FINANCE','MARKETING'])('hasil untuk %s hanya halaman yang boleh dibuka',async role=>{
  const rows=await dataEntries(p=>hasPermission(role as UserRole,p),{...state.user,role} as never);expect(rows.length).toBeGreaterThan(0);
  for(const r of rows){const need=ROUTE_PERMISSIONS[r.to.split(/[?#]/)[0]];expect(!need||hasPermission(role as UserRole,need),r.kind).toBe(true);}
 });
 it('Ctrl K membuka pencarian dan Enter menuju hasilnya',async()=>{
  const Where=()=><p data-testid="di">{useLocation().pathname+useLocation().search}</p>;
  render(<MemoryRouter><Routes><Route element={<AppLayout/>}><Route path="*" element={<Where/>}/></Route></Routes></MemoryRouter>);
  fireEvent.keyDown(document,{key:'k',ctrlKey:true});const input=await screen.findByRole('combobox',{name:'Cari menu atau data'});
  fireEvent.change(input,{target:{value:'tagihan'}});expect(await screen.findByRole('option',{name:/^Piutang/})).toHaveAttribute('aria-selected','true');fireEvent.keyDown(input,{key:'Enter'});
  await waitFor(()=>expect(screen.getByTestId('di').textContent).toBe('/piutang'));expect(screen.queryByRole('combobox',{name:'Cari menu atau data'})).toBeNull();
  const c=(await db.customers.toArray()).find(x=>x.isActive)!;fireEvent.click(screen.getByRole('button',{name:'Cari di seluruh aplikasi'}));fireEvent.change(await screen.findByRole('combobox',{name:'Cari menu atau data'}),{target:{value:c.name}});
  const hits=await screen.findByRole('group',{name:'Pelanggan'});fireEvent.click(within(hits).getAllByRole('option')[0]);await waitFor(()=>expect(screen.getByTestId('di').textContent).toBe('/pelanggan?cari='+encodeURIComponent(c.name)));
 });
});

it('setiap menu punya panduannya sendiri',()=>{
 for(const i of NAV_GROUPS.flatMap(g=>g.items)){const key=guideKeyFor(i.to);expect(DEFAULT_PAGE_GUIDES[key],i.to).toBeDefined();if(i.to!=='/')expect(key).not.toBe('dashboard');}
 expect(guideKeyFor('/meja/abc')).toBe('meja');expect(guideKeyFor('/penjualan/')).toBe('penjualan');
});
