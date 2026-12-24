import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {z} from 'zod';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {db} from '@/repositories/local/db';
import {generateDemoDataset} from '@/data/demo/seed';
import {RecurringBills} from '@/features/finance/RecurringBills';
import {packKey,packStock} from '@/domain/packStock';
import {billId,bills,weekStart} from '@/domain/recurringBills';
import type {CashTransaction,PackingBatch,SalesOrder} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.setConfig({testTimeout:60000});
afterEach(()=>{cleanup();vi.clearAllMocks();});
const batch=(o:object={})=>({cropVarietyId:'s',packSizeGrams:250,packCount:20,packingDate:'2026-12-10',...o}) as PackingBatch;
const order=(id:string,packs:number,o:object={})=>({id,orderStatus:'DIKONFIRMASI',inventoryDispatched:false,deliveryDate:'2026-12-12',items:[{cropVarietyId:'s',priceBasis:'pack',packWeightGrams:250,quantityGrams:packs*250,quantityKg:packs/4}],...o}) as unknown as SalesOrder;
it('pack siap jual dikurangi kiriman dan memisahkan pesanan yang menunggu',()=>{
 const sent=(n:number,d='2026-12-12')=>({dispatchEntries:[{deliveryDate:d,items:[{lineIndex:0,quantityGrams:n*250}]}]}),orders=[order('a',5),order('b',6,sent(4)),order('c',3,{...sent(3),inventoryDispatched:true}),order('lama',9,{...sent(9,'2026-12-01'),inventoryDispatched:true}),order('batal',9,{orderStatus:'DIBATALKAN'})];
 expect(packStock([batch(),batch({packSizeGrams:500})],orders).get(packKey('s',250))).toMatchObject({ready:13,reserved:7,free:6});expect(packStock([batch()],orders,'a').get(packKey('s',250))).toMatchObject({reserved:2});expect(packStock([],orders).size).toBe(0);
});
const row='0b8f5f2e-7c1d-4e7a-9a53-1f2e3d4c5b6a';
it('nomor tagihan sah, tetap, dan berganti hanya setelah dibatalkan',()=>{
 const rows=[{id:row,values:{label:'Listrik PLN',monthlyIdr:500000},updatedAt:''}],id=billId(row,'fixed','2026-12');expect(z.uuid().safeParse(id).success).toBe(true);expect(z.uuid().safeParse(billId(row,'payroll','2026-12-21',3)).success).toBe(true);
 expect(weekStart('2026-12-27')).toBe('2026-12-21');const paid={id,approvalStatus:'DISETUJUI'} as CashTransaction;
 expect(bills('fixed',rows,[paid],'2026-12')[0].paid).toBe(paid);expect(bills('fixed',rows,[paid],'2027-01')[0].paid).toBeUndefined();
 expect(bills('fixed',rows,[{...paid,reversalTransactionId:'x'}],'2026-12')[0]).toMatchObject({paid:undefined,requestId:billId(row,'fixed','2026-12',1)});
});
beforeEach(async()=>{for(const t of db.tables)await t.clear();});
it('kas baru berubah setelah pembayaran dikonfirmasi',async()=>{
 const d=generateDemoDataset(),account={...d.financialAccounts[0],id:'kas',name:'Kas Kebun',isActive:true};await db.financialAccounts.add(account);await db.staff.add(app.currentUser as never);await db.settings.add({...d.settings,worktables:{fixed:[{id:row,values:{label:'Listrik PLN',monthlyIdr:500000},updatedAt:'x'}]}} as never);
 render(<RecurringBills kind="fixed" cash={[]} accounts={[account]}/>);await screen.findByText(/1 belum dibayar/);expect(await db.cashTransactions.count()).toBe(0);
 fireEvent.click(screen.getByRole('button',{name:'Catat Bayar'}));const box=await screen.findByRole('dialog');fireEvent.change(within(box).getByLabelText(/Jumlah dibayar/),{target:{value:'525000'}});fireEvent.submit(box.querySelector('form')!);
 await waitFor(()=>expect(app.notify).toHaveBeenCalled());expect(await db.cashTransactions.toArray()).toMatchObject([{id:billId(row,'fixed',getJakartaToday().slice(0,7)),amountIdr:525000,type:'PENGELUARAN',accountId:'kas'}]);
 cleanup();render(<RecurringBills kind="fixed" cash={await db.cashTransactions.toArray()} accounts={[account]}/>);await screen.findByText('Semua sudah dibayar');
});
