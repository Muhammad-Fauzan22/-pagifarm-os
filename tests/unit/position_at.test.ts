import {expect,it} from 'vitest';
import type {CashTransaction,FarmTask,FinancialAccount,GrowingArea,HarvestRecord,Incident,Invoice,Payment,PlantingCycle} from '@/types/entities';
import {capacityOn,cycleOn,holesByZone,openIncidentsIn,openTasksIn,plantsOn,receivableOn} from '@/domain/positionAt';
import {ALL_DATES,cashSummaryForRange,datePresets,rangeLabel} from '@/domain/dateRange';

const today='2026-12-24',late='2026-12-20T03:00:00Z',early='2026-11-01T03:00:00Z';
const as=<T,>(v:object)=>v as unknown as T;
const inv=(o:object)=>as<Invoice>({id:'i1',invoiceDate:'2026-12-01',createdAt:early,updatedAt:late,originalAmountIdr:1000,paidAmountIdr:400,creditAmountIdr:0,...o});
const pay=(o:object)=>as<Payment>({id:'p1',invoiceId:'i1',paymentDate:'2026-12-10',amountIdr:400,...o});

it('menghitung sisa piutang pada tanggal akhir',()=>{
 expect(receivableOn([inv({})],[pay({})],'2026-11-30',today)).toBe(0);
 expect(receivableOn([inv({})],[pay({})],'2026-12-09',today)).toBe(1000);
 expect(receivableOn([inv({})],[pay({})],'2026-12-10',today)).toBe(600);
 expect(receivableOn([inv({})],[pay({})],today,today)).toBe(600);
 // Pembayaran yang belakangan dibatalkan masih mengurangi piutang sampai hari pembatalannya.
 const undone=[inv({paidAmountIdr:0})],p=[pay({reversedAt:'2026-12-15T03:00:00Z'})];
 expect(receivableOn(undone,p,'2026-12-12',today)).toBe(600);expect(receivableOn(undone,p,'2026-12-15',today)).toBe(1000);
});
it('tidak menebak piutang bila riwayatnya tidak lengkap',()=>{
 expect(receivableOn([inv({creditAmountIdr:100})],[pay({})],'2026-12-12',today)).toBeNull();
 expect(receivableOn([inv({paidAmountIdr:500})],[pay({})],'2026-12-12',today)).toBeNull();
 expect(receivableOn([inv({billingCancelled:true})],[pay({})],'2026-12-12',today)).toBeNull();
 expect(receivableOn([inv({billingCancelled:true})],[pay({})],'2026-12-21',today)).toBe(0);
});
it('invoice gabungan tidak menghitung tagihan dua kali',()=>{
 const old=inv({id:'a',paidAmountIdr:0,supersededByInvoiceId:'g'}),group=inv({id:'g',paidAmountIdr:0,salesOrderIds:['x','y'],createdAt:'2026-12-15T03:00:00Z',invoiceDate:'2026-12-01'});
 expect(receivableOn([old,group],[],'2026-12-14',today)).toBe(1000);expect(receivableOn([old,group],[],'2026-12-15',today)).toBe(1000);
});
const cycle=(o:object)=>as<PlantingCycle>({id:'c1',areaId:'A',status:'PINDAH_TANAM',isArchived:false,transplantDate:'2026-12-05',createdAt:early,updatedAt:late,transplantedPlants:100,occupiedHoles:100,confirmedMortality:0,...o});
const harvest=(o:object)=>as<HarvestRecord>({id:'h1',plantingCycleId:'c1',harvestDate:'2026-12-15',harvestedPlants:40,...o});
it('menghitung tanaman aktif pada tanggal akhir',()=>{
 expect(plantsOn([cycle({})],[harvest({})],'2026-12-04',today)).toMatchObject({plants:0,active:0});
 expect(plantsOn([cycle({})],[harvest({})],'2026-12-10',today).plants).toBe(100);
 expect(plantsOn([cycle({})],[harvest({})],'2026-12-15',today).plants).toBe(60);
 expect(plantsOn([cycle({confirmedMortality:5})],[],'2026-12-10',today)).toMatchObject({plants:null,unknown:1});
 const done=cycle({status:'SELESAI'});
 expect(cycleOn(done,[harvest({cycleClosed:true})],'2026-12-14',today)).toBe('active');expect(cycleOn(done,[harvest({cycleClosed:true})],'2026-12-15',today)).toBe('none');
 expect(cycleOn(cycle({status:'GAGAL'}),[],'2026-12-10',today)).toBe('unknown');
});
it('lubang per zona dan kapasitas mengikuti tanggal bila diketahui',()=>{
 const area=as<GrowingArea>({id:'A',zone:'1',areaFunction:'production',occupiedHoles:70,updatedAt:late});
 expect(holesByZone([area],[cycle({})],[],'2026-12-10',today)).toEqual([{name:'Zona 1',value:100}]);
 expect(holesByZone([area],[cycle({})],[],'2026-12-01',today)).toEqual([{name:'Zona 1',value:0}]);
 expect(holesByZone([area],[cycle({})],[],today,today)).toEqual([{name:'Zona 1',value:70}]);
 expect(capacityOn([area],'2026-12-10',today)).toBeNull();expect(capacityOn([area],'2026-12-21',today)).not.toBeNull();
});
it('tugas dan temuan yang dibuat dalam periode dan masih terbuka di akhirnya',()=>{
 const range={start:'2026-12-01',end:'2026-12-10'};
 const task=(o:object)=>as<FarmTask>({startDate:'2026-12-02',status:'SELESAI',completedAt:'2026-12-12T03:00:00Z',...o});
 expect(openTasksIn([task({}),task({completedAt:'2026-12-09T03:00:00Z'}),task({startDate:'2026-12-11'}),task({status:'DIBATALKAN'})],range)).toHaveLength(1);
 const found=(o:object)=>as<Incident>({detectedAt:'2026-12-10T16:00:00Z',status:'TERBUKA',...o});
 // 17.30 UTC tanggal 10 sudah tanggal 11 di WIB.
 expect(openIncidentsIn([found({}),found({detectedAt:'2026-12-10T17:30:00Z'}),found({status:'SELESAI',resolvedAt:'2026-12-10T10:00:00Z'})],range)).toHaveLength(1);
});
it('saldo awal satu akun memuat transaksi sebelum periode',()=>{
 const accounts=[as<FinancialAccount>({id:'k',openingBalanceIdr:100}),as<FinancialAccount>({id:'b',openingBalanceIdr:5000})];
 const tx=(o:object)=>as<CashTransaction>({approvalStatus:'DISETUJUI',type:'PEMASUKAN',accountId:'k',transactionDate:'2026-11-10',amountIdr:50,...o});
 const list=[tx({}),tx({accountId:'b',amountIdr:900}),tx({type:'TRANSFER_INTERNAL',accountId:'b',destinationAccountId:'k',amountIdr:30}),tx({transactionDate:'2026-12-02',type:'PENGELUARAN',amountIdr:20})];
 expect(cashSummaryForRange(accounts,list,{start:'2026-12-01',end:'2026-12-24'},'k')).toMatchObject({openingBalanceIdr:180,cashOutflowIdr:20,closingBalanceIdr:160});
 expect(cashSummaryForRange(accounts,list,ALL_DATES,'k')).toMatchObject({openingBalanceIdr:100,closingBalanceIdr:160});
});
it('pilihan cepat mengikuti kalender',()=>{
 const past=Object.fromEntries(datePresets('2026-01-15').map(p=>[p.label,p.range])),next=Object.fromEntries(datePresets(today,true).map(p=>[p.label,p.range]));
 expect(past['Bulan lalu']).toEqual({start:'2025-12-01',end:'2025-12-31'});expect(past['7 hari terakhir']).toEqual({start:'2026-01-09',end:'2026-01-15'});
 expect(next['Bulan ini']).toEqual({start:'2026-12-01',end:'2026-12-31'});expect(next['Bulan depan']).toEqual({start:'2027-01-01',end:'2027-01-31'});
 expect(rangeLabel(ALL_DATES)).toBe('Semua tanggal');
});
