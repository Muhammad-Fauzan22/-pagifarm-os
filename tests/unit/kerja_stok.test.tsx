import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {db} from '@/repositories/local/db';
import {recordInventoryMovementTx} from '@/repositories/local/engine';
import {InventoryPage} from '@/features/inventory/InventoryPage';
import {activeMovements,cancelBlocked,cancelKey,lastUse,stockQuantity} from '@/domain/stockWork';
import type {InventoryItem,InventoryMovement} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.setConfig({testTimeout:60000});
const at='2026-12-01T00:00:00.000Z',item=(o:object)=>({id:'a',sku:'A',name:'AB Mix A',category:'NUTRISI_A',unit:'liter',openingBalance:10,currentStock:10,minStock:1,storageLocation:'',purchasePriceIdr:0,isActive:true,createdAt:at,updatedAt:at,...o}) as InventoryItem;
beforeEach(async()=>{for(const t of db.tables)await t.clear();await db.staff.add(app.currentUser as never);await db.inventoryItems.bulkAdd([item({}),item({id:'b',sku:'B',name:'Rockwool',category:'ROCKWOOL',unit:'slab',openingBalance:5,currentStock:5}),item({id:'c',sku:'C',name:'Benih baru',category:'BENIH',unit:'gram',openingBalance:0,currentStock:0,stockInitializationPending:true})]);});
afterEach(()=>{cleanup();vi.clearAllMocks();});
const page=async()=>{render(<MemoryRouter><InventoryPage/></MemoryRouter>);await screen.findByRole('button',{name:/Catat Pemakaian/});},stock=async(id:string)=>(await db.inventoryItems.get(id))!.currentStock;
const fill=(box:HTMLElement,n:number,id:string,q:string)=>{fireEvent.change(within(box).getByLabelText(new RegExp('^Barang '+n)),{target:{value:id}});fireEvent.change(within(box).getAllByLabelText(/^Jumlah/)[n-1],{target:{value:q}});};
it('satu pemakaian memotong stok beberapa barang satu kali, lalu bisa dibatalkan',async()=>{
 await page();fireEvent.click(screen.getByRole('button',{name:/Catat Pemakaian/}));const box=await screen.findByRole('dialog');expect(within(box).getByText(/1 barang belum muncul/)).toBeTruthy();
 fill(box,1,'a','2.5');fireEvent.click(within(box).getByRole('button',{name:/Barang lain/}));fill(box,2,'b','2');fireEvent.click(within(box).getByRole('button',{name:'Semua meja'}));fireEvent.submit(box.querySelector('form')!);
 await waitFor(()=>expect(app.notify).toHaveBeenCalledWith('Stok 2 barang diperbarui.'));expect([await stock('a'),await stock('b')]).toEqual([7.5,3]);
 expect((await db.inventoryMovements.toArray()).map(m=>[m.type,m.notes])).toEqual([['OPERATIONAL_USE','Semua meja'],['OPERATIONAL_USE','Semua meja']]);
 fireEvent.click(screen.getByRole('button',{name:'Riwayat Stok'}));expect((await screen.findAllByText('Dipakai')).length).toBeGreaterThan(0);
 const m=(await db.inventoryMovements.where('itemId').equals('a').first())!,back={itemId:'a',movementDate:m.movementDate,type:'STOCK_ADJUSTMENT' as const,direction:'IN' as const,quantity:m.quantity,idempotencyKey:cancelKey(m.id)};
 await recordInventoryMovementTx(back,app.currentUser as never);await recordInventoryMovementTx(back,app.currentUser as never);expect(await stock('a')).toBe(10);await waitFor(()=>expect(activeMovements([m])).toHaveLength(1));expect(activeMovements(await db.inventoryMovements.toArray())).toHaveLength(1);
});
it('stok kurang ditolak sebelum ada yang tersimpan, dan barang rusak wajib ada sebabnya',async()=>{
 await page();fireEvent.click(screen.getByRole('button',{name:/Catat Pemakaian/}));const box=await screen.findByRole('dialog');fill(box,1,'a','1');fireEvent.click(within(box).getByRole('button',{name:/Barang lain/}));fill(box,2,'b','9');fireEvent.submit(box.querySelector('form')!);
 await within(box).findByText(/Stok Rockwool tinggal 5 slab/);expect(await db.inventoryMovements.count()).toBe(0);
 fill(box,2,'b','1');fireEvent.click(within(box).getByRole('button',{name:'Rusak atau hilang'}));fireEvent.submit(box.querySelector('form')!);await within(box).findByText(/Penyebab wajib diisi/);
 fireEvent.click(within(box).getByRole('button',{name:'Kedaluwarsa'}));fireEvent.submit(box.querySelector('form')!);await waitFor(()=>expect(app.notify).toHaveBeenCalled());expect((await db.inventoryMovements.toArray()).every(m=>m.type==='DISPOSAL'&&m.notes==='Kedaluwarsa')).toBe(true);
});
it('hitung stok hanya mengubah kotak yang diisi dan mencatat selisihnya',async()=>{
 await page();fireEvent.click(screen.getByRole('button',{name:/Hitung Stok/}));const box=await screen.findByRole('dialog');
 fireEvent.change(within(box).getByLabelText('Jumlah AB Mix A'),{target:{value:'8'}});expect(within(box).getByText(/Kurang 2 liter/)).toBeTruthy();fireEvent.change(within(box).getByLabelText('Jumlah Benih baru'),{target:{value:'0'}});
 fireEvent.submit(box.querySelector('form')!);await waitFor(()=>expect(app.notify).toHaveBeenCalledWith('Hitungan 2 barang tersimpan.'));
 expect([await stock('a'),await stock('b')]).toEqual([8,5]);expect((await db.inventoryItems.get('c'))!.stockInitializationPending).toBe(false);expect(await db.inventoryMovements.toArray()).toMatchObject([{itemId:'a',type:'STOCK_ADJUSTMENT',direction:'OUT',quantity:2,movementDate:getJakartaToday()}]);
});
it('aturan jumlah, isi ulang, dan baris yang tidak boleh dibatalkan dari sini',()=>{
 expect(stockQuantity('1,25',item({}))).toBe(1.25);expect(()=>stockQuantity('1.5',item({unit:'slab'}))).toThrow(/bulat/);expect(()=>stockQuantity('0',item({}))).toThrow();expect(stockQuantity('0',item({}),true)).toBe(0);
 const m=(o:object)=>({id:'1',itemId:'a',type:'OPERATIONAL_USE',direction:'OUT',quantity:1,movementDate:'2026-12-02',createdAt:at,...o}) as InventoryMovement;
 expect(lastUse([m({}),m({id:'2',quantity:0.5}),m({id:'3',movementDate:'2026-12-01',quantity:9}),m({id:'4',itemId:'c'})],[item({}),item({id:'c',stockInitializationPending:true})])).toEqual([{itemId:'a',quantity:'1.5'}]);
 expect(cancelBlocked(m({}))).toBeUndefined();expect(cancelBlocked(m({type:'SALES_DISPATCH'}))).toMatchObject({to:expect.any(String)});
});
