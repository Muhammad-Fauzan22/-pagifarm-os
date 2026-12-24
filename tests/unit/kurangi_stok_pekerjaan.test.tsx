import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {db} from '@/repositories/local/db';
import {recordInventoryMovementTx} from '@/repositories/local/engine';
import {updateInventoryMasterTx} from '@/repositories/local/masterDataEngine';
import {InventoryPage} from '@/features/inventory/InventoryPage';
import {ConfirmHost} from '@/components/ui/ConfirmHost';
import {askConfirm} from '@/components/ui/confirm';
import {convertUse,pendingUse,workKey,workNote} from '@/domain/stockFromWork';
import {cancelKey} from '@/domain/stockWork';
import {notificationText} from '@/domain/coordination';
import {whatsAppShare} from '@/domain/invoicePayment';
import type {InventoryItem,MonitoringLog,NurseryBatch,CropVariety} from '@/types/entities';
import {addCalendarDays,getJakartaToday} from '@/utils/format';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.setConfig({testTimeout:60000});
const at='2026-12-01T00:00:00.000Z',today=getJakartaToday(),actor=app.currentUser as never;
const item=(o:object)=>({id:'a',sku:'A',name:'AB Mix A',category:'NUTRISI_A',unit:'liter',openingBalance:10,currentStock:10,minStock:1,storageLocation:'',purchasePriceIdr:0,isActive:true,createdAt:at,updatedAt:at,...o}) as InventoryItem;
const log=(id:string,o:object={})=>({id,inspectionDate:today,inspectionTime:'07:00',shift:'PAGI',areaId:'m1',nutrientAddedMl:500,phDownAddedMl:null,createdAt:at,updatedAt:at,...o}) as unknown as MonitoringLog;
const batch={id:'s1',batchCode:'S1',sowingDate:today,cropVarietyId:'c1',trayCount:4,seedsSown:200} as unknown as NurseryBatch,crop={id:'c1',varietyName:'Pakcoy'} as CropVariety;
const left=async()=>pendingUse({logs:await db.monitoringLogs.toArray(),nursery:[],crops:[],movements:await db.inventoryMovements.toArray()},today).map(s=>[s.label,s.left,s.round]);
const stock=async(id:string)=>(await db.inventoryItems.get(id))!.currentStock;
beforeEach(async()=>{localStorage.clear();for(const t of db.tables)await t.clear();await db.staff.add(app.currentUser as never);await db.inventoryItems.bulkAdd([item({}),item({id:'b',sku:'B',name:'AB Mix B',category:'NUTRISI_B'})]);await db.monitoringLogs.bulkAdd([log('l1'),log('l2',{nutrientAddedMl:700})]);});
afterEach(()=>{cleanup();vi.clearAllMocks();});

