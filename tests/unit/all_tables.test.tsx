import 'fake-indexeddb/auto';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import type {ReactElement} from 'react';
import type {NurseryBatch,PlantingCycle,TrainingEvent} from '@/types/entities';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {AuditPage} from '@/features/audit/AuditPage';
import {CropsPage} from '@/features/crops/CropsPage';
import {CustomersPage} from '@/features/customers/CustomersPage';
import {FinancialAccountsPanel} from '@/features/finance/FinancialAccountsPanel';
import {FinancePage} from '@/features/finance/FinancePage';
import {ForecastingPage} from '@/features/forecasting/ForecastingPage';
import {GrowingAreasPage} from '@/features/growing-areas/GrowingAreasPage';
import {HarvestingPage} from '@/features/harvesting/HarvestingPage';
import {InventoryPage} from '@/features/inventory/InventoryPage';
import {MonitoringPage} from '@/features/monitoring/MonitoringPage';
import {NurseryPage} from '@/features/nursery/NurseryPage';
import {PackingPage} from '@/features/packing/PackingPage';
import {PlantingPage} from '@/features/planting/PlantingPage';
import {PurchasingPage} from '@/features/purchasing/PurchasingPage';
import {ReceivablesPage} from '@/features/receivables/ReceivablesPage';
import {SalesPage} from '@/features/sales/SalesPage';
import {TrainingPage} from '@/features/training/TrainingPage';
import {UsersPage} from '@/features/user-management/UsersPage';
import {WorktablePanel} from '@/features/worktables/WorktablePanel';

