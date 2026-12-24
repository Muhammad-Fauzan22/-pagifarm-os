import 'fake-indexeddb/auto';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {ALL_DATES} from '@/domain/dateRange';
import {areaProfits,costPerKg,customerProfits,learnFromHarvests,periodFigures,previousRange,sowingAdvice,trainingProfits} from '@/domain/ownerReport';
import {ReportsPage} from '@/features/reporting/ReportsPage';

const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:(()=>true) as (p:string)=>boolean,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
vi.setConfig({testTimeout:60000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}});
afterEach(()=>{cleanup();app.can=()=>true;});

const many=<T,>(...rows:object[])=>rows as T[],range={start:'2026-12-01',end:'2026-12-31'};
const orders=many<never>(
 {id:'o1',customerId:'a',orderDate:'2026-12-10',orderStatus:'SELESAI',totalIdr:110000,deliveryFeeIdr:10000,items:[{cropVarietyId:'v',quantityKg:4,subtotalIdr:100000}]},
 {id:'o2',customerId:'a',orderDate:'2026-12-20',orderStatus:'DIBATALKAN',totalIdr:900000,deliveryFeeIdr:0,items:[{cropVarietyId:'v',quantityKg:9,subtotalIdr:900000}]},
 {id:'o3',customerId:'b',orderDate:'2026-11-20',orderStatus:'SELESAI',totalIdr:50000,deliveryFeeIdr:0,items:[{cropVarietyId:'v',quantityKg:2,subtotalIdr:50000}]});
const harvests=many<never>({id:'h1',plantingCycleId:'c1',cropVarietyId:'v',areaId:'m',harvestDate:'2026-12-09',saleableWeightGrams:8000},{id:'h2',plantingCycleId:'c2',cropVarietyId:'x',areaId:'n',harvestDate:'2026-12-09',saleableWeightGrams:2000});
const spend=(o:object)=>({type:'PENGELUARAN',approvalStatus:'DISETUJUI',category:'Nutrisi',transactionDate:'2026-12-05',amountIdr:0,...o});
const transactions=many<never>(spend({amountIdr:100000}),spend({amountIdr:70000,category:'Biaya pelatihan'}),spend({amountIdr:5000,approvalStatus:'DRAFT'}),spend({amountIdr:9000,transactionDate:'2026-11-05'}),spend({amountIdr:30000,type:'PEMASUKAN'}));

