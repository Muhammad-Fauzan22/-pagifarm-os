import {describe,expect,it} from 'vitest';
import {monitoringRecap,recapHint} from '@/domain/monitoringRecap';
import type {MonitoringLog} from '@/types/entities';
const log=(areaId:string,day:string,time:string,v:Partial<MonitoringLog>)=>({id:areaId+day+time,areaId,inspectionDate:day,inspectionTime:time,measurementVersion:2,...v}) as MonitoringLog;
describe('rekap monitoring',()=>{
 const logs=[
  log('a','2026-12-01','07:00',{phBefore:6,phAfter:6,ppmBefore:1000,ppmAfter:1100,nutrientAddedMl:100}),
  log('a','2026-12-02','07:00',{phBefore:6.8,phAfter:6,ppmBefore:1000,ppmAfter:1000,phDownAddedMl:10,notes:'Hujan deras'}),
  log('b','2026-12-01','07:00',{phBefore:6,phAfter:6}),
  log('b','2026-12-02','07:00',{phBefore:6.1,phAfter:6.1}),
 ];
 it('menghitung laju di antara pemeriksaan dan mengurutkan yang paling cepat berubah',()=>{
  const rows=monitoringRecap(logs,[],[],'meja');
  expect(rows.map(r=>r.areaId)).toEqual(['a','b']);
  expect(rows[0].phSwingPerDay).toBeCloseTo(0.8);expect(rows[0].ppmTrendPerDay).toBeCloseTo(-100);
  expect(rows[0].nutrient).toEqual({value:100,missing:1});expect(rows[0].down.value).toBe(10);
  expect([rows[0].phMin,rows[0].phMax]).toEqual([6,6.8]);
  expect(recapHint(rows[0])).toContain('hujan');expect(recapHint(rows[1])).toBe('Stabil');
 });
 it('melewati jeda panjang dan jam kosong, dan tidak menebak dari data kosong',()=>{
  const rows=monitoringRecap([log('a','2026-12-01','07:00',{phAfter:6}),log('a','2026-12-09','07:00',{phBefore:7,phAfter:7}),log('a','2026-12-10','',{phBefore:6})],[],[],'meja');
  expect(rows[0].phSwingPerDay).toBeNull();expect(recapHint(rows[0])).toBe('Belum cukup data');
 });
 it('suhu air dirata-rata, air dijumlahkan, dan yang tidak dicatat tetap kosong',()=>{
  const rows=monitoringRecap([log('a','2026-12-01','07:00',{phAfter:6,waterTempC:26,waterAddedL:10,weather:'HUJAN'}),log('a','2026-12-02','07:00',{phAfter:6,waterTempC:29}),log('b','2026-12-02','07:00',{phAfter:6})],[],[],'meja');
  expect(rows.find(r=>r.areaId==='a')).toMatchObject({waterTempC:27.5,waterAddedL:10,rainNotes:1});expect(rows.find(r=>r.areaId==='b')).toMatchObject({waterTempC:null,waterAddedL:null});
 });
 it('menghormati periode',()=>expect(monitoringRecap(logs,[],[],'meja',{start:'2026-12-02',end:'2026-12-02'})[0].records).toBe(1));
});
