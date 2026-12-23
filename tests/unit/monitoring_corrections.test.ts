import 'fake-indexeddb/auto';
import {beforeEach,describe,expect,it} from 'vitest';
import {db} from '@/repositories/local/db';
import {createMonitoringLogV2Tx} from '@/repositories/local/engine';
import {correctMonitoringTx} from '@/repositories/local/monitoringCorrectionEngine';
import {emptyMeasurementForm,emptyMonitoringConditions,monitoringReadings,parseMeasurementForm,monitoringPhaseDailyTrend} from '@/domain/monitoringMeasurements';
import {monitoringPlantLabel} from '@/domain/monitoringHistory';
import type {GrowingArea,StaffProfile,MonitoringLog} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
const actor={id:'qa-owner',fullName:'QA Owner',role:'OWNER',isActive:true} as StaffProfile;
const op={...actor,id:'qa-op',role:'OPERATOR'} as StaffProfile;
const area={id:'qa-area',code:'QA',name:'QA Test',verificationStatus:'verified',isArchived:false} as GrowingArea;
const newRow=()=>createMonitoringLogV2Tx({inspectionDate:getJakartaToday(),shift:'PAGI',areaId:area.id,...emptyMonitoringConditions(),...parseMeasurementForm({...emptyMeasurementForm(),phBefore:'6.1',ppmBefore:'700',phAfter:'6.3'})},op);
describe('audited monitoring corrections',()=>{
 beforeEach(async()=>{await db.monitoringLogs.clear();await db.areas.clear();await db.auditLogs.clear();await db.areas.put(area);});
 it('corrects native row in place, preserves source and old reading, idempotent replay, rejects stale and another operator',async()=>{
  const row=await newRow();const patch={id:row.id,expectedUpdatedAt:row.updatedAt,requestId:generateId(),reason:'Kesalahan input QA',fields:{phAfter:6.5}};
  await expect(correctMonitoringTx(patch,{...op,id:'other'})).rejects.toMatchObject({status:403});
  const updated=await correctMonitoringTx(patch,op);expect(updated.employeeId).toBe(op.id);expect(updated.createdAt).toBe(row.createdAt);
  expect(updated.correctionHistory?.[0]).toMatchObject({before:{phAfter:6.3},after:{phAfter:6.5},actorId:op.id});expect(monitoringReadings(updated).phAfter).toBe(6.5);
  expect((await correctMonitoringTx(patch,op)).updatedAt).toBe(updated.updatedAt);
  await expect(correctMonitoringTx({...patch,requestId:generateId(),fields:{phAfter:6.7}},actor)).rejects.toMatchObject({status:409});
  expect(await db.monitoringLogs.count()).toBe(1);expect(await db.auditLogs.count()).toBe(2);
 });
 it('historical source untouched; old phase stays separate and effective after/correction included just once',async()=>{
  const row=await newRow();const historical={...row,id:'legacy',measurementVersion:undefined,ph:5.8,ppm:600,phBefore:undefined,phAfter:undefined,ppmBefore:undefined,ppmAfter:undefined,historicalSource:{fileSha:'qa-only',sheet:'Test sheet',row:8,phAfter:6.3,ppmAfter:800,abMixMl:10,plantConditionRaw:'Catatan lama'}} as MonitoringLog;
  await db.monitoringLogs.clear();await db.monitoringLogs.put(historical);
  const patch={id:historical.id,expectedUpdatedAt:historical.updatedAt,requestId:generateId(),reason:'Verifikasi arsip QA',fields:{phAfter:6.6,plantCondition:'SEHAT' as const}};
  await expect(correctMonitoringTx(patch,op)).rejects.toMatchObject({status:403});
  const updated=await correctMonitoringTx(patch,actor);
  expect(updated.historicalSource).toEqual(historical.historicalSource);expect(monitoringReadings(updated)).toMatchObject({legacyPh:5.8,legacyPpm:600,phBefore:null,phAfter:6.6,ppmAfter:800,nutrientAddedMl:10});expect(monitoringPlantLabel(updated)).toBe('SEHAT');
  expect(monitoringPhaseDailyTrend(await db.monitoringLogs.toArray())[0]).toMatchObject({phAfter:6.6,legacyPh:5.8});expect(await db.monitoringLogs.count()).toBe(1);
 });
 it('rejects bad values, fabricated phase on native rows, duplicate area-date-shift, and unknown keys',async()=>{
  const row=await newRow();await db.monitoringLogs.put({...row,id:'other-row',shift:'SORE'});
  const patch={id:row.id,expectedUpdatedAt:row.updatedAt,requestId:generateId(),reason:'Uji validasi',fields:{phAfter:15}};
  await expect(correctMonitoringTx(patch,actor)).rejects.toThrow();
  await expect(correctMonitoringTx({...patch,fields:{ph:4}},actor)).rejects.toThrow('fase');
  await expect(correctMonitoringTx({...patch,fields:{shift:'SORE'}},actor)).rejects.toThrow('sudah ada');
  await expect(correctMonitoringTx({...patch,fields:{employeeId:'fake'}} as never,actor)).rejects.toThrow();
  expect((await db.monitoringLogs.get(row.id))?.correctionHistory).toBeUndefined();
 });
});
