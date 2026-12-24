import 'fake-indexeddb/auto';
import {afterEach,beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {monitoringRound,roundAreas} from '@/domain/monitoringRound';
import {areaLabelsPdf,areaUrl} from '@/services/reporting/areaLabels';
import {AreaDetailPage} from '@/features/area-detail/AreaDetailPage';
import {MonitoringPage} from '@/features/monitoring/MonitoringPage';

const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
beforeAll(async()=>{const data=generateDemoDataset() as unknown as Record<string,object[]|object>;for(const t of db.tables){const rows=data[t.name];if(rows)await t.bulkPut(Array.isArray(rows)?rows:[rows]);}await db.staff.put({...(await db.staff.toArray())[0],id:'qa',role:'OWNER',isActive:true});await db.monitoringLogs.clear();});
vi.setConfig({testTimeout:30000});vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
afterEach(()=>{cleanup();vi.clearAllMocks();});

it('label tidak pernah mencetak alamat laptop',()=>{expect(areaUrl('a 1','http://localhost:5190')).toBe('https://pagifarm-os.netlify.app/meja/a%201');expect(areaUrl('x','https://contoh.id')).toBe('https://contoh.id/meja/x');});
it('lembar label menjadi PDF',async()=>{const blob=await areaLabelsPdf((await db.areas.toArray()).slice(0,13));expect(blob.type).toBe('application/pdf');expect(blob.size).toBeGreaterThan(5000);});
it('putaran melewati meja yang sudah dicatat dan kembali ke awal',async()=>{
 const areas=await db.areas.toArray(),list=roundAreas(areas),log=(i:number)=>({areaId:list[i].id,inspectionDate:'2026-12-24',shift:'PAGI'}) as never;
 expect(monitoringRound(areas,[log(1)],'2026-12-24','PAGI',list[0].id)).toMatchObject({done:1,total:list.length,next:list[2]});
 expect(monitoringRound(areas,[log(0)],'2026-12-24','PAGI',list.at(-1)!.id).next).toBe(list[1]);
 expect(monitoringRound(areas,[log(1)],'2026-12-24','SORE',list[0].id).next).toBe(list[1]);
 expect(monitoringRound(areas,list.map((_,i)=>log(i)),'2026-12-24','PAGI',list[0].id).next).toBeUndefined();
});
it('simpan lalu lanjut ke meja berikutnya tanpa menutup formulir',async()=>{
 const list=roundAreas(await db.areas.toArray());
 render(<MemoryRouter initialEntries={['/monitoring?action=new&area='+list[0].id]}><MonitoringPage/></MemoryRouter>);const box=await screen.findByRole('dialog');
 fireEvent.change(document.getElementById('measurement-phBefore')!,{target:{value:'6,1'}});fireEvent.click(within(box).getByRole('button',{name:'Simpan, lanjut '+list[1].code}));
 await waitFor(async()=>expect(await db.monitoringLogs.count()).toBe(1));await waitFor(()=>expect(within(box).getByLabelText<HTMLSelectElement>(/^Meja/).value).toBe(list[1].id));
 expect(document.getElementById('measurement-phBefore')).toHaveProperty('value','');expect(within(box).getByRole('status').textContent).toMatch(/^1 dari/);
 fireEvent.change(document.getElementById('measurement-phBefore')!,{target:{value:'6,2'}});fireEvent.click(within(box).getByRole('button',{name:'Simpan'}));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect((await db.monitoringLogs.toArray()).map(l=>[l.areaId,l.phBefore])).toEqual(expect.arrayContaining([[list[0].id,6.1],[list[1].id,6.2]]));
});
it('kode QR membuka meja yang benar, dan label lama diberi penjelasan',async()=>{
 const a=roundAreas(await db.areas.toArray())[0],at=(url:string)=>render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/meja/:id" element={<AreaDetailPage/>}/></Routes></MemoryRouter>);
 at('/meja/'+a.id);await screen.findByRole('heading',{name:'Meja '+a.code});expect(screen.getByRole('button',{name:'Catat monitoring'})).toHaveProperty('disabled',false);
 cleanup();at('/meja/tidak-ada');await screen.findByText('Meja tidak ditemukan');
});
