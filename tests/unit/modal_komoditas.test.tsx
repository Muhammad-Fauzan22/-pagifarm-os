import {afterEach,expect,it} from 'vitest';
import {costPool,cropCosts} from '@/domain/cropCost';
import {cleanup} from '@testing-library/react';
afterEach(cleanup);
const many=<T,>(...rows:object[])=>rows as T[],range={start:'2026-12-01',end:'2026-12-10'},today='2026-12-24',labels={BENIH:'Benih',PERALATAN:'Peralatan'};
const spend=(category:string,amountIdr:number,o:object={})=>({type:'PENGELUARAN',approvalStatus:'DISETUJUI',category,transactionDate:'2026-12-05',amountIdr,...o});
const varieties=many<never>({id:'a',varietyName:'Pakcoy'},{id:'b',varietyName:'Selada'}),cycle=(id:string,cropVarietyId:string,occupiedHoles:number,o:object={})=>({id,cropVarietyId,occupiedHoles,transplantDate:'2026-11-20',status:'MASA_PERTUMBUHAN',updatedAt:'2026-12-20T00:00:00Z',...o});
const cycles=many<never>(cycle('1','a',100),cycle('2','b',100,{status:'SELESAI'}),cycle('3','b',500,{transplantDate:'2026-12-15'})),harvests=many<never>({plantingCycleId:'2',cropVarietyId:'b',harvestDate:'2026-12-05',saleableWeightGrams:10000});
it('jumlah modal semua komoditas sama dengan uang keluar kebun',()=>{
 const pool=costPool({transactions:many(spend('Nutrisi',150000),spend('Kemasan',20000),spend('Tenaga kerja',300000),spend('Biaya pelatihan',99000),spend('Listrik',7,{approvalStatus:'DRAFT'})),purchases:[],items:[]},range,labels);
 const rows=cropCosts({varieties,cycles,harvests},pool,range,today);expect(rows.reduce((n,r)=>n+r.totalIdr,0)).toBeCloseTo(470000);
 // Pakcoy memakai 100 lubang selama 10 hari, Selada 100 lubang selama 5 hari sampai panen.
 expect(rows.find(r=>r.id==='a')).toMatchObject({holeDays:1000,kg:0,perKgIdr:null,groups:{BAHAN:100000,TENAGA:200000,BERSAMA:0}});
 const b=rows.find(r=>r.id==='b')!;expect(b.holeDays).toBe(500);expect(b.groups).toEqual({BAHAN:70000,TENAGA:100000,BERSAMA:0});expect(b.perKgIdr).toBeCloseTo(17000);
});
it('pembelian dipecah menurut jenis barang, dan ongkosnya ikut terbagi',()=>{
 const pool=costPool({transactions:many(spend('Pembelian Kebutuhan Kebun',110000,{purchaseId:'p'})),purchases:many({id:'p',items:[{inventoryItemId:'x',subtotalIdr:75000},{inventoryItemId:'y',subtotalIdr:25000}]}),items:many({id:'x',category:'BENIH'},{id:'y',category:'PERALATAN'})},range,labels);
 expect(Object.fromEntries(pool)).toEqual({Benih:82500,Peralatan:27500});
});
it('tanpa data tanam, biaya dibagi menurut berat; tanpa keduanya tidak ada angka karangan',()=>{
 const pool=new Map([['Listrik',5000]]);expect(cropCosts({varieties,cycles:[],harvests},pool,range,today)).toMatchObject([{id:'b',perKgIdr:500}]);expect(cropCosts({varieties,cycles:[],harvests:[]},pool,range,today)).toEqual([]);
});
