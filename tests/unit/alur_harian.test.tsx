import 'fake-indexeddb/auto';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import type {ReactElement} from 'react';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {SalesPage} from '@/features/sales/SalesPage';
import {ReceivablesPage} from '@/features/receivables/ReceivablesPage';
import {createInvoicePdf} from '@/services/reporting/printInvoice';
import {getJakartaToday} from '@/utils/format';

const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
beforeAll(async()=>{
 const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}
 const s=(await db.settings.toCollection().first())!,bank=(await db.financialAccounts.toArray()).find(a=>a.type==='REKENING_BANK'&&a.isActive)!;await db.settings.update(s.id,{paymentMapping:{TRANSFER_BANK:bank.id}});
 await db.inventoryItems.put({...(await db.inventoryItems.toArray())[0],id:'stok-uji',name:'Stok uji',category:'HASIL_PANEN',unit:'kg',currentStock:10,openingBalance:10,isActive:true});
});
vi.setConfig({testTimeout:40000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
afterEach(()=>{cleanup();vi.clearAllMocks();vi.unstubAllGlobals();vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});});
const show=(page:ReactElement)=>render(<MemoryRouter>{page}</MemoryRouter>),today=getJakartaToday();
const set=(box:HTMLElement,name:RegExp,value:string)=>fireEvent.change(within(box).getByLabelText(name),{target:{value}});
async function order(kg:string){
 const before=new Set((await db.salesOrders.toArray()).map(o=>o.id)),customer=(await db.customers.toArray()).find(c=>c.isActive)!,crop=(await db.crops.toArray()).find(c=>c.isActive)!;
 fireEvent.click(await screen.findByRole('button',{name:'Buat Pesanan'}));const box=await screen.findByRole('dialog');
 set(box,/^Pelanggan/,customer.id);set(box,/^Komoditas/,crop.id);set(box,/^Satuan jual/,'kg');set(box,/^Berat \(kg\)/,kg);set(box,/^Harga per kg/,'20000');set(box,/^Rencana Pengiriman/,today);set(box,/^Item stok untuk/,'stok-uji');
 fireEvent.submit(box.querySelector('form')!);await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull(),{timeout:8000});
 return (await db.salesOrders.toArray()).find(o=>!before.has(o.id))!;
}
it('pesanan, kirim, bayar lunas: stok dan kas berubah tepat satu kali',async()=>{
 show(<SalesPage/>);const o=await order('2.5');expect(o.totalIdr).toBe(50000);
 const cash=await db.cashTransactions.count(),row=(await screen.findByText(o.orderCode)).closest('tr')!;expect((await db.inventoryItems.get('stok-uji'))!.currentStock).toBe(10);
 fireEvent.click(within(row).getByRole('button',{name:'Catat Pengiriman'}));let box=await screen.findByRole('dialog');
 expect(within(box).getByLabelText<HTMLInputElement>(/^Berat dikirim/).value).toBe('2.5');expect(within(box).getByLabelText<HTMLInputElement>(/^Tanggal Pengiriman/).value).toBe(today);
 fireEvent.submit(box.querySelector('form')!);await waitFor(async()=>expect((await db.salesOrders.get(o.id))!.inventoryDispatched).toBe(true));
 expect((await db.inventoryItems.get('stok-uji'))!.currentStock).toBe(7.5);expect(await db.cashTransactions.count()).toBe(cash);
 cleanup();show(<ReceivablesPage/>);const inv=(await db.invoices.toArray()).find(i=>i.salesOrderId===o.id)!;
 fireEvent.click((await screen.findAllByRole('button',{name:'Menu '+inv.invoiceNumber}))[0]);fireEvent.click(await screen.findByRole('menuitem',{name:/Catat pembayaran/}));
 box=await screen.findByRole('dialog');fireEvent.click(within(box).getByRole('button',{name:'Isi sebesar sisa tagihan'}));fireEvent.submit(box.querySelector('form')!);
 await waitFor(async()=>expect((await db.salesOrders.get(o.id))!.paymentStatus).toBe('LUNAS'));
 expect(await db.cashTransactions.count()).toBe(cash+1);
 expect((await db.invoices.get(inv.id))!.paidAmountIdr).toBe(50000);
});
it('hapus banyak pesanan sekaligus dan pesanan yang sudah dikirim dilewati',async()=>{
 show(<SalesPage/>);const a=await order('1'),b=await order('1.5'),sent=(await db.salesOrders.toArray()).find(o=>o.inventoryDispatched)!;
 for(const o of [a,b,sent])fireEvent.click(await screen.findByRole('checkbox',{name:'Pilih '+o.orderCode}));
 fireEvent.click(within(screen.getByRole('toolbar',{name:'Aksi baris terpilih'})).getByRole('button',{name:'Hapus'}));const box=await screen.findByRole('dialog');
 const reason=within(box).queryByRole('textbox');if(reason)fireEvent.change(reason,{target:{value:'Uji hapus banyak'}});
 fireEvent.click(within(box).getByRole('button',{name:/^Ya, hapus/}));
 await waitFor(async()=>expect((await db.salesOrders.bulkGet([a.id,b.id])).map(o=>o!.orderStatus)).toEqual(['DIBATALKAN','DIBATALKAN']),{timeout:8000});
 expect((await db.salesOrders.get(sent.id))!.orderStatus).toBe(sent.orderStatus);
});
it('di HP pesanan tampil sebagai kartu, dan bisa dikembalikan ke tabel',async()=>{
 vi.stubGlobal('matchMedia',(q:string)=>({matches:q.includes('639px'),addEventListener(){},removeEventListener(){}}));
 show(<SalesPage/>);const list=await screen.findByRole('list',{name:'Kartu Penjualan'}),o=(await db.salesOrders.toArray()).find(x=>x.orderStatus!=='DIBATALKAN')!;expect(list.textContent).toContain(o.orderCode);
 fireEvent.click(await screen.findByRole('button',{name:/^Menu tabel Penjualan/}));fireEvent.click(await screen.findByRole('menuitem',{name:'Lihat'}));fireEvent.click(await screen.findByRole('menuitemcheckbox',{name:/Tampilkan sebagai tabel/}));await waitFor(()=>expect(screen.queryByRole('list',{name:'Kartu Penjualan'})).toBeNull());
});
it('invoice menjadi berkas PDF untuk dibagikan',async()=>{
 const invoice=(await db.invoices.toArray()).find(i=>!i.trainingEventId)!,file=await createInvoicePdf({invoice,customer:await db.customers.get(invoice.customerId),orders:await db.salesOrders.toArray()});
 expect(file.type).toBe('application/pdf');expect(file.name).toContain(invoice.invoiceNumber);expect(file.size).toBeGreaterThan(1000);
});
