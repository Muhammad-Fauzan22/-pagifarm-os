import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {z} from 'zod';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {recordSalesReturnTx,reverseSalesReturnTx} from '@/repositories/local/salesReturnEngine';
import {returnValue} from '@/domain/salesReturns';
import {checkRequest} from '@/domain/purchaseRequests';
import {dueSubscriptions,subscriptionOrderId,weekdayOf} from '@/domain/subscriptions';
import {RequestsPanel} from '@/features/purchasing/RequestsPanel';
import {ReturnDialog} from '@/features/sales/ReturnDialog';
import type {InventoryItem,Invoice,SalesOrder,StaffProfile} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:((_:string)=>true) as (p:string)=>boolean,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.setConfig({testTimeout:60000});
const actor=app.currentUser as StaffProfile,today=getJakartaToday(),uid=()=>crypto.randomUUID();
const order={id:'o',orderCode:'PJL-1',recordingVersion:2,customerId:'c',orderDate:'2026-12-01',deliveryDate:'2026-12-02',items:[{cropVarietyId:'s',productName:'Selada',quantityKg:3,quantityGrams:3000,priceBasis:'kg',unitPriceIdr:10000,subtotalIdr:30000,inventoryItemId:'i'}],discountIdr:3000,deliveryFeeIdr:5000,totalIdr:32000,orderStatus:'DIKIRIM',paymentStatus:'BELUM_DIBAYAR',inventoryDispatched:true,dispatchEntries:[{id:'d',deliveryDate:'2026-12-02',actorId:'qa',signature:'',items:[{lineIndex:0,inventoryItemId:'i',quantityGrams:3000}]}]} as unknown as SalesOrder;
const invoice={id:'v',invoiceNumber:'INV-1',salesOrderId:'o',customerId:'c',originalAmountIdr:32000,paidAmountIdr:0,creditAmountIdr:0,invoiceDate:'2026-12-01',dueDate:'2026-12-08'} as Invoice;
beforeEach(async()=>{for(const t of db.tables)await t.clear();await db.staff.add(actor);await db.settings.add(generateDemoDataset().settings as never);await db.salesOrders.add(order);await db.invoices.add(invoice);await db.inventoryItems.add({id:'i',name:'Selada',unit:'kg',category:'HASIL_PANEN',openingBalance:1,currentStock:1,isActive:true} as InventoryItem);});
afterEach(()=>{cleanup();vi.clearAllMocks();app.can=()=>true;});
const input=(o:object={})=>({requestId:uid(),salesOrderId:'o',returnDate:today,reason:'Kualitas tidak sesuai',restock:true,credit:true,items:[{lineIndex:0,quantityGrams:1000}],...o});
const state=async()=>{const [i,v,o]=[await db.inventoryItems.get('i'),await db.invoices.get('v'),await db.salesOrders.get('o')];return [i!.currentStock,v!.creditAmountIdr,o!.paymentStatus];};
it('retur menambah stok dan memotong tagihan satu kali, dan bisa dibatalkan utuh',async()=>{
 const v=input();await recordSalesReturnTx(v,actor);await recordSalesReturnTx(v,actor);expect(await state()).toEqual([2,9000,'BELUM_DIBAYAR']);
 await expect(recordSalesReturnTx(input({items:[{lineIndex:0,quantityGrams:2001}]}),actor)).rejects.toThrow(/melebihi/);expect(returnValue(order,[{lineIndex:0,quantityGrams:3000}])).toBe(27000);
 await reverseSalesReturnTx({salesOrderId:'o',returnId:v.requestId,reason:'Salah catat'},actor);await reverseSalesReturnTx({salesOrderId:'o',returnId:v.requestId,reason:'Salah catat'},actor);expect(await state()).toEqual([1,0,'BELUM_DIBAYAR']);
 await recordSalesReturnTx(input({restock:false}),actor);expect((await state())[0]).toBe(1);
});
it('tagihan yang hampir lunas tidak menjadi minus, dan gagal berarti tidak ada yang berubah',async()=>{
 await db.invoices.update('v',{paidAmountIdr:30000});await expect(recordSalesReturnTx(input(),actor)).rejects.toThrow(/Matikan potong tagihan/);expect(await state()).toEqual([1,0,'BELUM_DIBAYAR']);expect(await db.inventoryMovements.count()).toBe(0);
 await recordSalesReturnTx(input({credit:false}),actor);expect((await state()).slice(0,2)).toEqual([2,0]);await expect(recordSalesReturnTx(input(),{...actor,role:'OPERATOR'})).rejects.toThrow(/Akses/);
});
it('formulir retur mengisi jumlah per barang dan menampilkan nilainya',async()=>{
 render(<ReturnDialog order={order} outstandingIdr={32000} onClose={vi.fn()}/>);const box=screen.getByRole('dialog');fireEvent.change(within(box).getByLabelText(/Selada \(kg\)/),{target:{value:'0.5'}});expect(within(box).getByText(/Nilai retur Rp\s?4\.500/)).toBeTruthy();
 fireEvent.click(within(box).getByRole('button',{name:'Salah kirim'}));fireEvent.submit(box.querySelector('form')!);await waitFor(()=>expect(app.notify).toHaveBeenCalled());expect(await state()).toEqual([1,4500,'BELUM_DIBAYAR']);
});
it('langganan muncul sekali tiap pekan sampai pesanannya dibuat',()=>{
 const row={id:'0b8f5f2e-7c1d-4e7a-9a53-1f2e3d4c5b6a',values:{orderId:'o',weekday:3,startDate:'2026-12-01',note:''},updatedAt:''};expect(weekdayOf('2026-12-24')).toBe(4);
 const [due]=dueSubscriptions([row],[order],'2026-12-24');expect(due).toMatchObject({deliveryDate:'2026-12-30',requestId:subscriptionOrderId(row.id,'2026-12-30')});expect(z.uuid().safeParse(due.requestId).success).toBe(true);
 expect(dueSubscriptions([row],[order,{...order,id:due.requestId}],'2026-12-24')).toEqual([]);expect(dueSubscriptions([{...row,values:{...row.values,startDate:'2027-02-01'}}],[order],'2026-12-24')).toEqual([]);
});
it('anggota tim meminta, hanya pengurus pembelian yang memutuskan',async()=>{
 const v={date:today,item:'Net pot',qty:5,unit:'pcs',reason:'',status:'Menunggu',by:'a',decision:''},old={id:'1',values:v,updatedAt:'x'},a={id:'a',canDecide:false};
 expect(()=>checkRequest(undefined,v,a)).not.toThrow();expect(()=>checkRequest(old,{...v,status:'Disetujui'},a)).toThrow(/Persetujuan/);expect(()=>checkRequest(old,{...v,qty:6},{id:'b',canDecide:false})).toThrow(/orang lain/);expect(()=>checkRequest({...old,values:{...v,status:'Disetujui'}},null,a)).toThrow();expect(()=>checkRequest(old,{...v,status:'Disetujui'},{id:'m',canDecide:true})).not.toThrow();
 app.can=(p:string)=>p!=='purchasing.manage';render(<RequestsPanel/>);fireEvent.click(await screen.findByRole('button',{name:/Minta Barang/}));const box=await screen.findByRole('dialog');fireEvent.change(within(box).getByLabelText(/^Barang/),{target:{value:'Net pot'}});fireEvent.change(within(box).getByLabelText(/^Jumlah/),{target:{value:'5'}});fireEvent.submit(box.querySelector('form')!);
 await screen.findByText('1 menunggu persetujuan');expect(screen.queryByRole('button',{name:'Setujui'})).toBeNull();cleanup();app.can=()=>true;render(<RequestsPanel/>);fireEvent.contextMenu(within(await screen.findByRole('table')).getByText('Net pot'));fireEvent.click(await screen.findByRole('menuitem',{name:'Setujui'}));await screen.findByText('Tidak ada yang menunggu');
});