it('nutrisi dari Monitoring dikurangi sekali, dan hanya tambahan berikutnya yang ditawarkan lagi',async()=>{
 render(<MemoryRouter><InventoryPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:/^Kurangi stok: Nutrisi 1.200 ml/}));const box=await screen.findByRole('dialog');
 expect(within(box).getAllByLabelText(/^Jumlah/).map(e=>(e as HTMLInputElement).value)).toEqual(['','']);expect(await db.inventoryMovements.count()).toBe(0);
 fireEvent.click(within(box).getByRole('button',{name:/Dibagi dua/}));expect(within(box).getAllByText('Sisa sesudahnya 9,4 liter.')).toHaveLength(2);fireEvent.submit(box.querySelector('form')!);
 await waitFor(()=>expect(app.notify).toHaveBeenCalledWith('Stok AB Mix A dan AB Mix B dikurangi.'));expect([await stock('a'),await stock('b')]).toEqual([9.4,9.4]);
 await waitFor(()=>expect(screen.queryByText('Belum dikurangi dari stok')).toBeNull());expect(await left()).toEqual([]);
 await act(async()=>{await db.monitoringLogs.add(log('l3',{nutrientAddedMl:100.5}));});expect(await left()).toEqual([['Nutrisi',100.5,1]]);
 expect(await screen.findByRole('button',{name:/^Kurangi stok: Nutrisi 100,5 ml/})).toBeTruthy();
});
const cut=(s:{id:string;date:string;label:string;unit:'ml'|'biji'|'baki';left:number;round:number},slot:number,of:number,itemId:string,quantity:number)=>recordInventoryMovementTx({itemId,movementDate:s.date,type:'OPERATIONAL_USE',direction:'OUT',quantity,notes:workNote(s,slot,of),idempotencyKey:workKey(s,slot)},actor);
it('dua orang, simpan terputus, dan pembatalan tidak pernah memotong stok dua kali',async()=>{
 const [s]=pendingUse({logs:await db.monitoringLogs.toArray(),nursery:[],crops:[],movements:[]},today);
 await cut(s,1,2,'a',1.2);expect(await left()).toEqual([['Nutrisi',1200,0]]);// terputus: barang kedua belum tersimpan
 await cut(s,1,2,'a',1.2);await cut(s,2,2,'b',1.2);await cut(s,2,2,'b',1.2);expect([await stock('a'),await stock('b')]).toEqual([8.8,8.8]);expect(await left()).toEqual([]);
 const undo=async(id:string)=>{const m=(await db.inventoryMovements.toArray()).find(x=>x.itemId===id&&x.type==='OPERATIONAL_USE')!;await recordInventoryMovementTx({itemId:id,movementDate:today,type:'STOCK_ADJUSTMENT',direction:'IN',quantity:m.quantity,idempotencyKey:cancelKey(m.id)},actor);};
 await undo('a');expect(await left()).toEqual([]);// sisi lain masih terpotong
 await undo('b');expect(await left()).toEqual([['Nutrisi',1200,1]]);const [again]=pendingUse({logs:await db.monitoringLogs.toArray(),nursery:[],crops:[],movements:await db.inventoryMovements.toArray()},today);
 await cut(again,1,1,'a',1.2);expect(await stock('a')).toBe(8.8);expect(await left()).toEqual([]);
});
it('semai ditawarkan sekali, pekerjaan lama tidak, dan satuan tidak ditebak',async()=>{
 const old=log('lama',{inspectionDate:addCalendarDays(today,-15)}),data={logs:[old],nursery:[batch],crops:[crop],movements:[]};const [s,...rest]=pendingUse(data,today);
 expect(rest).toEqual([]);expect(s).toMatchObject({label:'Semai Pakcoy',left:200,unit:'biji'});await cut(s,1,1,'a',1);
 expect(pendingUse({...data,nursery:[{...batch,seedsSown:300}],movements:await db.inventoryMovements.toArray()},today)).toEqual([]);
 expect(pendingUse({...data,nursery:[{...batch,seedsSown:null}]},today)[0]).toMatchObject({left:4,unit:'baki'});
 expect([convertUse(1200,'ml','liter'),convertUse(5,'ml','ml'),convertUse(5,'ml','botol'),convertUse(200,'biji','pcs'),convertUse(200,'biji','gram')]).toEqual([1.2,5,null,200,null]);
});
it('tanggal kedaluwarsa disimpan, dihapus, dan tidak hilang bila tidak disebut',async()=>{
 const edit=async(expiryDate?:string|null)=>{const i=(await db.inventoryItems.get('a'))!;return updateInventoryMasterTx({id:'a',expectedUpdatedAt:i.updatedAt,expectedStockMilli:Math.round(i.currentStock*1000),fields:{sku:i.sku,name:i.name,minStockMilli:1000,storageLocation:'',notes:'',...(expiryDate===undefined?{}:{expiryDate})},stockCorrection:null},actor);};
 expect((await edit('2027-01-31')).expiryDate).toBe('2027-01-31');expect((await edit()).expiryDate).toBe('2027-01-31');await expect(edit('31/01/2027')).rejects.toThrow();expect((await edit(null)).expiryDate).toBeUndefined();
});
it('pesan WhatsApp tanpa nomor, dan pertanyaan konfirmasi memakai tampilan aplikasi',async()=>{
 const text=notificationText({title:'Panen besok',message:'Meja A & B',linkPath:'/tugas'},'https://x.test');expect(text).toBe('*Panen besok*\n\nMeja A & B\n\nhttps://x.test/tugas');expect(notificationText({title:'A',message:'B',linkPath:'/notifikasi'},'https://x.test')).toBe('*A*\n\nB');
 const url=new URL(whatsAppShare(text));expect(url.origin+url.pathname).toBe('https://wa.me/');expect(url.searchParams.get('text')).toBe(text);
 const native=vi.spyOn(window,'confirm').mockReturnValue(true);expect(await askConfirm('Tanpa wadah?')).toBe(true);expect(native).toHaveBeenCalledTimes(1);
 render(<ConfirmHost/>);let answer=askConfirm('Hapus foto ini?','Hapus foto',true);fireEvent.click(await screen.findByRole('button',{name:'Hapus foto'}));expect(await answer).toBe(true);
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());act(()=>{answer=askConfirm('Lagi?');});fireEvent.click(await screen.findByRole('button',{name:'Batal'}));expect(await answer).toBe(false);expect(native).toHaveBeenCalledTimes(1);
});
