import type { ReactNode } from 'react';
import { Input } from '@/components/ui';
import { measurementLabels, measurementProblem, type MeasurementKey, type MeasurementForm } from '@/domain/monitoringMeasurements';
import { lastReading, limitState, limitsText, waterNumber, type Metric, type WaterStandard } from '@/domain/waterLimits';
import { formatDateShort } from '@/utils/format';

export interface MeasurementGuide { last: ReturnType<typeof lastReading>; limits: WaterStandard }
const METRIC: Partial<Record<MeasurementKey, Metric>> = { phBefore: 'ph', phAfter: 'ph', ppmBefore: 'ppm', ppmAfter: 'ppm' };
const OUTSIDE = { rendah: 'Di bawah batas aman', tinggi: 'Di atas batas aman' };

export function MonitoringMeasurementFields({ value, onChange, disabled = false, guide, advice }: {
  value: MeasurementForm; onChange: (value: MeasurementForm) => void; disabled?: boolean; guide?: MeasurementGuide; advice?: ReactNode;
}) {
  // Hanya memberi tahu. Angka di luar batas tetap bisa disimpan karena itulah keadaan sebenarnya.
  const note = (key: MeasurementKey) => {
    const metric = METRIC[key], limits = metric && guide?.limits[metric], text = metric && limits && limitsText(limits, metric);
    if (!limits || !text) return null;
    const typed = value[key].trim(), state = !measurementProblem(key, typed) && /^\d+(?:[.,]\d+)?$/.test(typed) ? limitState(Number(typed.replace(',', '.')), limits) : null;
    return <p aria-live="polite" className={'mt-1 text-xs ' + (state === 'rendah' || state === 'tinggi' ? 'font-medium text-status-danger' : state ? 'text-status-success' : 'text-ink-secondary')}>
      {state === 'rendah' || state === 'tinggi' ? OUTSIDE[state] + ' (' + text + ')' : state ? 'Di dalam batas aman' : 'Aman ' + text}
    </p>;
  };
  const field = (key: MeasurementKey) => <div className="min-w-0"><Input
    id={'measurement-' + key} label={measurementLabels[key]} inputMode="decimal" type="text"
    placeholder="Belum diukur" error={measurementProblem(key, value[key])} value={value[key]} disabled={disabled}
    onChange={e => onChange({...value, [key]: e.target.value})} />{note(key)}</div>;
  const last = guide?.last;
  return <fieldset disabled={disabled} className="space-y-3 min-w-0">
    <legend className="text-sm font-semibold text-ink">Pengukuran nutrisi</legend>
    <p className="text-xs text-ink-secondary">Kosongkan jika tidak diukur. Isi 0 hanya jika benar-benar nol. Gunakan koma atau titik untuk desimal.</p>
    <div className="rounded-input bg-canvas p-3 space-y-2 border border-line">
      <p className="text-xs font-medium text-ink">Sebelum penyesuaian</p>
      {last && <p className="text-xs text-ink-secondary">Terakhir, {formatDateShort(last.log.inspectionDate)}{last.log.shift === 'SORE' ? ' sore' : last.log.shift === 'PAGI' ? ' pagi' : ''}: <strong className="font-semibold text-ink tabular-nums">{[last.ph !== null && 'pH ' + waterNumber(last.ph, 'ph'), last.ppm !== null && 'PPM ' + waterNumber(last.ppm, 'ppm')].filter(Boolean).join(' · ')}</strong></p>}
      <div className="grid pf-pair grid-cols-2 gap-2">{field('phBefore')}{field('ppmBefore')}</div>
    </div>
    {advice}
    <div className="rounded-input bg-canvas p-3 space-y-2 border border-line">
      <p className="text-xs font-medium text-ink">Penambahan aktual</p>
      {field('nutrientAddedMl')}
      <p className="text-xs text-ink-secondary">Penambahan pH Up / Down (opsional)</p>
      <div className="grid pf-pair grid-cols-2 gap-2">{field('phUpAddedMl')}{field('phDownAddedMl')}</div>
    </div>
    <div className="rounded-input bg-canvas p-3 space-y-2 border border-line">
      <p className="text-xs font-medium text-ink">Sesudah penyesuaian</p>
      <div className="grid pf-pair grid-cols-2 gap-2">{field('phAfter')}{field('ppmAfter')}</div>
    </div>
  </fieldset>;
}
