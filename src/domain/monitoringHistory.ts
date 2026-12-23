import type { MonitoringLog } from '@/types/entities';
import { inDateRange, type DateRange } from './dateRange';

export function monitoringInRange(logs: MonitoringLog[], range: DateRange, areaId = '') {
  return logs.filter(log => inDateRange(log.inspectionDate, range) && (!areaId || log.areaId === areaId))
    .sort((a,b) => b.inspectionDate.localeCompare(a.inspectionDate) || b.inspectionTime.localeCompare(a.inspectionTime) || a.id.localeCompare(b.id));
}

export function monitoringDailyTrend(logs: MonitoringLog[]) {
  const days = new Map<string, { phSum: number; phCount: number; ppmSum: number; ppmCount: number; count: number }>();
  for (const log of logs) {
    const d = days.get(log.inspectionDate) ?? { phSum: 0, phCount: 0, ppmSum: 0, ppmCount: 0, count: 0 };
    if (typeof log.ph === 'number' && Number.isFinite(log.ph)) { d.phSum += log.ph; d.phCount++; }
    if (typeof log.ppm === 'number' && Number.isFinite(log.ppm)) { d.ppmSum += log.ppm; d.ppmCount++; }
    d.count++;
    days.set(log.inspectionDate, d);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => ({
    date, pH: d.phCount ? Number((d.phSum / d.phCount).toFixed(2)) : null,
    ppm: d.ppmCount ? Number((d.ppmSum / d.ppmCount).toFixed(2)) : null,
    count: d.count, phCount: d.phCount, ppmCount: d.ppmCount,
  }));
}

export function monitoringStatusLabel(value: string | null | undefined) {
  return !value || value === 'TIDAK_TERCATAT' ? 'Tidak tercatat' : value.replace(/_/g, ' ');
}

export function monitoringPlantLabel(log: MonitoringLog) {
  return (!log.correctionHistory?.some(c=>Object.prototype.hasOwnProperty.call(c.after,'plantCondition')) && log.historicalSource?.plantConditionRaw) || monitoringStatusLabel(log.plantCondition);
}