const {notify,user}=vi.hoisted(()=>({notify:vi.fn(),user:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'}}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>({currentUser:user,can:()=>true,notify,isOnline:true,dataMode:'demo'})}));
beforeAll(async()=>{
 const data=generateDemoDataset() as unknown as Record<string,object[]|object>;
 for(const table of db.tables){const rows=data[table.name];if(rows)await table.bulkPut(Array.isArray(rows)?rows:[rows]);}
 // Pesanan dan pembelian contoh dibuat sebagai draf baru supaya aturan kuncinya ikut teruji.
 await db.settings.toCollection().modify(s=>{s.worktables={facilities:[{id:crypto.randomUUID(),updatedAt:'2025-03-01T00:00:00Z',values:{name:'Pompa',qty:1,condition:'Baik'}}]};});
 await db.trainingEvents.put({id:crypto.randomUUID(),title:'Pelatihan uji',syllabus:'',packageName:'Kustom',eventDate:'2025-03-01',participants:10,revenueIdr:1000000,expenseIdr:100000,teamFeeIdr:0,marketingBudgetIdr:0,primarySharePct:60,updatedAt:'2025-03-01T00:00:00Z'} as TrainingEvent);
 await db.nurseryBatches.toCollection().modify(b=>{b.recordingVersion=2;b.trayCount=b.trayCount??10;});
 await db.plantingCycles.toCollection().modify(c=>{Object.assign(c,{recordingVersion:2,status:'PINDAH_TANAM',isArchived:false});});
 await db.harvestRecords.toCollection().modify(h=>{Object.assign(h,{recordingVersion:2,gradeWeights:h.gradeWeights??{A:h.saleableWeightGrams,B:0,OFF:0,ROMPESAN:0},gradeDisposition:h.gradeDisposition??{A:'SALEABLE',B:'SALEABLE',OFF:'REJECT',ROMPESAN:'REJECT'}});});
 await db.salesOrders.toCollection().modify(o=>{Object.assign(o,{recordingVersion:2,orderStatus:'DIKONFIRMASI',paymentStatus:'BELUM_DIBAYAR',inventoryDispatched:false,actualDeliveryDate:undefined,dispatchEntries:undefined});});
 await db.purchases.toCollection().modify(p=>{Object.assign(p,{recordingVersion:2,paymentStatus:'BELUM_DIBAYAR',paidAmountIdr:0,inventoryReceived:false,receivedDate:undefined,receiptEntries:undefined,paymentEntries:undefined});});
});
afterEach(()=>{cleanup();vi.clearAllMocks();});

/** Nama halaman, isi, dan kolom yang minimal harus bisa diketik langsung. */
const pages:[string,ReactElement,string[]][]=[
 ['Persemaian',<NurseryPage/>,['Tanggal Semai','Komoditas','Meja Semai','Baki','Lot Benih','Catatan']],
 ['Penanaman',<PlantingPage/>,['Lubang','Area','Pindah Tanam','Tanaman Pindah','PIC','Catatan']],
 ['Panen',<HarvestingPage/>,['Tanggal','Grade A','Grade B','Off Grade','Rompesan','Catatan']],
 ['Pengemasan',<PackingPage/>,['Ukuran','Jumlah Pack','Susut','Catatan']],
 ['Monitoring',<MonitoringPage/>,['Tanggal & Jam','Shift','Area','Pompa','Tanaman','Catatan']],
 ['Persediaan',<InventoryPage/>,['SKU','Nama Item','Saldo Saat Ini','Minimum']],
 ['Pembelian dan pemasok',<PurchasingPage/>,['Tanggal','Pemasok','Barang','Catatan']],
 ['Penjualan',<SalesPage/>,['Tanggal','Pelanggan','Produk','Rencana Kirim','Catatan']],
 ['Pelanggan',<CustomersPage/>,['Nama Pelanggan','Kategori','Kontak','Alamat','Termin (hari)']],
 ['Piutang',<ReceivablesPage/>,[]],
 ['Pelatihan',<TrainingPage/>,['Tanggal','Program & Silabus','Peserta','Pendapatan','Total Biaya','Bagi Hasil']],
 ['Arus kas',<FinancePage view="cashflow"/>,[]],
 ['Akun kas',<FinancialAccountsPanel/>,['Nama akun','Jenis','Saldo awal','Status']],
 ['Komoditas',<CropsPage/>,['Varietas','Kategori','Semai (hr)','Panen (hr)','Target Bobot','Daya Hidup','Susut','Status Parameter']],
 ['Meja tanam',<GrowingAreasPage/>,['Kode','Nama','Zona','Instalasi','Kapasitas','Verifikasi']],
 ['Prakiraan panen',<ForecastingPage/>,[]],
 ['Pengguna',<UsersPage/>,[]],
 ['Riwayat aktivitas',<AuditPage/>,[]],
 ['Tabel kerja',<WorktablePanel group="facilities"/>,['Nama sarana','Jumlah','Kondisi']],
];
it.each(pages)('%s: setiap sel bisa diketik atau menjelaskan alasannya, tanpa formulir',async(_name,page,expected)=>{
 render(<MemoryRouter>{page}</MemoryRouter>);
 if(_name==='Pelatihan')fireEvent.click(await screen.findByRole('button',{name:'Terlaksana & Bisdev'}));
 await waitFor(()=>expect(document.querySelector('table')).not.toBeNull());
 if(expected.length)await waitFor(()=>expect(document.querySelector('tbody tr[data-row-id]')).not.toBeNull());
 const typed=new Set<string>(),report:string[]=[];
 for(const table of Array.from(document.querySelectorAll('table'))){
  expect(table.dataset.grid,'tabel belum memakai komponen bersama').toBeTruthy();
  const titles=Array.from(table.querySelectorAll('thead tr:last-child>th')).map(t=>t.textContent?.trim()??''),row=table.querySelector('tbody tr[data-row-id]');
  if(!row)continue;
  Array.from(row.children).forEach((td,i)=>{
   if(td.matches('.pf-select-cell,.pf-row-actions'))return;
   notify.mockClear();fireEvent.doubleClick(td);
   expect(document.querySelector('[role="dialog"]'),titles[i]+' membuka formulir').toBeNull();
   const field=td.querySelector('[data-cell] input,[data-cell] select');
   if(field){typed.add(titles[i]);fireEvent.keyDown(field,{key:'Escape'});}
   else expect(notify,titles[i]+' tidak bereaksi').toHaveBeenCalledWith(expect.any(String),'info');
   report.push(titles[i]+(field?'':' [kunci]'));
  });
 }
 if(process.env.PF_TABLE_REPORT)process.stdout.write('TABEL '+_name+': '+(report.join(', ')||'tanpa baris contoh')+'\n');
 expect([...typed]).toEqual(expect.arrayContaining(expected));
});

const change=async(label:RegExp,value:string)=>{
 fireEvent.doubleClick((await screen.findAllByRole('button',{name:label}))[0]);
 const input=document.querySelector<HTMLInputElement>('[data-cell] input')!;fireEvent.change(input,{target:{value}});fireEvent.keyDown(input,{key:'Enter'});
 await waitFor(()=>expect(document.querySelector('[data-cell] input'),document.querySelector('[data-cell] [role="alert"]')?.textContent??'').toBeNull());
};
it('mengubah sel benar-benar tersimpan dan total ikut dihitung ulang',async()=>{
 await db.crops.toCollection().modify({isActive:true});await db.customers.toCollection().modify({isActive:true});await db.suppliers.toCollection().modify({isActive:true});
 render(<MemoryRouter><SalesPage/></MemoryRouter>);await change(/^Ubah sel Harga /,'31000');
 await waitFor(async()=>{const o=(await db.salesOrders.toArray()).find(x=>x.items.some(i=>i.unitPriceIdr===31000));expect(o).toBeTruthy();expect(o!.totalIdr).toBe(o!.items.reduce((n,i)=>n+i.subtotalIdr,0)-o!.discountIdr+o!.deliveryFeeIdr);});
 cleanup();render(<MemoryRouter><PurchasingPage/></MemoryRouter>);await change(/^Ubah sel Harga /,'47000');
 await waitFor(async()=>expect((await db.purchases.toArray()).some(p=>p.items.some(i=>i.unitPriceIdr===47000&&i.subtotalIdr===Math.round(i.quantity*47000)))).toBe(true));
 cleanup();const before=await db.inventoryMovements.count();render(<MemoryRouter><InventoryPage/></MemoryRouter>);await change(/^Ubah sel Saldo /,'7');
 await waitFor(async()=>expect(await db.inventoryMovements.count()).toBe(before+1));
});

it('semai yang sudah dipindah menjelaskan alasannya dan bisa dihapus bersama catatan tanamnya',async()=>{
 const crop=(await db.crops.toArray())[0],nursery=(await db.areas.toArray()).find(a=>a.areaFunction==='nursery')!,bed=(await db.areas.toArray()).find(a=>a.areaFunction!=='nursery'&&a.capacityHoles)!;
 await db.staff.put({...(await db.staff.toArray())[0],id:'qa',isActive:true,role:'OWNER'});
 await db.areas.update(bed.id,{verificationStatus:'verified',occupiedHoles:20});
 const stamp='2025-03-01T00:00:00.000Z',base={cropVarietyId:crop.id,responsibleId:'qa',recordingVersion:2 as const,createdAt:stamp,updatedAt:stamp,notes:''};
 await db.nurseryBatches.put({...base,id:'sem-uji',batchCode:'SEM-UJI',nurseryAreaId:nursery.id,sowingDate:'2030-01-01',trayCount:1,seedsSown:null,successfulSeedlings:null,transplantedSeedlings:20,rejectedSeedlings:null} as unknown as NurseryBatch);
 await db.plantingCycles.put({...base,id:'tnm-uji',batchCode:'TNM-UJI',nurseryBatchId:'sem-uji',areaId:bed.id,sowingDate:'2030-01-01',transplantDate:'2030-01-20',occupiedHoles:20,transplantedPlants:20,status:'PINDAH_TANAM',varietyNameSnapshot:crop.varietyName,isArchived:false} as unknown as PlantingCycle);
 render(<MemoryRouter><NurseryPage/></MemoryRouter>);
 fireEvent.click(await screen.findByRole('button',{name:'Menu SEM-UJI'}));fireEvent.click(screen.getByRole('menuitem',{name:/Hapus baris/}));
 expect(screen.getByText(/sudah dipindah ke meja tanam: TNM-UJI/)).toBeInTheDocument();expect(screen.getByRole('link',{name:'Buka Penanaman'})).toHaveAttribute('href','/penanaman?cari=TNM-UJI');
 fireEvent.click(screen.getByLabelText(/Hapus sekalian/));fireEvent.click(screen.getByText('Ya, hapus'));
 await waitFor(()=>expect(screen.queryByRole('dialog'),document.querySelector('[role="dialog"]')?.textContent??'').toBeNull());
 expect(await db.nurseryBatches.get('sem-uji')).toBeUndefined();expect(await db.plantingCycles.get('tnm-uji')).toBeUndefined();expect((await db.areas.get(bed.id))!.occupiedHoles).toBe(0);
});
