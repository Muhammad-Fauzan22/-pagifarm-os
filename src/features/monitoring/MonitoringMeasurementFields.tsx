import { Input } from '@/components/ui';
import { measurementLabels, type MeasurementKey, type MeasurementForm } from '@/domain/monitoringMeasurements';

export function MonitoringMeasurementFields({ value, onChange, disabled = false }: {
  value: MeasurementForm; onChange: (value: MeasurementForm) => void; disabled?: boolean;
}) {
  const field = (key: MeasurementKey) => <Input
    id={'measurement-' + key} label={measurementLabels[key]} inputMode="decimal" type="text"
    placeholder="Belum diukur" value={value[key]} disabled={disabled}
    onChange={e => onChange({...value, [key]: e.target.value})} />;
  return <fieldset disabled={disabled} className="space-y-3 min-w-0">
    <legend className="text-sm font-semibold text-ink">Pengukuran nutrisi</legend>
    <p className="text-xs text-ink-secondary">Kosongkan jika tidak diukur. Isi 0 hanya jika benar-benar nol. Gunakan koma atau titik untuk desimal.</p>
    <div className="rounded-input bg-canvas p-3 space-y-2 border border-line">
      <p className="text-xs font-medium text-ink">Sebelum penyesuaian</p>
      <div className="grid pf-pair grid-cols-2 gap-2">{field('phBefore')}{field('ppmBefore')}</div>
    </div>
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
