import 'fake-indexeddb/auto';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {db} from '@/repositories/local/db';
import {createPackingBatchTx} from '@/repositories/local/engine';
import {editOperationalRowTx} from '@/repositories/local/operationalRowEngine';
import {removeOperationalRowTx} from '@/repositories/local/removeOperationalEngine';
import {createPurchaseV2Tx,createSalesV2Tx,dispatchSalesPartialTx} from '@/repositories/local/commerceEngine';
import {postSupplierReceiptStockTx,recordSupplierReceiptTx,removeSupplierReceiptTx} from '@/repositories/local/supplierReceiptEngine';
import {suggestProduceStock,type SupplierReceiptInput} from '@/domain/supplierReceipts';
import {packKey,packStock} from '@/domain/packStock';
import {cancelBlocked,movementLabel} from '@/domain/stockWork';
import {PackingPage} from '@/features/packing/PackingPage';
import type {InventoryItem,StaffProfile} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.setConfig({testTimeout:60000});
const owner=app.currentUser as unknown as StaffProfile,operator={...owner,id:'op',role:'OPERATOR'} as StaffProfile,today=getJakartaToday(),stamp='2026-12-01T00:00:00.000Z';
const input=(o:Partial<SupplierReceiptInput>={}):SupplierReceiptInput=>({requestId:crypto.randomUUID(),supplierId:'grady',supplierName:'',cropVarietyId:'pakcoy',receivedDate:today,receivedGrams:10000,rejectedGrams:500,inventoryItemId:'stok',createStock:false,notes:'',...o});
const pack=(supplierReceiptId:string,count:number,actor=owner)=>createPackingBatchTx({supplierReceiptId,cropVarietyId:'x',packingDate:today,availableInputGrams:0,packSizeGrams:250,packCount:count,packedWeightGrams:0,remainingWeightGrams:0,lossWeightGrams:0,responsibleId:actor.id},actor);
const stock=async()=>(await db.inventoryItems.get('stok'))!.currentStock;
beforeEach(async()=>{
 for(const t of db.tables)await t.clear();
 await db.staff.bulkAdd([owner,operator] as never);
 await db.suppliers.add({id:'grady',name:'Grady',isActive:true,createdAt:stamp,updatedAt:stamp});
 await db.crops.add({id:'pakcoy',cropName:'Pakcoy',varietyName:'Pakcoy',isActive:true} as never);
 await db.inventoryItems.add({id:'stok',sku:'P',name:'Pakcoy segar',category:'HASIL_PANEN',unit:'kg',openingBalance:0,currentStock:0,minStock:0,isActive:true,createdAt:stamp,updatedAt:stamp} as never);
 await db.customers.add({id:'toko',name:'Toko',isActive:true,paymentTermsDays:7} as never);
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('kiriman pemasok dikemas dan dikirim tanpa catatan panen',async()=>{
 const r=await recordSupplierReceiptTx(input(),operator);
 expect(r).toMatchObject({supplierId:'grady',inventoryPosted:true});expect(r.receiptCode).toMatch(/^KRM-/);expect(await stock()).toBe(9.5);
 const b=await pack(r.id,20,operator);expect(b).toMatchObject({cropVarietyId:'pakcoy',supplierReceiptId:r.id,availableInputGrams:9500,remainingWeightGrams:4500});expect(b.harvestRecordId).toBeUndefined();
 expect(packStock([b],[]).get(packKey('pakcoy',250))?.ready).toBe(20);
 const {order}=await createSalesV2Tx({requestId:crypto.randomUUID(),customerId:'toko',orderDate:today,deliveryDate:today,items:[{cropVarietyId:'pakcoy',inventoryItemId:'stok',quantityGrams:2500,packCount:10,packWeightGrams:250,unitPriceIdr:5000}],discountIdr:0,deliveryFeeIdr:0,notes:''},owner);
 const sent=await dispatchSalesPartialTx({requestId:crypto.randomUUID(),salesOrderId:order.id,deliveryDate:today,items:[{lineIndex:0,inventoryItemId:'stok',quantityGrams:2500}]},owner);
 expect(await stock()).toBe(7);expect(packStock([b],[sent]).get(packKey('pakcoy',250))?.ready).toBe(10);
 expect(await db.harvestRecords.count()).toBe(0);
});
it('sisa kiriman tidak bisa dikemas berlebihan, dan koreksi serta hapus tetap berurutan',async()=>{
 const r=await recordSupplierReceiptTx(input({rejectedGrams:0,receivedGrams:2000}),owner),a=await pack(r.id,4);
 await expect(pack(r.id,5)).rejects.toThrow('melebihi sisa kiriman pemasok');const b=await pack(r.id,4);
 const edit=(row:typeof a,packCount:number)=>editOperationalRowTx({kind:'packing',id:row.id,expectedUpdatedAt:row.updatedAt??row.createdAt,reason:'Hitung ulang',fields:{notes:'',responsibleId:owner.id,quantity:{packSizeGrams:250,packCount,lossWeightGrams:0}}},owner);
 await expect(edit(a,2)).rejects.toThrow('batch lama');await expect(edit(b,5)).rejects.toThrow('melebihi sisa kiriman pemasok');await edit(b,3);
 expect(await db.packingBatches.get(b.id)).toMatchObject({packedWeightGrams:750,remainingWeightGrams:250});
 const drop=(row:typeof a)=>db.packingBatches.get(row.id).then(x=>removeOperationalRowTx({kind:'packing',id:row.id,expectedUpdatedAt:x!.updatedAt??x!.createdAt,reason:'Salah catat'},owner));
 await expect(drop(a)).rejects.toThrow('kiriman yang sama');await expect(removeSupplierReceiptTx({id:r.id,expectedUpdatedAt:r.updatedAt,reason:'Salah catat'},owner)).rejects.toThrow('sudah dikemas');
 await drop(b);await drop(a);await removeSupplierReceiptTx({id:r.id,expectedUpdatedAt:r.updatedAt,reason:'Salah catat'},owner);
 expect(await stock()).toBe(0);expect(await db.supplierReceipts.count()).toBe(0);
 expect((await recordSupplierReceiptTx(input(),owner)).receiptCode).not.toBe(r.receiptCode);
});
it('kirim ulang tidak mencatat dua kali, dan pemasok baru hanya dibuat sekali',async()=>{
 const v=input({supplierId:null,supplierName:'Tani Baru'}),r=await recordSupplierReceiptTx(v,operator);
 expect((await recordSupplierReceiptTx(v,operator)).id).toBe(r.id);expect(await stock()).toBe(9.5);
 await expect(recordSupplierReceiptTx({...v,receivedGrams:1000},operator)).rejects.toThrow('sudah digunakan');
 await recordSupplierReceiptTx(input({supplierId:null,supplierName:'tani baru'}),operator);expect((await db.suppliers.toArray()).filter(s=>s.name.toLowerCase()==='tani baru')).toHaveLength(1);
});
it('stok tidak bertambah dua kali lewat Pembelian, dari arah mana pun',async()=>{
 const buy=(receivedDate:string|null)=>createPurchaseV2Tx({requestId:crypto.randomUUID(),supplierId:'grady',purchaseDate:today,receivedDate,items:[{inventoryItemId:'stok',quantityMilli:9500,unitPriceIdr:8000}],discountIdr:0,additionalCostIdr:0,notes:''},owner);
 const r=await recordSupplierReceiptTx(input(),owner);await expect(buy(today)).rejects.toThrow(r.receiptCode);expect(await stock()).toBe(9.5);expect(await db.purchases.count()).toBe(0);
 expect((await buy(null)).totalIdr).toBe(76000);await removeSupplierReceiptTx({id:r.id,expectedUpdatedAt:r.updatedAt,reason:'Salah catat'},owner);
 await buy(today);await expect(recordSupplierReceiptTx(input(),owner)).rejects.toThrow('lewat Pembelian');
 const kept=await recordSupplierReceiptTx(input({inventoryItemId:null}),owner);expect(kept.inventoryPosted).toBe(false);expect(await stock()).toBe(9.5);expect((await pack(kept.id,2)).supplierReceiptId).toBe(kept.id);
});
it('kiriman tanpa stok bisa ditambahkan ke stok belakangan, sekali saja',async()=>{
 const r=await recordSupplierReceiptTx(input({inventoryItemId:null}),operator);expect(await stock()).toBe(0);
 await expect(postSupplierReceiptStockTx({id:r.id,expectedUpdatedAt:r.updatedAt,inventoryItemId:'stok',createStock:false},{...operator,id:'lain'})).rejects.toMatchObject({status:403});
 const next=await postSupplierReceiptStockTx({id:r.id,expectedUpdatedAt:r.updatedAt,inventoryItemId:'stok',createStock:false},operator);expect(await stock()).toBe(9.5);
 await expect(postSupplierReceiptStockTx({id:r.id,expectedUpdatedAt:next.updatedAt,inventoryItemId:'stok',createStock:false},operator)).rejects.toThrow('sudah masuk stok');
 const m=(await db.inventoryMovements.toArray())[0];expect(movementLabel(m)).toBe('Kiriman pemasok');expect(cancelBlocked(m)).toMatchObject({to:'/pengemasan'});
});
it('barang stok dibuat sekali bila belum ada, juga saat menyusul',async()=>{
 await db.inventoryItems.clear();const v=input({inventoryItemId:null,createStock:true}),r=await recordSupplierReceiptTx(v,operator);expect((await recordSupplierReceiptTx(v,operator)).id).toBe(r.id);
 const later=await recordSupplierReceiptTx(input({inventoryItemId:null,receivedGrams:1500}),operator);await postSupplierReceiptStockTx({id:later.id,expectedUpdatedAt:later.updatedAt,inventoryItemId:null,createStock:true},operator);
 expect(await db.inventoryItems.toArray()).toMatchObject([{name:'Pakcoy',unit:'kg',category:'HASIL_PANEN',currentStock:10.5}]);expect(suggestProduceStock('Bayam',await db.inventoryItems.toArray())).toBe('+');
});
it('menolak akses, tanggal mendatang, berat mustahil, dan asal ganda',async()=>{
 await expect(recordSupplierReceiptTx(input(),{...owner,role:'MARKETING'} as StaffProfile)).rejects.toMatchObject({status:403});
 await expect(recordSupplierReceiptTx(input({receivedDate:'2999-01-01'}),owner)).rejects.toThrow();
 await expect(recordSupplierReceiptTx(input({rejectedGrams:10001}),owner)).rejects.toThrow();
 await expect(createPackingBatchTx({harvestRecordId:'a',supplierReceiptId:'b'} as never,owner)).rejects.toThrow('satu asal');await expect(createPackingBatchTx({} as never,owner)).rejects.toThrow('satu asal');
 expect(suggestProduceStock('Pakcoy',[{id:'1',name:'Pakcoy A',isActive:true,category:'HASIL_PANEN',unit:'kg'},{id:'2',name:'Pakcoy B',isActive:true,category:'HASIL_PANEN',unit:'kg'}] as InventoryItem[])).toBe('');
});
it('dari layar: terima dari pemasok baru, langsung lanjut mengemas',async()=>{
 render(<MemoryRouter><PackingPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:/Terima dari Pemasok/}));
 let box=await screen.findByRole('dialog');const set=(l:RegExp,value:string)=>fireEvent.change(within(box).getByLabelText(l),{target:{value}});
 set(/^Pemasok/,'+');set(/^Nama pemasok baru/,'Kebun Lain');set(/^Sayuran/,'pakcoy');set(/^Berat diterima/,'5,5');set(/^Tidak layak/,'0,5');
 await waitFor(()=>expect((within(box).getByLabelText(/^Stok tujuan/) as HTMLSelectElement).value).toBe('stok'));
 fireEvent.submit(box.querySelector('form')!);await screen.findByText('Buat Batch Pengemasan');box=screen.getByRole('dialog');
 expect((within(box).getByLabelText(/^Asal Sayur/) as HTMLSelectElement).value).toBe('pemasok');await waitFor(()=>expect(within(box).getByLabelText(/^Kiriman Pemasok/).textContent).toContain('Kebun Lain · Pakcoy'));
 set(/^Jumlah Kemasan/,'8');fireEvent.submit(box.querySelector('form')!);
 await waitFor(async()=>expect(await db.packingBatches.toArray()).toMatchObject([{packCount:8,packedWeightGrams:2000,remainingWeightGrams:3000}]));expect(await stock()).toBe(5);
 expect((await screen.findAllByText(/Kebun Lain · KRM-/)).length).toBeGreaterThan(0);
});
