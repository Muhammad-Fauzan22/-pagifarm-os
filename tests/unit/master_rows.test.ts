import 'fake-indexeddb/auto';
import {beforeEach,describe,expect,it} from 'vitest';
import {db} from '@/repositories/local/db';
import {updateCustomerMasterTx,updateSupplierMasterTx,updateInventoryMasterTx} from '@/repositories/local/masterDataEngine';
import {createSupplierTx,createInventoryItemTx} from '@/repositories/local/demoMasterCreateEngine';
import {generateId} from '@/utils/id';
import type {Customer,InventoryItem,StaffProfile,Supplier} from '@/types/entities';
const stamp='2026-12-20T00:00:00.000Z';
const owner={id:'owner',role:'OWNER',isActive:true,fullName:'QA'} as StaffProfile;
const operator={...owner,role:'OPERATOR'} as StaffProfile;
const customer={id:'c',customerCode:'QA-C',name:'Pelanggan QA',category:'LAINNYA',isActive:true,paymentTermsDays:7,createdAt:stamp,updatedAt:stamp} as Customer;
const supplier={id:'s',name:'Pemasok QA',isActive:true,createdAt:stamp} as Supplier;
const item={id:'i',sku:'QA-I',name:'Barang QA',unit:'pack',category:'BENIH',openingBalance:10,currentStock:10,minStock:2,isActive:true,storageLocation:'QA',purchasePriceIdr:10000,createdAt:stamp,updatedAt:stamp} as InventoryItem;
describe('edit rows source-level and audited',()=>{
 beforeEach(async()=>{for(const t of [db.customers,db.suppliers,db.inventoryItems,db.inventoryMovements,db.auditLogs])await t.clear();await db.customers.put(customer);await db.suppliers.put(supplier);await db.inventoryItems.put(item);});
 it('persists customer fields, rejects stale revision and unauthorized role',async()=>{
  const v={id:'c',expectedUpdatedAt:stamp,fields:{name:'Pelanggan QA Edit',category:'LAINNYA' as const,paymentTermsDays:10}};
  await expect(updateCustomerMasterTx(v,operator)).rejects.toThrow('Akses');
  await updateCustomerMasterTx(v,owner);expect((await db.customers.get('c'))?.paymentTermsDays).toBe(10);
  await expect(updateCustomerMasterTx(v,owner)).rejects.toThrow('sudah berubah');expect(await db.auditLogs.count()).toBe(1);
 });
 it('supports legacy supplier without updatedAt, rejects stale',async()=>{
  const v={id:'s',expectedUpdatedAt:stamp,fields:{name:'Pemasok QA baru',contactPerson:'QA',phone:'',address:'',category:'QA'}};
  await updateSupplierMasterTx(v,owner);expect((await db.suppliers.get('s'))?.name).toBe('Pemasok QA baru');await expect(updateSupplierMasterTx(v,owner)).rejects.toThrow('sudah berubah');
 });
 it('edits inventory and posts ledger adjustment atomically; stale and invalid discrete quantity rejected',async()=>{
  const v={id:'i',expectedUpdatedAt:stamp,expectedStockMilli:10000,fields:{sku:'qa-i',name:'Barang QA edit',minStockMilli:2000,storageLocation:'Gudang QA',notes:''},stockCorrection:{requestId:generateId(),targetMilli:7000,reason:'Hitung fisik QA'}};
  await expect(updateInventoryMasterTx({...v,stockCorrection:{...v.stockCorrection,targetMilli:7500}},owner)).rejects.toThrow('utuh');
  expect(await db.inventoryMovements.count()).toBe(0);await updateInventoryMasterTx(v,owner);
  const row=await db.inventoryItems.get('i');expect(row?.currentStock).toBe(7);expect(row?.openingBalance).toBe(10);expect(row?.purchasePriceIdr).toBe(10000);
  const [mov]=await db.inventoryMovements.toArray();expect(mov.quantity).toBe(3);expect(mov.direction).toBe('OUT');
  await expect(updateInventoryMasterTx(v,owner)).rejects.toThrow('sudah berubah');expect(await db.inventoryMovements.count()).toBe(1);
 });
 it('does not conceal historical mismatch when correcting stock',async()=>{
  await db.inventoryItems.update('i',{currentStock:8});
  const v={id:'i',expectedUpdatedAt:stamp,expectedStockMilli:8000,fields:{sku:'QA-I',name:'Barang QA edit',minStockMilli:2000,storageLocation:'QA',notes:''},stockCorrection:{requestId:generateId(),targetMilli:7000,reason:'Hitung fisik QA'}};
  await expect(updateInventoryMasterTx(v,owner)).rejects.toThrow('riwayat mutasi berbeda');
  expect(await db.inventoryMovements.count()).toBe(0);expect((await db.inventoryItems.get('i'))?.name).toBe('Barang QA');
 });
 it('creates supplier and inventory locally in demo mode with audit, permission and unique SKU',async()=>{
  await expect(createSupplierTx({name:'Pemasok Contoh'},operator)).rejects.toThrow('Akses');
  await createSupplierTx({name:' Pemasok Contoh ',phone:''},owner);
  expect((await db.suppliers.toArray()).find(s=>s.name==='Pemasok Contoh')).toMatchObject({isActive:true});
  const input={sku:'baru-01',name:'Barang Contoh',category:'BENIH',unit:'pcs',minStock:2};
  await createInventoryItemTx(input,owner);
  expect((await db.inventoryItems.toArray()).find(i=>i.sku==='BARU-01')).toMatchObject({currentStock:0,minStock:2,isActive:true});
  await expect(createInventoryItemTx(input,owner)).rejects.toThrow('SKU');
  expect(await db.auditLogs.count()).toBe(2);
 });
});