it('modal per kg memakai pengeluaran kebun dan panen layak jual pada periode yang sama',()=>{
 expect(costPerKg(transactions,harvests,range)).toBe(10000);expect(costPerKg(transactions,[],range)).toBeNull();expect(costPerKg([],harvests,range)).toBeNull();
});
it('untung pelanggan tidak menghitung ongkir, draft, dan pesanan batal',()=>{
 const rows=customerProfits({customers:many({id:'a',name:'Resto A'}),orders,invoices:many({customerId:'a',originalAmountIdr:110000,paidAmountIdr:60000,creditAmountIdr:0})},range,10000);
 expect(rows).toEqual([{id:'a',name:'Resto A',orders:1,kg:4,salesIdr:100000,profitIdr:60000,unpaidIdr:50000}]);
});
it('nilai panen meja kosong bila sayurannya belum pernah dijual, bukan nol',()=>{
 const rows=areaProfits({areas:many({id:'m',code:'A1',capacityHoles:100},{id:'n',code:'A2',capacityHoles:null}),harvests,orders},range,10000);
 expect(rows[0]).toMatchObject({code:'A1',kg:8,gramsPerHole:80,valueIdr:200000,profitIdr:120000});expect(rows[1]).toMatchObject({code:'A2',valueIdr:null,profitIdr:null,gramsPerHole:null});
});
it('pelatihan dihitung setelah terlaksana',()=>{
 const e=(o:object)=>({id:'t',title:'T',eventDate:'2026-12-03',participants:10,revenueIdr:500000,expenseIdr:100000,teamFeeIdr:50000,...o});
 expect(trainingProfits(many(e({}),e({id:'u',booking:{status:'BOOKED'}}),e({id:'w',booking:{status:'CANCELLED'}})),range).map(r=>[r.id,r.profitIdr])).toEqual([['t',350000]]);
});
it('pembanding memakai periode sama panjang tepat sebelumnya',()=>{
 expect(previousRange({start:'2026-12-18',end:'2026-12-24'})).toEqual({start:'2026-12-11',end:'2026-12-17'});expect(previousRange(ALL_DATES)).toBeNull();
 expect(periodFigures({harvests,orders,transactions},range)).toEqual({harvestKg:10,salesIdr:110000,cashInIdr:30000,cashOutIdr:170000});
});
const cycle=(i:number,o:object={})=>({id:'k'+i,cropVarietyId:'v',status:'SELESAI',originalEstimatedNetGrams:1000,originalEstimatedHarvestDate:'2026-11-01',...o}),picked=(i:number)=>({plantingCycleId:'k'+i,harvestDate:'2026-11-03',saleableWeightGrams:500});
it('kebiasaan kebun baru dipakai setelah tiga panen selesai',()=>{
 const two=learnFromHarvests(many(cycle(1),cycle(2),cycle(3,{status:'SIAP_PANEN'})),many(picked(1),picked(2),picked(3))).get('v')!;expect(two).toMatchObject({cycles:2,used:false,ratio:.5,lateDays:2});
 expect(learnFromHarvests(many(cycle(1),cycle(2),cycle(3)),many(picked(1),picked(2),picked(3))).get('v')!.used).toBe(true);
});
it('saran semai mengikuti penjualan, semai minggu ini, dan hasil nyata',()=>{
 const v={id:'v',varietyName:'Pakcoy',isActive:true,targetWeightGrams:100,expectedSurvivalPct:80,expectedLossPct:0,nurseryDays:10,harvestDays:25,harvestAgeBasis:'transplant'};
 const base={varieties:many<never>(v),orders,nursery:many<never>({cropVarietyId:'v',sowingDate:'2026-12-21',seedsSown:3},{cropVarietyId:'v',sowingDate:'2026-12-20',seedsSown:50}),cycles:[],harvests:[]};
 expect(sowingAdvice(base,'2026-12-24')).toMatchObject([{weeklyKg:1,need:13,sown:3,sow:10,harvestDate:'2027-01-28'}]);
 expect(sowingAdvice({...base,cycles:many(cycle(1),cycle(2),cycle(3)),harvests:many(picked(1),picked(2),picked(3))},'2026-12-24')).toMatchObject([{need:25,harvestDate:'2027-01-30'}]);
 expect(sowingAdvice({...base,varieties:many({...v,targetWeightGrams:null})},'2026-12-24')[0]).toMatchObject({need:null,sow:null,missing:['bobot target']});
});
it('semua bagian laporan terbuka dan yang memuat uang tertutup tanpa hak keuangan',async()=>{
 const page=()=>render(<MemoryRouter><ReportsPage/></MemoryRouter>);page();
 await screen.findByText('Tiga hal terpenting sekarang');fireEvent.click(screen.getByRole('button',{name:'Untung'}));await screen.findByRole('button',{name:/^Tanggal Modal per komoditas/});
 for(const name of ['Meja','Pelatihan','Pelanggan']){fireEvent.click(screen.getByRole('button',{name}));await screen.findByRole('button',{name:new RegExp('^Tanggal Untung per '+name.toLowerCase())});}
 fireEvent.click(screen.getByRole('button',{name:'Rencana semai'}));await screen.findByText('Semai minggu ini');await waitFor(()=>expect(document.querySelectorAll('tbody tr[data-row-id]').length).toBeGreaterThan(0));
 fireEvent.click(screen.getByRole('button',{name:'Grafik & unduhan'}));await screen.findByText('Unduh laporan');cleanup();
 app.can=p=>p!=='finance.view';page();await screen.findByText('Tiga hal terpenting sekarang');expect(screen.queryByRole('button',{name:'Untung'})).toBeNull();expect(screen.queryByText('Uang keluar')).toBeNull();
});
