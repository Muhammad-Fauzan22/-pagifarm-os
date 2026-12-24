import 'fake-indexeddb/auto';
import {afterEach,beforeAll,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {areaConditions} from '@/domain/areaCondition';
import {cropFlows} from '@/domain/cropFlow';
import {todayWork} from '@/domain/todayWork';
import {SOP_KEY,lastHandled,outsideCases,readSop,sopEntry} from '@/domain/waterSop';
import {WaterAdvice} from '@/features/monitoring/WaterAdvice';
import {WaterSopEditor} from '@/features/monitoring/WaterSopEditor';
import {MonitoringPage} from '@/features/monitoring/MonitoringPage';
import {PlantingPage} from '@/features/planting/PlantingPage';
import {agoText,getJakartaToday} from '@/utils/format';

const state=vi.hoisted(()=>({user:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},notify:vi.fn(),phone:false}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>({currentUser:state.user,can:()=>true,notify:state.notify,isOnline:true,dataMode:'demo'})}));
vi.mock('@/components/ui/usePhone',()=>({usePhone:()=>state.phone}));
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}await db.staff.put({...(await db.staff.toArray())[0],id:'qa',role:'OWNER',isActive:true});});
vi.setConfig({testTimeout:30000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
beforeEach(()=>{state.user.role='OWNER';state.phone=false;});afterEach(()=>{cleanup();vi.clearAllMocks();});
const T='2026-12-24',area=(id:string,v={})=>({id,code:id.toUpperCase(),areaFunction:'production',operationalStatus:'growing',occupiedHoles:5,verificationStatus:'verified',...v}),cycle=(id:string,areaId:string,v={})=>({id,batchCode:id,areaId,cropVarietyId:'s',varietyNameSnapshot:'Selada',status:'PINDAH_TANAM',sowingDate:'2026-11-20',transplantDate:'2026-12-01',originalEstimatedHarvestDate:'2027-01-05',...v}),log=(areaId:string,v={})=>({areaId,inspectionDate:T,inspectionTime:'07:10',shift:'PAGI',measurementVersion:2,pumpCondition:'LANCAR',...v}),crops=[{id:'s',varietyName:'Selada',phMin:5.5,phMax:6.5}] as never;
const limits={ph:{min:5.5,max:6.5},ppm:{min:null,max:1200}};

it('tiap meja punya satu keadaan, yang terpenting menang, alasan lain tetap tercantum',()=>{
 const areas=['a','b','c','d','e'].map(x=>area(x)).concat([area('k',{occupiedHoles:0}),area('n',{occupiedHoles:0,areaFunction:'nursery'})]) as never;
 const got=areaConditions({areas,crops,cycles:[cycle('1','a'),cycle('2','b'),cycle('3','c',{originalEstimatedHarvestDate:'2026-12-22'}),cycle('4','d'),cycle('5','e',{originalEstimatedHarvestDate:'2026-12-25'})] as never,
  logs:[log('a',{phBefore:7.2,pumpCondition:'MATI'}),log('b',{phAfter:6}),log('c'),log('d',{inspectionDate:'2026-12-20',pumpCondition:'MATI'}),log('e')] as never,incidents:[{areaId:'b',status:'SELESAI',riskLevel:'TINGGI',title:'lama'}] as never},T);
 expect([...got].map(([id,c])=>[id,c.key])).toEqual([['a','masalah'],['b','baik'],['c','lewat_panen'],['d','belum_dicatat'],['e','panen'],['k','kosong'],['n','semai']]);
 expect(got.get('a')!.reasons).toEqual(['Pompa mati','pH 7,2, di atas 6,5']);expect(got.get('e')!.reasons).toEqual(['Selada dipanen besok']);
 expect(areaConditions({areas,cycles:[cycle('1','a')] as never,logs:[log('a',{phBefore:7.2})] as never,incidents:[]},T).get('a')!.key).toBe('baik');
});

describe('langkah kebun',()=>{
 it('hanya memakai isian Pemilik dan catatan kejadian di meja yang sama',()=>{
  expect(outsideCases(7,1300,limits)).toEqual(['phTinggi','ppmTinggi']);expect(outsideCases(6,null,limits)).toEqual([]);
  const sop={phTinggi:' kabari Pak Uji: lalu ukur ',phRendah:'',ppmTinggi:'',ppmRendah:'cek tandon'};expect(readSop({[SOP_KEY]:sopEntry(sop)})).toEqual({...sop,phTinggi:'kabari Pak Uji: lalu ukur'});expect(()=>sopEntry({...sop,phRendah:'x'.repeat(401)})).toThrow('400');
  const logs=[log('a',{inspectionDate:'2026-12-10',phBefore:7.1,phDownAddedMl:15,phAfter:6.2}),log('a',{inspectionDate:'2026-12-12',phBefore:7.3}),log('b',{phBefore:8,phDownAddedMl:99,phAfter:6})] as never;
  expect(lastHandled(logs,'a','phTinggi',limits)).toBe('Terakhir begini, 10 Des 2026: ditambah pH Down 15 mL, pH dari 7,1 menjadi 6,2.');expect(lastHandled(logs,'a','phRendah',limits)).toBeNull();
 });
 it('Pemilik mengisi langkah, lalu petugas melihatnya; petugas tidak bisa mengubah',async()=>{
  const first=render(<WaterSopEditor/>);fireEvent.click(await screen.findByRole('button',{name:'Ubah langkah'}));fireEvent.change(screen.getByLabelText(/pH di atas/),{target:{value:'Ikuti lembar A'}});fireEvent.click(screen.getByRole('button',{name:'Simpan langkah'}));
  await waitFor(()=>expect(state.notify).toHaveBeenCalledWith('Langkah kebun disimpan.'));first.unmount();state.user.role='OPERATOR';
  render(<><WaterSopEditor/><WaterAdvice areaId="a" ph={7} ppm={1300} limits={limits} logs={[]}/></>);const box=await screen.findByRole('region',{name:'Yang perlu dilakukan'});
  await within(box).findByText('Ikuti lembar A');expect(within(box).getByText(/^Langkah sementara dari riset/)).toBeTruthy();expect(screen.queryByRole('button')).toBeNull();
 });
});

it('alur menyambung semai, tanam, dan panen tanpa menghitung dua kali',()=>{
 const batch=(id:string,v={})=>({id,batchCode:id,cropVarietyId:'s',nurseryAreaId:'n',sowingDate:'2026-12-10',successfulSeedlings:null,transplantedSeedlings:null,rejectedSeedlings:null,expectedTransplantDate:'2026-12-23',...v});
 const flows=cropFlows([batch('siap'),batch('habis',{successfulSeedlings:50,transplantedSeedlings:50}),batch('dipakai')] as never,[cycle('tumbuh','a',{nurseryBatchId:'dipakai'}),cycle('panen','b',{originalEstimatedHarvestDate:T}),cycle('tutup','c',{status:'SELESAI'})] as never,[{plantingCycleId:'panen',saleableWeightGrams:2500}] as never,T);
 expect(flows.map(f=>f.id)).toEqual(['siap','panen','tumbuh']);expect(flows[0].next?.to).toBe('/penanaman?action=new&semai=siap');expect(flows[1].steps.map(s=>s.state)).toEqual(['selesai','selesai','selesai','berjalan']);expect(flows[2].next).toBeUndefined();
});
it('halaman Penanaman menampilkan alur dan mengisi formulir dari batch semai',async()=>{
 const b=(await db.nurseryBatches.toArray())[0];render(<MemoryRouter initialEntries={['/penanaman?tampilan=alur']}><PlantingPage/></MemoryRouter>);expect((await screen.findAllByRole('list',{name:/^Perjalanan/})).length).toBeGreaterThan(0);cleanup();
 render(<MemoryRouter initialEntries={['/penanaman?action=new&semai='+b.id]}><PlantingPage/></MemoryRouter>);const box=await screen.findByRole('dialog');expect(within(box).getByLabelText<HTMLSelectElement>(/^Asal Batch/).value).toBe(b.id);
});

it('masalah penting ditulis satu per satu dengan waktu pembaruannya',()=>{
 const now=Date.parse('2026-12-24T03:00:00Z'),items=todayWork({today:T,shift:'PAGI',userId:'qa',allTasks:false,alerts:[{id:'alert-high-incident',severity:'danger',title:'dobel',detail:'',linkPath:'/temuan',category:''}],areas:[area('a')] as never,cycles:[cycle('1','a')] as never,crops,readings:[log('a',{phBefore:7.2})] as never,logs:[log('a')] as never,tasks:[],orders:[],customers:[],agenda:[],
  incidents:[{id:'i',areaId:'a',status:'BARU',riskLevel:'TINGGI',title:'Pipa bocor',detectedAt:'2026-12-23T01:00:00Z',updatedAt:'2026-12-24T02:35:00Z'}] as never},()=>true,now);
 expect(items.map(i=>[i.title,i.detail])).toEqual([['A: Pipa bocor','Temuan risiko tinggi · diperbarui 25 menit lalu'],['A: pH 7,2, di atas 6,5','Diukur hari ini pagi pukul 07.10']]);
 expect([agoText('2026-12-24T02:59:40Z',now),agoText('2026-12-23T16:30:00Z',now),agoText('2026-12-23T18:00:00Z',now),agoText('2026-12-20T03:00:00Z',now),agoText('',now)]).toEqual(['baru saja','kemarin','9 jam lalu','4 hari lalu','']);
});

describe('monitoring',()=>{
 it('di HP dibuka sebagai putaran meja, di laptop sebagai catatan',async()=>{
  state.phone=true;const p=render(<MemoryRouter initialEntries={['/monitoring']}><MonitoringPage/></MemoryRouter>);await screen.findByRole('progressbar',{name:'Kemajuan pencatatan'});p.unmount();state.phone=false;
  render(<MemoryRouter initialEntries={['/monitoring']}><MonitoringPage/></MemoryRouter>);expect(await screen.findByRole('button',{name:'Catatan harian'})).toHaveProperty('ariaPressed','true');
 });
 it('Lewati pindah meja tanpa menyimpan, dan hilang begitu ada angka yang diketik',async()=>{
  await db.monitoringLogs.where('inspectionDate').equals(getJakartaToday()).delete();const count=await db.monitoringLogs.count(),id=(await db.areas.toArray()).find(a=>!a.isArchived&&a.verificationStatus==='verified')!.id;
  render(<MemoryRouter initialEntries={['/monitoring?action=new&area='+id]}><MonitoringPage/></MemoryRouter>);const box=await screen.findByRole('dialog');fireEvent.click(within(box).getByRole('button',{name:'Lewati'}));
  await waitFor(()=>expect(within(box).getByLabelText<HTMLSelectElement>(/^Meja/).value).not.toBe(id));expect(await db.monitoringLogs.count()).toBe(count);
  fireEvent.change(document.getElementById('measurement-phBefore')!,{target:{value:'6'}});expect(within(box).queryByRole('button',{name:'Lewati'})).toBeNull();
 });
});
