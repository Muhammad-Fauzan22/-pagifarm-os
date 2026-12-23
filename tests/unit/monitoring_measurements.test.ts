import { describe, it, expect } from 'vitest';
import { emptyMeasurementForm, parseMeasurementForm, emptyMonitoringConditions, monitoringV2Schema, monitoringReadings, monitoringDelta, monitoringPhaseDailyTrend, monitoringExportValues } from '@/domain/monitoringMeasurements';
import type { MonitoringLog } from '@/types/entities';

const base = { inspectionDate: '2026-08-14', shift:'PAGI', areaId:'area-a1', ...emptyMonitoringConditions() };
const old = {id:'old',inspectionDate:'2026-08-14',ph:6.4,ppm:750} as MonitoringLog;
const newer = {id:'new',inspectionDate:'2026-08-14',measurementVersion:2,ph:null,ppm:null,phBefore:6,ppmBefore:800,phAfter:6.5,ppmAfter:1000,nutrientAddedMl:10,phUpAddedMl:0,phDownAddedMl:null} as MonitoringLog;
describe('monitoring V2 measurements',()=>{
  it('preserves null and measured zero and accepts Indonesian decimals',()=>{
    expect(parseMeasurementForm({...emptyMeasurementForm(),phBefore:'6,25',ppmBefore:'0',nutrientAddedMl:'0',phAfter:' 6.5 '})).toEqual({phBefore:6.25,ppmBefore:0,nutrientAddedMl:0,phUpAddedMl:null,phDownAddedMl:null,phAfter:6.5,ppmAfter:null});
  });
  it.each(['NaN','Infinity','-1','1e4','0x10','1.000,25','abc'])('rejects invalid number %s', value=>{
    expect(()=>parseMeasurementForm({...emptyMeasurementForm(),nutrientAddedMl:value})).toThrow();
  });
  it('rejects pH outside physical scale, preserves actual high readings without silently clamping to 5000',()=>{
    expect(()=>parseMeasurementForm({...emptyMeasurementForm(),phAfter:'14.1'})).toThrow();
    expect(parseMeasurementForm({...emptyMeasurementForm(),ppmBefore:'7000'}).ppmBefore).toBe(7000);
  });
  it('rejects empty observation, accepts actual zero or explicitly selected condition',()=>{
    const empty=parseMeasurementForm(emptyMeasurementForm());
    expect(monitoringV2Schema.safeParse({...base,...empty}).success).toBe(false);
    expect(monitoringV2Schema.safeParse({...base,...empty,phUpAddedMl:0}).success).toBe(true);
    expect(monitoringV2Schema.safeParse({...base,...empty,pumpCondition:'MATI'}).success).toBe(true);
  });
  it('rejects nonnumeric JSON, missing fields, forged actor and invalid/future dates',()=>{
    const data={...base,...parseMeasurementForm({...emptyMeasurementForm(),phBefore:'6'})};
    for(const patch of [{phBefore:'6'},{phBefore:NaN},{ppmBefore:Infinity},{ppmBefore:false},{phAfter:undefined},{employeeId:'forged'},{inspectionTime:'00:00'},{historicalSource:{}},{inspectionDate:'2026-02-30'},{inspectionDate:'2999-01-01'}]) {
      expect(monitoringV2Schema.safeParse({...data,...patch}).success).toBe(false);
    }
  });
  it('preserves legacy unspecified readings separately and imported explicit after/AB Mix fields',()=>{
    const historical={...old,historicalSource:{fileSha:'source',sheet:'AGUSTUS',row:12,abMixMl:0,phAfter:6.1,ppmAfter:850}};
    expect(monitoringReadings(historical)).toEqual({phBefore:null,ppmBefore:null,nutrientAddedMl:0,phUpAddedMl:null,phDownAddedMl:null,phAfter:6.1,ppmAfter:850,legacyPh:6.4,legacyPpm:750});
    expect(monitoringReadings(old).phAfter).toBeNull();
    expect(monitoringReadings(newer).legacyPh).toBeNull();
    expect(historical.ph).toBe(6.4);
  });
  it('computes deltas only with a pair of measurements, includes zero',()=>{
    expect(monitoringDelta(null,6.5)).toBeNull();
    expect(monitoringDelta(0,3)).toBe(3);
    expect(monitoringDelta(6.4,6.1)).toBe(-0.3);
    expect(monitoringExportValues(newer)).toMatchObject({deltaPh:0.5,deltaPpm:200,phUpAddedMl:0,phDownAddedMl:''});
    expect(monitoringExportValues(old)).toMatchObject({phBefore:'',phAfter:'',legacyPh:6.4,deltaPh:''});
  });
  it('aggregates independent phase series without contaminating older unspecified readings',()=>{
    expect(monitoringPhaseDailyTrend([old,newer,{...newer,id:'missing',phAfter:null,ppmBefore:0}])).toEqual([{date:'2026-08-14',phBefore:6,phAfter:6.5,ppmBefore:400,ppmAfter:1000,legacyPh:6.4,legacyPpm:750}]);
  });
});
