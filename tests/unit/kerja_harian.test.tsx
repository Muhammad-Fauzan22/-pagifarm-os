import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {nextDue,stepsFromText} from '@/domain/taskRepeat';
import {waterProblems} from '@/domain/waterLimits';
import {cropLimitsSchema} from '@/domain/validation';
import {createTaskTx} from '@/repositories/local/engine';
import {setTaskStatusTx,setTaskStepTx} from '@/repositories/local/taskRowEngine';
import {addCalendarDays,getJakartaToday} from '@/utils/format';
import {jakartaDateTime} from '@/domain/coordination';
import type {StaffProfile} from '@/types/entities';
import {TasksPage} from '@/features/tasks/TasksPage';
import {MonitoringPage} from '@/features/monitoring/MonitoringPage';
import {CropsPage} from '@/features/crops/CropsPage';

const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
vi.setConfig({testTimeout:90000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
const owner=app.currentUser as unknown as StaffProfile,worker={...owner,id:'w',role:'OPERATOR'} as StaffProfile,today=getJakartaToday();
beforeEach(async()=>{for(const t of db.tables)await t.clear();const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}await db.staff.bulkPut([{...(await db.staff.toArray())[0],...owner},{...(await db.staff.toArray())[0],...worker}]);await db.monitoringLogs.clear();});
afterEach(()=>{cleanup();vi.clearAllMocks();});

it('jadwal berikutnya tidak menumpuk hari yang terlewat dan tanggal 31 kembali lagi',()=>{
 expect(nextDue('2026-12-24',{every:'HARIAN',day:24},'2026-12-24')).toBe('2026-12-25');expect(nextDue('2026-12-20',{every:'HARIAN',day:20},'2026-12-24')).toBe('2026-12-25');
 expect(nextDue('2026-12-30',{every:'MINGGUAN',day:30},'2026-12-24')).toBe('2027-01-06');
 expect(nextDue('2027-01-31',{every:'BULANAN',day:31},'2027-01-31')).toBe('2027-02-28');expect(nextDue('2027-02-28',{every:'BULANAN',day:31},'2027-02-28')).toBe('2027-03-31');expect(nextDue('2026-12-31',{every:'BULANAN',day:31},'2026-12-31')).toBe('2027-01-31');
 expect(stepsFromText('A\n\n B ',[{text:'B',done:true}])).toEqual([{text:'A',done:false},{text:'B',done:true}]);
});
const routine=()=>createTaskTx({title:'Cek pompa',assignedToId:'w',startDate:today,dueDate:today,dueTime:'23:59',reminderAt:jakartaDateTime(today,'22:59'),priority:'SEDANG',status:'BELUM_DIKERJAKAN',isRecurring:true,repeat:{every:'HARIAN',day:1},steps:[{text:'Matikan',done:false},{text:'Bersihkan',done:false}]},owner);
it('tugas rutin yang selesai membuat satu jadwal baru saja, dengan langkah dan pengingat baru',async()=>{
 const t=await routine(),series=()=>db.tasks.filter(x=>x.title==='Cek pompa').toArray();await setTaskStepTx(t.id,0,true,worker);
 await setTaskStatusTx(t.id,'SELESAI',worker);await setTaskStatusTx(t.id,'BELUM_DIKERJAKAN',worker);await setTaskStatusTx(t.id,'SELESAI',worker);
 const rows=await series();expect(rows).toHaveLength(2);const next=rows.find(r=>r.id!==t.id)!;
 expect(next).toMatchObject({dueDate:addCalendarDays(today,1),seriesId:t.id,status:'BELUM_DIKERJAKAN',steps:[{done:false},{done:false}],reminderAt:jakartaDateTime(addCalendarDays(today,1),'22:59')});
 await setTaskStatusTx(next.id,'SELESAI',worker);expect((await series()).map(r=>r.dueDate).sort()).toEqual([0,1,2].map(n=>addCalendarDays(today,n)));
});
it('petugas lain tidak bisa mencentang atau menyelesaikan tugas itu',async()=>{
 const t=await routine(),other={...worker,id:'x'};await expect(setTaskStepTx(t.id,0,true,other)).rejects.toMatchObject({status:403});await expect(setTaskStatusTx(t.id,'SELESAI',other)).rejects.toMatchObject({status:403});
 await expect(setTaskStepTx(t.id,9,true,worker)).rejects.toMatchObject({status:400});
});
it('batas aman memakai pembacaan terakhir dan diam bila batasnya kosong',()=>{
 const base={areas:[{id:'m',code:'A1'}],cycles:[{areaId:'m',cropVarietyId:'v',status:'SIAP_PANEN'}],crops:[{id:'v',phMin:5.5,phMax:6.5,ppmMin:null,ppmMax:1000}],logs:[] as object[]};
 const log=(o:object)=>({areaId:'m',inspectionDate:today,inspectionTime:'07:00',shift:'PAGI',measurementVersion:2,phBefore:null,phAfter:null,ppmBefore:null,ppmAfter:null,...o}),run=(logs:object[],o:object={})=>waterProblems({...base,...o,logs} as never,today);
 expect(run([log({phBefore:7,phAfter:6})])).toEqual([]);expect(run([log({phBefore:7})])[0].text).toBe('pH 7,0, di atas 6,5');
 expect(run([log({phBefore:7}),log({phBefore:6,shift:'SORE',inspectionTime:''})])).toEqual([]);expect(run([log({ppmBefore:1200})])[0].text).toContain('PPM 1.200, di atas 1.000');
 expect(run([log({phBefore:9,inspectionDate:addCalendarDays(today,-5)})])).toEqual([]);expect(run([log({phBefore:9})],{crops:[{id:'v',phMin:null,phMax:null}]})).toEqual([]);
 expect(cropLimitsSchema.safeParse({phMin:7,phMax:6}).success).toBe(false);
});
it('tugas rutin dibuat dari formulir dan langkahnya bisa dicentang',async()=>{
 render(<MemoryRouter><TasksPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:/Tambah Tugas/}));let box=await screen.findByRole('dialog');
 fireEvent.change(within(box).getByLabelText('Judul Tugas'),{target:{value:'Servis pompa'}});const pic=within(box).getByLabelText(/PIC|Petugas|Penanggung|Ditugaskan/) as HTMLSelectElement;expect(pic.value).toBe('');fireEvent.change(pic,{target:{value:pic.options[1].value}});fireEvent.change(within(box).getByLabelText('Ulangi'),{target:{value:'MINGGUAN'}});fireEvent.change(within(box).getByLabelText(/^Langkah kerja/),{target:{value:'Matikan\nBersihkan'}});
 fireEvent.click(within(box).getByRole('button',{name:'Simpan Tugas'}));await waitFor(async()=>expect((await db.tasks.filter(t=>t.title==='Servis pompa').first())?.repeat?.every).toBe('MINGGUAN'));
 const row=await screen.findByText(/Setiap minggu · 0 dari 2 langkah/);fireEvent.click(row);box=await screen.findByRole('dialog');fireEvent.click(within(box).getByRole('checkbox',{name:'Bersihkan'}));
 await waitFor(async()=>expect((await db.tasks.filter(t=>t.title==='Servis pompa').first())?.steps).toEqual([{text:'Matikan',done:false},{text:'Bersihkan',done:true}]));
});
it('suhu, air, dan cuaca ikut tersimpan dan cuaca tetap untuk meja berikutnya',async()=>{
 render(<MemoryRouter initialEntries={['/monitoring?action=new']}><MonitoringPage/></MemoryRouter>);const box=await screen.findByRole('dialog'),set=(l:string,value:string)=>fireEvent.change(within(box).getByLabelText(l),{target:{value}});
 fireEvent.change(document.getElementById('measurement-phBefore')!,{target:{value:'6,1'}});set('Suhu air (°C)','27,5');set('Air ditambah (liter)','20');set('Cuaca','HUJAN');fireEvent.click(within(box).getByRole('button',{name:/^Simpan, lanjut/}));
 await waitFor(async()=>expect((await db.monitoringLogs.toArray())[0]).toMatchObject({waterTempC:27.5,waterAddedL:20,weather:'HUJAN',phBefore:6.1}));
 await waitFor(()=>expect((within(box).getByLabelText('Suhu air (°C)') as HTMLInputElement).value).toBe(''));expect((within(box).getByLabelText('Cuaca') as HTMLSelectElement).value).toBe('HUJAN');
});
it('komoditas baru tidak mengisi batas aman sendiri dan menolak batas terbalik',async()=>{
 render(<MemoryRouter><CropsPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:/Tambah Varietas/}));const box=await screen.findByRole('dialog'),set=(l:string,value:string)=>fireEvent.change(within(box).getByLabelText(l),{target:{value}});
 set('Nama Komoditas','Uji');set('Nama Varietas','Uji Batas');set('pH terendah','7');set('pH tertinggi','6');fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));await waitFor(()=>expect(app.notify).toHaveBeenCalledWith(expect.stringContaining('pH terendah'),'error'));
 set('pH terendah','');set('pH tertinggi','');fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));await waitFor(async()=>expect(await db.crops.filter(c=>c.varietyName==='Uji Batas').first()).toMatchObject({phMin:null,ppmMax:null}));
});
