import 'fake-indexeddb/auto';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { db } from '@/repositories/local/db';
import { createMonitoringLogV2Tx } from '@/repositories/local/engine';
import { emptyMeasurementForm, emptyMonitoringConditions, parseMeasurementForm } from '@/domain/monitoringMeasurements';
import type { GrowingArea } from '@/types/entities';
import { getJakartaToday } from '@/utils/format';

const actor = {id:'test-user',fullName:'Operator uji',role:'OPERATOR' as const};
const area = {id:'test-area',code:'TEST',name:'Area pengujian',verificationStatus:'verified',isArchived:false} as GrowingArea;
const input = () => ({inspectionDate:getJakartaToday(),shift:'PAGI' as const,areaId:area.id,...emptyMonitoringConditions(),...parseMeasurementForm({...emptyMeasurementForm(),phBefore:'6.1',ppmBefore:'700',nutrientAddedMl:'12',phUpAddedMl:'0',phAfter:'6.4',ppmAfter:'900'})});
describe('monitoring V2 transaction (isolated test IndexedDB)',()=>{
  beforeEach(async()=>{await db.areas.clear();await db.monitoringLogs.clear();await db.auditLogs.clear();await db.areas.put(area);});
  afterEach(async()=>{await db.areas.clear();await db.monitoringLogs.clear();await db.auditLogs.clear();});
  it('persists all measured values and audit together, not fabricated conditions', async()=>{
    const result=await createMonitoringLogV2Tx(input(),actor);
    expect(await db.monitoringLogs.get(result.id)).toMatchObject({measurementVersion:2,employeeId:actor.id,phBefore:6.1,ppmBefore:700,phAfter:6.4,ppmAfter:900,nutrientAddedMl:12,phUpAddedMl:0,phDownAddedMl:null,ph:null,ppm:null,waterLevel:null,pumpCondition:'TIDAK_TERCATAT'});
    expect(result.inspectionTime).toMatch(/^\d{2}:\d{2}$/);
    expect(await db.auditLogs.count()).toBe(1);
  });
  it('rejects concurrent same-area/day/shift submissions atomically',async()=>{
    const result=await Promise.allSettled([createMonitoringLogV2Tx(input(),actor),createMonitoringLogV2Tx(input(),actor)]);
    expect(result.filter(x=>x.status==='fulfilled')).toHaveLength(1);
    expect(await db.monitoringLogs.count()).toBe(1);
    expect(await db.auditLogs.count()).toBe(1);
  });
  it('rejects a provisional area and malformed input without persistence', async()=>{
    await db.areas.update(area.id,{verificationStatus:'provisional'});
    await expect(createMonitoringLogV2Tx(input(),actor)).rejects.toThrow();
    await db.areas.update(area.id,{verificationStatus:'verified'});
    await expect(createMonitoringLogV2Tx({...input(),phAfter:15},actor)).rejects.toThrow();
    expect(await db.monitoringLogs.count()).toBe(0);
    expect(await db.auditLogs.count()).toBe(0);
  });
  it('does not fabricate inspection clock for a past date',async()=>{
    const row=await createMonitoringLogV2Tx({...input(),inspectionDate:'2026-08-14'},actor);
    expect(row.inspectionTime).toBe('');
  });
});
