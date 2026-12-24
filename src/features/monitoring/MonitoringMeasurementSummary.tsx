import type { MonitoringLog } from '@/types/entities';
import { monitoringReadings, monitoringDelta } from '@/domain/monitoringMeasurements';

export function MonitoringMeasurementSummary({ log }: { log: MonitoringLog }) {
  const r = monitoringReadings(log);
  const metric = (label: string, before: number | null, after: number | null) => {
    const delta = monitoringDelta(before, after);
    return <div className="rounded-input border border-line p-2 min-w-0">
      <span className="block text-xs text-ink-secondary">{label} sebelum → sesudah</span>
      <strong className="block text-sm tabular-nums break-words">{before ?? '—'} → {after ?? '—'}</strong>
      {delta !== null && <span className="text-xs text-ink-secondary">Selisih: {delta > 0 ? '+' : ''}{delta}</span>}
    </div>;
  };
  return <div className="grid grid-cols-2 gap-2 text-left">
    {metric('pH', r.phBefore, r.phAfter)}{metric('PPM', r.ppmBefore, r.ppmAfter)}
    <div className="col-span-2 text-xs text-ink-secondary break-words">Nutrisi: {r.nutrientAddedMl ?? '—'} mL · pH Up: {r.phUpAddedMl ?? '—'} mL · pH Down: {r.phDownAddedMl ?? '—'} mL</div>
    {(log.waterTempC != null || log.waterAddedL != null || log.weather) && <div className="col-span-2 text-xs text-ink-secondary">{[log.waterTempC != null && `Suhu air ${log.waterTempC} °C`, log.waterAddedL != null && `Air ditambah ${log.waterAddedL} liter`, log.weather && { CERAH: 'Cerah', BERAWAN: 'Berawan', HUJAN: 'Hujan' }[log.weather]].filter(Boolean).join(' · ')}</div>}
    {log.measurementVersion !== 2 && <div className="col-span-2 text-xs text-ink-muted">Catatan lama (fase tidak tercatat): pH {r.legacyPh ?? '—'} · PPM {r.legacyPpm ?? '—'}</div>}
  </div>;
}
