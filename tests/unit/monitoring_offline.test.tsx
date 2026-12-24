import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {db} from '@/repositories/local/db';
import {createMonitoringLogV2Tx} from '@/repositories/local/engine';
import {emptyMonitoringConditions,parseMeasurementForm,emptyMeasurementForm,type MonitoringV2Input} from '@/domain/monitoringMeasurements';
import {flushPending,readPending,saveMonitoring} from '@/features/monitoring/outbox';
import {PendingMonitoringCard,PendingMonitoringSender} from '@/features/monitoring/PendingMonitoring';
import type {GrowingArea,StaffProfile} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
const net=vi.hoisted(()=>({mode:'mati' as 'mati'|'hidup'|'jawabanHilang'|'bentrok',calls:0,Rejected:class extends Error{constructor(m:string,readonly status:number){super(m);}}}));
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},notify:vi.fn(),isOnline:true}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
vi.mock('@/app/serverReady',()=>({serverReady:true}));
vi.mock('@/repositories/cloud/client',()=>({isCloud:true,ServerRejected:net.Rejected}));
vi.mock('@/repositories/local/store',()=>({createMonitoringLogV2Tx:async(v:never,a:never)=>{
 net.calls++;if(net.mode==='mati')throw new TypeError('Failed to fetch');
 if(net.mode==='bentrok'){net.mode='hidup';throw new net.Rejected('Data telah berubah.',409);}
 const {createMonitoringLogV2Tx:server}=await import('@/repositories/local/engine');let done;try{done=await server(v,a);}catch(e){throw new net.Rejected((e as Error).message,400);}
 if(net.mode==='jawabanHilang')throw new TypeError('Failed to fetch');return done;}}));
const actor=app.currentUser as StaffProfile,area=(id:string)=>({id,code:id.toUpperCase(),isArchived:false,verificationStatus:'verified',areaFunction:'grow'}) as unknown as GrowingArea;
const note=(o:object={})=>({inspectionDate:getJakartaToday(),shift:'PAGI',areaId:'m1',...emptyMonitoringConditions(),...parseMeasurementForm({...emptyMeasurementForm(),phAfter:'6'}),...o}) as MonitoringV2Input;
beforeEach(async()=>{localStorage.clear();net.mode='mati';net.calls=0;for(const t of db.tables)await t.clear();await db.staff.add(actor);await db.areas.bulkAdd([area('m1'),area('m2')]);});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('internet mati, simpan, lalu hidup: terkirim satu kali dengan jam pencatatan aslinya',async()=>{
 expect(await saveMonitoring(note(),actor,true)).toBe('ditunda');expect(await db.monitoringLogs.count()).toBe(0);const [p]=readPending('qa');
 await expect(saveMonitoring(note(),actor,true)).rejects.toThrow(/sudah dicatat/);expect(readPending('orang-lain')).toEqual([]);
 net.mode='hidup';expect(await Promise.all([flushPending(actor),flushPending(actor)])).toEqual([1,1]);expect(await flushPending(actor)).toBe(0);
 expect(await db.monitoringLogs.toArray()).toMatchObject([{id:p.input.requestId,areaId:'m1',phAfter:6}]);expect(readPending('qa')).toEqual([]);
});
it('server sudah menyimpan tetapi jawabannya hilang: tidak menjadi dua catatan',async()=>{
 net.mode='jawabanHilang';expect(await saveMonitoring(note(),actor,false)).toBe('ditunda');expect(await db.monitoringLogs.count()).toBe(1);net.mode='hidup';expect(await flushPending(actor)).toBe(1);expect(await db.monitoringLogs.count()).toBe(1);
 net.mode='bentrok';expect(await saveMonitoring(note({areaId:'m2'}),actor,false)).toBe('terkirim');
});
it('yang ditolak server tetap terlihat bersama alasannya, dan yang lain tetap terkirim',async()=>{
 await saveMonitoring(note(),actor,true);await saveMonitoring(note({areaId:'m2'}),actor,true);await createMonitoringLogV2Tx(note(),{...actor,id:'lain'});
 app.isOnline=false;const page=render(<PendingMonitoringCard areas={[area('m1'),area('m2')]}/>);expect(screen.getByText('2 catatan belum terkirim')).toBeTruthy();net.mode='hidup';await flushPending(actor);
 await screen.findByText(/Ditolak:.*sudah tercatat/);expect(screen.getByText('1 catatan belum terkirim')).toBeTruthy();page.unmount();
 app.isOnline=true;vi.spyOn(window,'confirm').mockReturnValue(true);render(<PendingMonitoringCard areas={[area('m1')]}/>);fireEvent.click(screen.getByRole('button',{name:'Buang'}));await waitFor(()=>expect(readPending('qa')).toEqual([]));
 await expect(saveMonitoring(note(),actor,false)).rejects.toThrow(/sudah tercatat/);expect(readPending('qa')).toEqual([]);
});
it('terkirim sendiri saat aplikasi terhubung lagi',async()=>{
 await saveMonitoring(note(),actor,true);net.mode='hidup';render(<PendingMonitoringSender/>);await waitFor(()=>expect(app.notify).toHaveBeenCalledWith('1 catatan monitoring yang tertunda sudah terkirim.'),{timeout:5000});expect(await db.monitoringLogs.count()).toBe(1);
});
it('jam pencatatan memakai jam di HP saat mencatat, bukan saat terkirim',async()=>{
 const saved=await createMonitoringLogV2Tx({...note(),requestId:crypto.randomUUID(),recordedAt:getJakartaToday()+'T00:00:00.000+07:00'.replace('+07:00','Z')},actor);expect(saved).not.toHaveProperty('recordedAt');expect(saved.inspectionTime).toMatch(/^\d\d:\d\d$/);
});
