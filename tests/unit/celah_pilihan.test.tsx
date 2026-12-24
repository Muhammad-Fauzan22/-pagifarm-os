import 'fake-indexeddb/auto';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import type {ReactElement} from 'react';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {FarmMapPage} from '@/features/farm-map/FarmMapPage';
import {FinancePage} from '@/features/finance/FinancePage';
import {HarvestingPage} from '@/features/harvesting/HarvestingPage';
import {MonitoringPage} from '@/features/monitoring/MonitoringPage';
import {PackingPage} from '@/features/packing/PackingPage';
import {PlantingPage} from '@/features/planting/PlantingPage';
import {TasksPage} from '@/features/tasks/TasksPage';
import {rangeFromUrl,withRange} from '@/domain/dateRange';
import {currentShift} from '@/utils/format';

const {user,notify}=vi.hoisted(()=>({notify:vi.fn(),user:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'}}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>({currentUser:user,can:()=>true,notify,isOnline:true,dataMode:'demo'})}));
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}});
vi.setConfig({testTimeout:30000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
afterEach(()=>{cleanup();vi.clearAllMocks();window.history.replaceState(null,'','/');});
const show=(page:ReactElement,url='/')=>render(<MemoryRouter initialEntries={[url]}>{page}</MemoryRouter>);
const select=(label:RegExp|string)=>screen.getByLabelText<HTMLSelectElement>(label);

it('tautan membawa periode yang sama',()=>{
 const r={start:'2026-12-01',end:'2026-12-05'};expect(withRange('/a',r)).toBe('/a?dari=2026-12-01&sampai=2026-12-05');expect(rangeFromUrl('?dari=2026-12-01&sampai=2026-12-05')).toEqual(r);expect(rangeFromUrl('?dari=2026-12-05&sampai=2026-12-01')).toBeNull();
});
it('shift mengikuti jam WIB',()=>{expect(currentShift(new Date('2026-12-24T01:00:00Z'))).toBe('PAGI');expect(currentShift(new Date('2026-12-24T08:00:00Z'))).toBe('SORE');expect(currentShift(new Date('2026-12-23T17:30:00Z'))).toBe('PAGI');});
it('tugas dari peta wajib punya petugas dan menyimpan jam tenggat',async()=>{
 show(<FarmMapPage/>);const areas=await db.areas.toArray(),a=areas.find(x=>!x.isArchived&&x.verificationStatus==='verified')!;
 fireEvent.change(await screen.findByPlaceholderText(/Cari/),{target:{value:a.code}});fireEvent.submit(screen.getByPlaceholderText(/Cari/).closest('form')!);
 fireEvent.click(await screen.findByRole('button',{name:/Jadwalkan Tugas|Tugas/}));
 const who=await waitFor(()=>select(/^Petugas/));expect(who.value).toBe('');const before=await db.tasks.count();
 fireEvent.submit(who.closest('form')!);await waitFor(()=>expect(notify).toHaveBeenCalledWith(expect.stringMatching(/Pilih petugas/),'error'));expect(await db.tasks.count()).toBe(before);
 fireEvent.change(who,{target:{value:who.options[1].value}});fireEvent.change(screen.getByLabelText(/^Jam WIB/),{target:{value:'14:30'}});fireEvent.submit(who.closest('form')!);
 await waitFor(async()=>expect((await db.tasks.toArray()).some(t=>t.dueTime==='14:30'&&t.assignedToId===who.options[1].value&&t.areaId===a.id)).toBe(true));
});
it('Catat Transaksi mengikuti halaman dan kategorinya dipilih dari daftar',async()=>{
 show(<FinancePage view="expense"/>);fireEvent.click(await screen.findByRole('button',{name:/Catat Transaksi/}));
 expect(select(/^Jenis Transaksi/).value).toBe('PENGELUARAN');expect(select(/^Kategori/).tagName).toBe('SELECT');
 fireEvent.change(select(/^Kategori/),{target:{value:'+'}});expect(screen.getByLabelText<HTMLInputElement>(/^Nama kategori baru/).value).toBe('');
 cleanup();show(<FinancePage view="income"/>);fireEvent.click(await screen.findByRole('button',{name:/Catat Transaksi/}));expect(select(/^Jenis Transaksi/).value).toBe('PEMASUKAN');
});
it('pengemasan hanya menawarkan panen yang masih bersisa, terbaru di atas',async()=>{
 const packed=(await db.packingBatches.toArray()),left=(await db.harvestRecords.toArray()).map(h=>({h,left:h.saleableWeightGrams-packed.filter(b=>b.harvestRecordId===h.id).reduce((n,b)=>n+b.packedWeightGrams+b.lossWeightGrams,0)})).filter(x=>x.left>0);
 show(<PackingPage/>);fireEvent.click(await screen.findByRole('button',{name:/Tambah Batch Kemas/}));
 const ids=[...select(/^Sumber Hasil Panen/).options].map(o=>o.value).filter(Boolean);expect(new Set(ids)).toEqual(new Set(left.map(x=>x.h.id)));
 const dates=ids.map(id=>left.find(x=>x.h.id===id)!.h.harvestDate);expect(dates).toEqual(dates.slice().sort().reverse());
});
it('monitoring baru memakai meja yang sedang dipilih',async()=>{
 show(<MonitoringPage/>);const filter=await waitFor(()=>select(/^Area/)),id=filter.options[4].value;fireEvent.change(filter,{target:{value:id}});
 fireEvent.click(screen.getByRole('button',{name:/Catat Monitoring/}));const dialog=await screen.findByRole('dialog');
 expect([...dialog.querySelectorAll('select')].some(s=>s.value===id)).toBe(true);
});
it('panen dari peta membawa tanaman di meja itu',async()=>{
 const cycles=(await db.plantingCycles.toArray()).filter(c=>!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL'),one=cycles.find(c=>cycles.filter(x=>x.areaId===c.areaId).length===1)!;
 show(<HarvestingPage/>,'/realisasi-panen?action=new&area='+one.areaId);await waitFor(()=>expect(select(/^Siklus Tanam/).value).toBe(one.id));
});
it('mencari siklus yang sudah selesai memberi tahu ada di status lain',async()=>{
 const c=(await db.plantingCycles.toArray())[0];await db.plantingCycles.update(c.id,{status:'SELESAI',batchCode:'UJI-SELESAI'});
 show(<PlantingPage/>);fireEvent.change(await screen.findByRole('searchbox'),{target:{value:'UJI-SELESAI'}});
 fireEvent.click(await screen.findByRole('button',{name:/1 hasil .* ada di status lain/}));await screen.findAllByText('UJI-SELESAI');
});
it('Tugas dibuka pada yang belum selesai dan mengikuti periode dari tautan',async()=>{
 window.history.replaceState(null,'','/tugas?dari=1990-01-01&sampai=1990-01-02');show(<TasksPage/>);await screen.findByText(/Tidak ada tugas/);
 cleanup();window.history.replaceState(null,'','/tugas');show(<TasksPage/>);const open=(await db.tasks.toArray()).filter(t=>t.status!=='SELESAI'&&t.status!=='DIBATALKAN');
 await waitFor(()=>expect(screen.getAllByRole('button',{name:'Tandai selesai'})).toHaveLength(open.length));
});
