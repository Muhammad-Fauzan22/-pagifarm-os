import 'fake-indexeddb/auto';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {calculateOutstandingReceivable} from '@/domain/calculations';
import {SalesPage} from '@/features/sales/SalesPage';
import {ReceivablesPage} from '@/features/receivables/ReceivablesPage';
import {PurchasingPage} from '@/features/purchasing/PurchasingPage';
import {InventoryPage} from '@/features/inventory/InventoryPage';
import {MonitoringRecapPanel} from '@/features/monitoring/MonitoringRecapPanel';
import {MonitoringAnalyticsPanel} from '@/features/monitoring/MonitoringAnalyticsPanel';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
const screenSize=vi.hoisted(()=>({phone:false}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.mock('@/components/ui/usePhone',()=>({usePhone:()=>screenSize.phone}));
vi.setConfig({testTimeout:30000});
beforeEach(async()=>{screenSize.phone=false;const d=generateDemoDataset() as unknown as Record<string,object[]>;for(const t of db.tables){await t.clear();if(Array.isArray(d[t.name]))await t.bulkPut(d[t.name]);}await db.staff.put({...(await db.staff.toArray())[0],id:'qa',isActive:true,role:'OWNER'});});
afterEach(()=>{cleanup();vi.clearAllMocks();});

const show=(page:JSX.Element,at='/')=>render(<MemoryRouter initialEntries={[at]}>{page}</MemoryRouter>);
const unpaid=async()=>(await db.invoices.toArray()).find(i=>!i.billingCancelled&&!i.supersededByInvoiceId&&calculateOutstandingReceivable(i)>0)!;

it('tautan bayar membuka formulir pembayaran invoice yang dimaksud',async()=>{
 const inv=await unpaid();show(<ReceivablesPage/>,'/piutang?bayar='+inv.id);
 expect(within(await screen.findByRole('dialog')).getByText(new RegExp('Catat Pembayaran '+inv.invoiceNumber))).toBeTruthy();
});
it('tautan bayar untuk invoice lunas tidak membuka formulir',async()=>{
 const inv=(await db.invoices.toArray()).find(i=>calculateOutstandingReceivable(i)<=0)!;show(<ReceivablesPage/>,'/piutang?bayar='+inv.id);
 await screen.findByRole('group',{name:'Bagian piutang'});expect(screen.queryByRole('dialog')).toBeNull();
});
it('hasil pencarian invoice dibuka di daftar semua invoice',async()=>{
 show(<ReceivablesPage/>,'/piutang?cari=INV');expect(await screen.findByRole('button',{name:'Semua invoice'})).toHaveAttribute('aria-pressed','true');expect(await screen.findByRole('toolbar',{name:'Menu tabel Semua invoice'})).toBeTruthy();
});
it('penerimaan barang bisa diisi sekaligus, tetapi tidak menyimpan sendiri',async()=>{
 const p=(await db.purchases.toArray())[0];await db.purchases.update(p.id,{recordingVersion:2,inventoryReceived:false,receivedDate:undefined,receiptEntries:[],cancelledAt:undefined} as never);
 show(<PurchasingPage/>);fireEvent.click((await screen.findAllByRole('button',{name:'Terima Barang'}))[0]);const box=await screen.findByRole('dialog');
 expect(within(box).getByLabelText(/Tanggal Terima Aktual/)).toHaveValue('');fireEvent.click(within(box).getByRole('button',{name:/Semua sisa barang sudah diterima/}));
 expect(within(box).getByLabelText(new RegExp('Terima '+p.items[0].itemName.slice(0,8)))).toHaveDisplayValue(String(p.items[0].quantity));expect((await db.purchases.get(p.id))!.inventoryReceived).toBe(false);
});
it('grafik tampil sebelum batas aman, dan langkahnya terbuka dari tautan',async()=>{
 const a=(await db.monitoringLogs.toArray())[0].areaId;show(<MonitoringAnalyticsPanel initialArea={a}/>,'/monitoring#langkah');
 const chart=await screen.findByRole('heading',{name:/^pH sebelum/}),fold=await screen.findByText('Batas aman dan langkah saat di luar batas');
 expect(chart.compareDocumentPosition(fold)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();expect(fold.closest('details')!.open).toBe(true);
});
describe('di HP',()=>{
 beforeEach(()=>{screenSize.phone=true;});
 it('menu tabel cukup satu tombol, dan pencarian langsung terlihat',async()=>{
  show(<InventoryPage/>);const open=await screen.findByRole('button',{name:/^Menu tabel .*edit, urutkan, unduh/});const bar=open.closest('[role=toolbar]') as HTMLElement;
  expect(within(bar).getByRole('searchbox')).toBeTruthy();expect(within(bar).queryByRole('button',{name:'Unduh'})).toBeNull();
  fireEvent.click(open);fireEvent.click(await screen.findByRole('menuitem',{name:'Unduh'}));expect(await screen.findByRole('menuitem',{name:/Excel/})).toBeTruthy();
 });
 it('daftar panjang ditampilkan bertahap',async()=>{
  const o=(await db.salesOrders.toArray())[0];await db.salesOrders.bulkPut(Array.from({length:30},(_,i)=>({...o,id:'uji'+i,orderCode:'UJI-'+i})));
  show(<SalesPage/>);const list=await screen.findByRole('list',{name:'Kartu Penjualan'}),n=()=>within(list).getAllByRole('checkbox').length;expect(n()).toBe(15);
  fireEvent.click(within(list).getByRole('button',{name:/Tampilkan lebih banyak/}));expect(n()).toBeGreaterThan(30);
 });
 it('pesanan yang sudah dikirim dan belum lunas punya tombol catat pembayaran',async()=>{
  const inv=(await db.invoices.toArray()).find(i=>i.salesOrderId&&!i.billingCancelled&&!i.supersededByInvoiceId&&calculateOutstandingReceivable(i)>0)!;await db.salesOrders.update(inv.salesOrderId!,{inventoryDispatched:true,orderStatus:'DIKIRIM',orderDate:'2099-01-01'} as never);
  show(<SalesPage/>);await waitFor(()=>expect(screen.getAllByRole('link',{name:'Catat pembayaran'}).some(a=>a.getAttribute('href')==='/piutang?bayar='+inv.id)).toBe(true));
 });
 it('rekap semua meja tampil sebagai kartu',async()=>{
  show(<MonitoringRecapPanel areaFilter="" onOpen={()=>{}}/>);const list=await screen.findByRole('list',{name:/^Kartu Rekap/});await waitFor(()=>expect(list.textContent).toMatch(/Meja .*pH/));expect(list.textContent).not.toMatch(/undefined|NaN/);
 });
});
