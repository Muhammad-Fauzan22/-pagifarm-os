import 'fake-indexeddb/auto';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import type {ReactElement} from 'react';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {AuditPage} from '@/features/audit/AuditPage';
import {DashboardPage} from '@/features/dashboard/DashboardPage';
import {FinancePage} from '@/features/finance/FinancePage';
import {ForecastingPage} from '@/features/forecasting/ForecastingPage';
import {HarvestingPage} from '@/features/harvesting/HarvestingPage';
import {MonitoringPage} from '@/features/monitoring/MonitoringPage';
import {NurseryPage} from '@/features/nursery/NurseryPage';
import {PackingPage} from '@/features/packing/PackingPage';
import {PlantingPage} from '@/features/planting/PlantingPage';
import {PurchasingPage} from '@/features/purchasing/PurchasingPage';
import {ReceivablesPage} from '@/features/receivables/ReceivablesPage';
import {ReportingPage} from '@/features/reporting/ReportingPage';
import {SalesPage} from '@/features/sales/SalesPage';

const {user}=vi.hoisted(()=>({user:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'}}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>({currentUser:user,can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'})}));
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}});
vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
vi.setConfig({testTimeout:90000});
afterEach(cleanup);
const show=(page:ReactElement)=>render(<MemoryRouter>{page}</MemoryRouter>);
const custom=(button:HTMLElement,start:string,end:string)=>{
 fireEvent.click(button);const box=within(screen.getByRole('dialog'));
 fireEvent.change(box.getByLabelText(/Dari tanggal/),{target:{value:start}});fireEvent.change(box.getByLabelText(/Sampai tanggal/),{target:{value:end}});
 fireEvent.click(box.getByRole('button',{name:'Terapkan'}));
};
const bodyRows=(name:string)=>[...screen.getByRole('toolbar',{name:'Menu tabel '+name}).closest('.pf-grid-bar')!.parentElement!.querySelectorAll('tbody tr[data-row-id]')].filter(r=>!(r as HTMLElement).hidden).length;

it.each<[string,ReactElement]>([['Persemaian',<NurseryPage/>],['Penanaman',<PlantingPage/>],['Panen',<HarvestingPage/>],['Pengemasan',<PackingPage/>],['Monitoring',<MonitoringPage/>],['Pembelian',<PurchasingPage/>],['Penjualan',<SalesPage/>],['Tagihan',<ReceivablesPage/>],['Riwayat pembayaran',<ReceivablesPage/>],['Prakiraan panen',<ForecastingPage/>],['Buku Arus Kas',<FinancePage view="cashflow"/>],['Riwayat aktivitas',<AuditPage/>]])('tabel %s menyaring menurut tanggalnya sendiri',async(name,page)=>{
 const awal=name==='Buku Arus Kas'?'Bulan ini':'Semua tanggal';
 show(page);if(name==='Riwayat pembayaran')fireEvent.click(await screen.findByRole('button',{name:'Riwayat pembayaran'}));const button=await screen.findByRole('button',{name:'Tanggal '+name+': '+awal});
 await waitFor(()=>expect(bodyRows(name)).toBeGreaterThan(0));const before=bodyRows(name);
 custom(button,'1990-01-01','1990-01-02');await waitFor(()=>expect(bodyRows(name)).toBe(0));
 // Pilihannya tetap ada saat kosong, jadi selalu bisa dikembalikan.
 fireEvent.click(screen.getByRole('button',{name:/^Tanggal .*: 1 Jan 1990/}));fireEvent.click(screen.getByRole('button',{name:awal}));
 await waitFor(()=>expect(bodyRows(name)).toBe(before));
});
it('kartu Panen dihitung dari baris pada tanggal yang dipilih',async()=>{
 show(<HarvestingPage/>);custom(await screen.findByRole('button',{name:/^Tanggal Panen/}),'1990-01-01','1990-01-02');
 await waitFor(()=>expect(screen.getByText('Total Panen Bruto').closest('div.grid')!.textContent).toMatch(/Bruto0(,0+)? kg/));
});
it('Dashboard: tiap grafik punya tanggal sendiri dan tidak ada filter bersama di atas',async()=>{
 show(<DashboardPage/>);await screen.findByRole('button',{name:/^Tanggal Ringkasan kebun/});expect(screen.queryByLabelText(/Dari tanggal/)).toBeNull();
 const more=screen.queryByRole('button',{name:/Tampilkan grafik/});if(more)fireEvent.click(more);
 const menus=await waitFor(()=>{const all=screen.getAllByRole('button',{name:/^Tanggal .*: /});expect(all.length).toBeGreaterThanOrEqual(10);return all;});
 custom(menus[0],'1990-01-01','1990-01-02');
 await waitFor(()=>expect(screen.getAllByRole('button',{name:/1 Jan 1990/})).toHaveLength(1));
});
it('Laporan: ringkasan, tiap grafik, dan unduhan punya tanggal sendiri',async()=>{
 show(<ReportingPage/>);const names=(await screen.findAllByRole('button',{name:/^Tanggal .*: /})).map(b=>b.getAttribute('aria-label'));
 expect(new Set(names).size).toBe(names.length);expect(names.length).toBeGreaterThanOrEqual(7);
});
it('menolak rentang terbalik dan menutup dengan Escape',async()=>{
 show(<SalesPage/>);const button=await screen.findByRole('button',{name:/^Tanggal Penjualan/});custom(button,'2026-12-10','2026-12-01');
 expect(screen.getByRole('alert').textContent).toMatch(/Tanggal awal/);fireEvent.keyDown(screen.getByRole('dialog'),{key:'Escape'});expect(screen.queryByRole('dialog')).toBeNull();expect(document.activeElement).toBe(button);
});
