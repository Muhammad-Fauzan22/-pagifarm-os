import { describe, it, expect } from 'vitest';
import type { MonitoringLog } from '@/types/entities';
import { monitoringInRange, monitoringDailyTrend, monitoringStatusLabel } from '@/domain/monitoringHistory';

const log = (id: string, inspectionDate: string, ph: number | null, ppm: number | null, areaId = 'area-a1') => ({
  id, inspectionDate, inspectionTime: '', shift: 'TIDAK_TERCATAT', areaId, ph, ppm,
}) as MonitoringLog;

describe('historical monitoring', () => {
  it('includes both period boundaries and filters the chosen area', () => {
    const logs = [log('a','2026-08-14',6,500), log('b','2026-08-15',null,700), log('c','2026-08-16',7,800), log('d','2026-08-15',8,900,'area-b1')];
    expect(monitoringInRange(logs,{start:'2026-08-14', end:'2026-08-15'},'area-a1').map(x => x.id)).toEqual(['b','a']);
  });
  it('uses every reading and independent denominators, including a genuine zero', () => {
    const rows = Array.from({length:100},(_,i) => log(String(i),'2026-08-14',i===0 ? 0 : 10,i===0 ? null : 500));
    expect(monitoringDailyTrend(rows)).toEqual([{date:'2026-08-14',pH:9.9,ppm:500,count:100,phCount:100,ppmCount:99}]);
  });
  it('does not coerce missing data to zero or sore', () => {
    expect(monitoringDailyTrend([log('a','2026-08-14',null,null)])[0]).toMatchObject({pH:null,ppm:null});
    expect(monitoringStatusLabel('TIDAK_TERCATAT')).toBe('Tidak tercatat');
    expect(monitoringStatusLabel('SORE')).toBe('SORE');
  });
});
