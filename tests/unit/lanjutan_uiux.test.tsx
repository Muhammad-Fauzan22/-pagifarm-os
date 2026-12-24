import 'fake-indexeddb/auto';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {IncidentsPage} from '@/features/incidents/IncidentsPage';
import {TasksPage} from '@/features/tasks/TasksPage';
import {ReceivablesPage} from '@/features/receivables/ReceivablesPage';
import {FarmMapPage} from '@/features/farm-map/FarmMapPage';
import {ForecastingPage} from '@/features/forecasting/ForecastingPage';
import {FinancePage} from '@/features/finance/FinancePage';
import {CropsPage} from '@/features/crops/CropsPage';
import {GrowingAreasPage} from '@/features/growing-areas/GrowingAreasPage';
import {NurseryPage} from '@/features/nursery/NurseryPage';
import {PlantingPage} from '@/features/planting/PlantingPage';
import {PackingPage} from '@/features/packing/PackingPage';
import {InventoryPage} from '@/features/inventory/InventoryPage';
import {AuditPage} from '@/features/audit/AuditPage';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
const screenSize=vi.hoisted(()=>({phone:false}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.mock('@/components/ui/usePhone',()=>({usePhone:()=>screenSize.phone}));
vi.setConfig({testTimeout:30000});
beforeEach(async()=>{screenSize.phone=false;const d=generateDemoDataset() as unknown as Record<string,object[]>;for(const t of db.tables){await t.clear();if(Array.isArray(d[t.name]))await t.bulkPut(d[t.name]);}await db.staff.put({...(await db.staff.toArray())[0],id:'qa',isActive:true,role:'OWNER'});});
afterEach(()=>{cleanup();vi.clearAllMocks();});
const show=(page:JSX.Element)=>render(<MemoryRouter>{page}</MemoryRouter>);

describe('di HP',()=>{
 beforeEach(()=>{screenSize.phone=true;});
 it.each([['Meja tanam',<GrowingAreasPage/>],['Komoditas',<CropsPage/>],['Persemaian',<NurseryPage/>],['Penanaman',<PlantingPage/>],['Pengemasan',<PackingPage/>],['Prakiraan panen',<ForecastingPage/>],['Arus kas',<FinancePage view="cashflow"/>],['Persediaan',<InventoryPage/>],['Riwayat',<AuditPage/>]] as [string,JSX.Element][])('%s tampil sebagai kartu, bukan tabel yang digeser',async(_,page)=>{
  if(!await db.auditLogs.count())await db.auditLogs.add({id:'x',actorId:'qa',actorName:'QA',actorRole:'OWNER',action:'UPDATE_AREA',entityType:'areas',entityId:'a',details:'Uji',createdAt:new Date().toISOString()} as never);
  show(page);const list=(await screen.findAllByRole('list',{name:/^Kartu /}))[0];await waitFor(()=>expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0));expect(list.textContent).not.toMatch(/undefined|NaN|null/);
 });
 it('mengetuk meja di denah memunculkan ringkasannya, tanpa harus menggulir',async()=>{
  show(<FarmMapPage/>);fireEvent.click(await screen.findByRole('button',{name:/^Area A2,/}));const box=screen.getByRole('button',{name:'Tutup ringkasan'}).closest('[role=status]') as HTMLElement;
  expect(box.textContent).toContain('A2');expect(within(box).getByRole('button',{name:'Catat monitoring'})).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Tutup ringkasan'}));expect(screen.queryByRole('button',{name:'Tutup ringkasan'})).toBeNull();
 });
});
it('temuan ditutup cukup dengan memilih status dan menulis tindakannya',async()=>{
 const inc=(await db.incidents.toArray()).find(i=>i.status!=='SELESAI')!;await db.incidents.update(inc.id,{correctiveAction:''});
 show(<IncidentsPage/>);fireEvent.click(await screen.findByText(inc.title));const box=await screen.findByRole('dialog');
 fireEvent.click(within(box).getByRole('button',{name:'Selesai'}));fireEvent.change(within(box).getByLabelText(/sampai beres/),{target:{value:'Saringan dibersihkan'}});fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));
 await waitFor(async()=>expect(await db.incidents.get(inc.id)).toMatchObject({status:'SELESAI',title:inc.title,areaId:inc.areaId,verificationNotes:'Saringan dibersihkan',correctiveAction:'Saringan dibersihkan'}));
});
it('hapus tugas ada di menu titik tiga dan tetap meminta kepastian',async()=>{
 const t=(await db.tasks.toArray()).find(x=>x.status==='BELUM_DIKERJAKAN')!;show(<TasksPage/>);fireEvent.click(await screen.findByRole('button',{name:'Menu '+t.taskCode}));fireEvent.click(screen.getByRole('menuitem',{name:/Hapus/}));
 expect(await screen.findByRole('dialog')).toBeTruthy();expect(await db.tasks.get(t.id)).toBeTruthy();
});
it('kartu lewat jatuh tempo menyaring tagihan tanpa mengubah jumlah lainnya',async()=>{
 show(<ReceivablesPage/>);const late=await screen.findByRole('button',{name:/Lewat jatuh tempo/}),table=()=>document.querySelector('table')!.querySelectorAll('tbody tr[data-row-id]').length,all=table(),n=parseInt(within(late).getByText(/^\d+ faktur$/).textContent!),whole=screen.getByText('Belum dibayar').closest('div')!.parentElement!.textContent;
 fireEvent.click(late);await waitFor(()=>expect(table()).toBe(n));expect(n).toBeLessThan(all);expect(screen.getByText('Belum dibayar').closest('div')!.parentElement!.textContent).toBe(whole);fireEvent.click(late);await waitFor(()=>expect(table()).toBe(all));
});
it('warna di denah bisa ditekan untuk menyaring meja',async()=>{
 show(<FarmMapPage/>);const group=await screen.findByRole('group',{name:'Saring keadaan meja'}),chip=within(group).getAllByRole('button')[0],n=Number(/(\d+)$/.exec(chip.textContent!)![1]),open=()=>[...document.querySelectorAll('button[data-map-id][aria-label^="Area "]:not(:disabled)')].length;
 fireEvent.click(chip);await waitFor(()=>expect(open()).toBe(n));fireEvent.click(within(group).getByRole('button',{name:'Tampilkan semua'}));await waitFor(()=>expect(open()).toBeGreaterThan(n));
});
it('laporan temuan tidak menebak mejanya sendiri',async()=>{
 const before=await db.incidents.count();show(<IncidentsPage/>);fireEvent.click(await screen.findByRole('button',{name:/Laporkan Temuan/}));const box=await screen.findByRole('dialog');
 fireEvent.change(within(box).getByLabelText('Judul Temuan'),{target:{value:'Daun menguning'}});fireEvent.change(within(box).getByLabelText('Deskripsi'),{target:{value:'Di ujung meja'}});fireEvent.submit(box.querySelector('form')!);
 expect(await within(box).findByText('Area wajib dipilih')).toBeTruthy();expect(await db.incidents.count()).toBe(before);
});
it('tanggal semai tetap kosong sampai diisi, dan bisa diisi sekali tekan',async()=>{
 show(<NurseryPage/>);fireEvent.click(await screen.findByRole('button',{name:'Tambah Semai'}));const date=screen.getByLabelText('Tanggal Semai');expect(date).toHaveValue('');fireEvent.click(screen.getByRole('button',{name:'Isi hari ini'}));expect(date).not.toHaveValue('');
});
