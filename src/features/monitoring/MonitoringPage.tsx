import { saveMonitoring, usePending } from './outbox';
import { PendingMonitoringCard } from './PendingMonitoring';
import { serverReady } from '@/app/serverReady';
import { parseIndonesianNumber } from '@/utils/format';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import { mayCorrectMonitoring, type MonitoringCorrectionPatch } from '@/domain/monitoringCorrection';
import { useRowTools } from '@/components/ui/useRowTools';
import type { MonitoringLog } from '@/types/entities';
import { MonitoringRowEditor } from './MonitoringRowEditor';
import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { monitoringInRange, monitoringStatusLabel, monitoringPlantLabel } from '@/domain/monitoringHistory';
import { ALL_DATES, rangeFromUrl, type DateRange } from '@/domain/dateRange';
import { db } from '@/repositories/local/db';
import { correctMonitoringTx, removeOperationalRowTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { measurementKeys, measurementLabels, monitoringReadings, emptyMeasurementForm, emptyMonitoringConditions, monitoringV2Schema, parseMeasurementForm, type MonitoringV2Input } from '@/domain/monitoringMeasurements';
import { cropsOnArea, lastReading, sharedLimits } from '@/domain/waterLimits';
import { MonitoringMeasurementFields } from './MonitoringMeasurementFields';
import { MonitoringRecapPanel } from './MonitoringRecapPanel';
import { MonitoringAnalyticsPanel } from './MonitoringAnalyticsPanel';
import { monitoringRound } from '@/domain/monitoringRound';
import { generateId } from '@/utils/id';
import { formatDateShort, formatTimeWib, getJakartaToday, currentShift } from '@/utils/format';
import { Badge, Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

const freshForm = (areaId = ''): Omit<MonitoringV2Input, 'phBefore' | 'ppmBefore' | 'nutrientAddedMl' | 'phUpAddedMl' | 'phDownAddedMl' | 'phAfter' | 'ppmAfter'> => ({
    inspectionDate: getJakartaToday(), shift: currentShift(), areaId,
    ...emptyMonitoringConditions(), pestObservation: '', correctiveAction: '', notes: '',
  });

const amount = (label: string, text: string) => { if (!text.trim()) return null; const n = parseIndonesianNumber(text); if (n === null) throw new Error(label + ': masukkan angka.'); return n; };

export const MonitoringPage: React.FC = () => {
  const { currentUser, isOnline, notify, can } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const pending = usePending(currentUser.id);
  const logs = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []) ?? [];
  const crops = useLiveQuery(() => db.crops.toArray(), []) ?? [];

  const [range, setRange] = useState<DateRange>(()=>rangeFromUrl()??ALL_DATES);
  const [areaFilter, setAreaFilter] = useState('');
  const [page, setPage] = useState(0);
  const [view, setView] = useState<'catatan' | 'rekap' | 'grafik'>('catatan');
  const [chartArea, setChartArea] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing,setEditing]=useState<MonitoringLog|null>(null);
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [measurements, setMeasurements] = useState(emptyMeasurementForm);
  const [form, setForm] = useState(() => freshForm());
  const [around, setAround] = useState({ waterTempC: '', waterAddedL: '', weather: '' });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && areas) {
      setForm(freshForm(searchParams.get('area') ?? areas.find(a => !a.isArchived && a.verificationStatus !== 'provisional')?.id ?? ''));
      setMeasurements(emptyMeasurementForm());
      setError('');
      setModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, areas]);

  useEffect(() => {
    if (error && modalOpen) {
      errorRef.current?.focus({preventScroll:true});
      errorRef.current?.scrollIntoView({block:'nearest'});
    }
  }, [error, modalOpen]);

  const areaById = new Map((areas ?? []).map((a) => [a.id, a]));
  const sorted = monitoringInRange(logs ?? [], range, areaFilter);
  const pageSize = 300;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const pageRows = sorted.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const openNew = () => {
    setForm(freshForm(areaFilter || (areas?.find(a => !a.isArchived && a.verificationStatus !== 'provisional')?.id ?? '')));
    setMeasurements(emptyMeasurementForm());
    setError('');
    setModalOpen(true);
  };
  const labelOf = (l: MonitoringLog) => (areaById.get(l.areaId)?.code ?? l.areaId) + ' · ' + formatDateShort(l.inspectionDate) + ' ' + formatTimeWib(l.inspectionTime);
  const saveCell = async (l: MonitoringLog, fields: MonitoringCorrectionPatch) => { await correctMonitoringTx({ id: l.id, expectedUpdatedAt: l.updatedAt, requestId: generateId(), reason: CELL_EDIT_REASON, fields }, currentUser); };
  const tools = useRowTools<MonitoringLog>({name:'Monitoring',create:can('monitoring.record')?openNew:undefined,paged:pages>1,period:{value:range,onChange:next=>{setRange(next);setPage(0);}},
    rows: pageRows, id: (l) => l.id,
    label: labelOf,
    open: setEditing, editable: (l) => mayCorrectMonitoring(currentUser, l),
    remove: {
      note: 'Catatan pengukuran dihapus dari laporan. Data asli tersimpan di audit.',
      blocked: (l) => l.historicalSource ? 'Riwayat impor Excel dipertahankan.' : mayCorrectMonitoring(currentUser, l) ? undefined : 'Akun ini tidak berhak menghapus catatan ini.',
      run: (l, reason) => removeOperationalRowTx({ kind: 'monitoring', id: l.id, expectedUpdatedAt: l.updatedAt, reason }, currentUser),
    },
  });
  if (!logs || !areas) return <LoadingState />;

  const guideFor = (areaId: string) => ({ last: lastReading(logs, areaId, form.inspectionDate), limits: sharedLimits(cropsOnArea(areaId, cycles, crops)) });
  const round = monitoringRound(areas, [...logs, ...pending.map(p => p.input)], form.inspectionDate, form.shift, form.areaId);
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const onward = (e.nativeEvent as SubmitEvent).submitter?.dataset.next === '1' ? round.next : undefined;
    if (saving || !can('monitoring.record')) return;
    setError('');
    setSaving(true);
    try {
      const parsed = monitoringV2Schema.safeParse({...form, ...parseMeasurementForm(measurements), ...(serverReady ? { waterTempC: amount('Suhu air', around.waterTempC), waterAddedL: amount('Air ditambah', around.waterAddedL), weather: around.weather || null } : {})});
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      const waiting = await saveMonitoring(parsed.data, currentUser, !isOnline) === 'ditunda';
      setMeasurements(emptyMeasurementForm());
      // Cuaca sama untuk semua meja di putaran yang sama; suhu dan air berbeda tiap meja.
      setAround(a => ({ waterTempC: '', waterAddedL: '', weather: onward ? a.weather : '' }));
      if (onward) {
        notify((areaById.get(form.areaId)?.code ?? 'Meja') + (waiting ? ' disimpan di perangkat ini.' : ' tersimpan.'));
        setForm({ ...freshForm(onward.id), inspectionDate: form.inspectionDate, shift: form.shift });
        requestAnimationFrame(() => document.getElementById('measurement-phBefore')?.focus());
      } else {
        notify(waiting ? 'Disimpan di perangkat ini. Terkirim sendiri saat internet kembali.' : 'Catatan monitoring berhasil disimpan.');
        setModalOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan monitoring.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Monitoring Kebun Harian"
        subtitle="Pemeriksaan kualitas air, pompa, kebersihan instalasi, dan kondisi tanaman."
        actions={
          <Button
            onClick={openNew}
          >
            <Plus className="w-4 h-4" /> Catat Monitoring
          </Button>
        }
      />

      <PendingMonitoringCard areas={areas} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tampilan monitoring">{([['catatan', 'Catatan harian'], ['rekap', 'Rekap semua meja'], ['grafik', 'Grafik per meja']] as const).map(([key, text]) => <Button key={key} variant={view === key ? 'primary' : 'outline'} aria-pressed={view === key} onClick={() => setView(key)}>{text}</Button>)}</div>
      <div className="w-full sm:w-56"><Select label="Area" value={areaFilter} onChange={e => { setAreaFilter(e.target.value); setPage(0); }} options={[{ value: '', label: 'Semua area' }, ...areas.map(a => ({ value: a.id, label: a.code }))]} /></div>
      {view === 'rekap' && <MonitoringRecapPanel areaFilter={areaFilter} onOpen={id => { setChartArea(id); setView('grafik'); window.scrollTo({ top: 0 }); }} />}
      {view === 'grafik' && <MonitoringAnalyticsPanel key={chartArea} areaFilter={areaFilter} initialArea={chartArea} />}
      {view === 'catatan' && <>

      <Card padding="none" className="overflow-x-auto">
        {tools.bar}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Tanggal & Jam</th>
              <th className="text-left px-4 py-3 font-medium">Shift</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              {measurementKeys.map(k => <th key={k} className="text-right px-3 py-3 font-medium">{measurementLabels[k]}</th>)}
              <th className="text-left px-4 py-3 font-medium">Pompa</th>
              <th className="text-left px-4 py-3 font-medium">Tanaman</th>
              <th className="text-left px-4 py-3 font-medium">Catatan</th>{tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {tools.view.map((l) => (
              <tr key={l.id} {...tools.rowProps(l)}>{tools.cell(l)}
                <td className="px-4 py-2.5">
                  <InlineEditableCell label={'Tanggal '+labelOf(l)} kind="date" value={l.inspectionDate} editable={mayCorrectMonitoring(currentUser, l)} onSave={v=>saveCell(l,{inspectionDate:v})}>{formatDateShort(l.inspectionDate)}</InlineEditableCell>{!!l.correctionHistory?.length&&<Badge tone="info">Dikoreksi</Badge>}
                  <div className="text-xs text-ink-muted"><InlineEditableCell label={'Jam '+labelOf(l)} required={false} value={l.inspectionTime??''} editable={mayCorrectMonitoring(currentUser, l)} onSave={v=>(async()=>{if(v&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('Tulis jam seperti 07:30.');return saveCell(l,{inspectionTime:v});})()}>{formatTimeWib(l.inspectionTime)}</InlineEditableCell></div>{l.measurementVersion !== 2 && <div className="text-xs text-ink-muted">pH lama {monitoringReadings(l).legacyPh ?? '—'} · PPM lama {monitoringReadings(l).legacyPpm ?? '—'}</div>}{l.historicalSource && <div className="text-xs text-ink-muted">Excel · {l.historicalSource.sheet.trim()} #{l.historicalSource.row}</div>}
                </td>
                <td className="px-4 py-2.5">
                  <InlineEditableCell label={'Shift ' + labelOf(l)} value={l.shift} options={['PAGI','SORE','TIDAK_TERCATAT'].map(v => ({ value: v, label: monitoringStatusLabel(v) }))} editable={mayCorrectMonitoring(currentUser, l)} onSave={v => saveCell(l, { shift: v as MonitoringLog['shift'] })}><Badge tone={l.shift === 'PAGI' ? 'info' : l.shift === 'SORE' ? 'purple' : 'neutral'}>{monitoringStatusLabel(l.shift)}</Badge></InlineEditableCell>
                </td>
                <td className="px-4 py-2.5 font-semibold"><InlineEditableCell label={'Area ' + labelOf(l)} value={l.areaId} options={areas.filter(x => x.id === l.areaId || (!x.isArchived && x.verificationStatus !== 'provisional')).map(x => ({ value: x.id, label: x.code }))} editable={mayCorrectMonitoring(currentUser, l)} onSave={v => saveCell(l, { areaId: v })}>{areaById.get(l.areaId)?.code ?? '—'}</InlineEditableCell></td>
                {measurementKeys.map(k => <td key={k} className="px-3 py-2.5 text-right tabular-nums"><InlineEditableCell label={measurementLabels[k] + ' ' + labelOf(l)} kind="number" min={0} step={0.01} required={false} value={l[k] ?? ''} editable={mayCorrectMonitoring(currentUser, l)} onSave={v => saveCell(l, { [k]: v.trim() ? Number(v) : null })}>{l[k] ?? '—'}</InlineEditableCell></td>)}
                <td className="px-4 py-2.5">
                  <InlineEditableCell label={'Pompa ' + labelOf(l)} value={l.pumpCondition} options={['TIDAK_TERCATAT','LANCAR','TERSUMBAT','MATI','LAINNYA'].map(v => ({ value: v, label: monitoringStatusLabel(v) }))} editable={mayCorrectMonitoring(currentUser, l)} onSave={v => saveCell(l, { pumpCondition: v as MonitoringLog['pumpCondition'] })}><Badge tone={l.pumpCondition === 'LANCAR' ? 'success' : l.pumpCondition === 'TIDAK_TERCATAT' ? 'neutral' : 'danger'}>{monitoringStatusLabel(l.pumpCondition)}</Badge></InlineEditableCell>
                </td>
                <td className="px-4 py-2.5 text-xs">
                  <InlineEditableCell label={'Kondisi tanaman '+labelOf(l)} options={['TIDAK_TERCATAT','SEHAT','LAYU_RINGAN','STRES','SAKIT'].map(v=>({value:v,label:monitoringStatusLabel(v)}))} value={l.plantCondition} editable={mayCorrectMonitoring(currentUser, l)} onSave={v=>saveCell(l,{plantCondition:v as MonitoringLog['plantCondition']})}>{monitoringPlantLabel(l)}</InlineEditableCell>
                  <details className="mt-1 max-w-xs break-words"><summary className="cursor-pointer">Detail pemeriksaan</summary>
                    <p>Sirkulasi air: {monitoringStatusLabel(l.waterCirculation)}</p>
                    <p>Kebersihan gully / area: {monitoringStatusLabel(l.gullyCleanliness)} / {monitoringStatusLabel(l.areaCleanliness)}</p>
                    {l.pestObservation && <p>Hama: {l.pestObservation}</p>}
              {l.correctiveAction && <p>Tindakan: {l.correctiveAction}</p>}
                  </details>
                </td>
                <td className="px-4 py-2.5"><InlineEditableCell label={'Catatan '+labelOf(l)} required={false} value={l.notes??''} editable={mayCorrectMonitoring(currentUser, l)} onSave={v=>saveCell(l,{notes:v})}/></td>
                {tools.menuCell(l)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {sorted.length === 0 && <p className="text-sm text-ink-secondary">Tidak ada catatan untuk filter ini.</p>}
      <div className="flex justify-between items-center gap-2 flex-wrap">
        <Button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Sebelumnya</Button>
        <span className="text-xs text-ink-secondary">Halaman {currentPage + 1} / {pages}</span>
        <Button disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)}>Berikutnya</Button>
      </div>
      </>}

      {view === 'catatan' && tools.overlay}
      {editing&&<MonitoringRowEditor key={editing.id} log={editing} areas={areas} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi monitoring disimpan.')}/>}
      <Modal open={modalOpen} onClose={() => { if (!saving) setModalOpen(false); }} title="Catat monitoring">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <div ref={errorRef} tabIndex={-1}><ErrorBanner message={error} /></div>}
          <div className="grid pf-pair grid-cols-2 gap-3">
            <Input label="Tanggal" type="date" value={form.inspectionDate} onChange={(e) => setForm({ ...form, inspectionDate: e.target.value })} required />
            <Select
              label="Shift"
              value={form.shift}
              onChange={(e) => setForm({ ...form, shift: e.target.value as 'PAGI' | 'SORE' })}
              options={[
                { value: 'PAGI', label: 'Pagi' },
                { value: 'SORE', label: 'Sore' },
              ]}
            />
          </div>
          <Select
            label="Meja"
            value={form.areaId}
            onChange={(e) => setForm({ ...form, areaId: e.target.value })}
            options={areas.filter((a) => !a.isArchived && a.verificationStatus !== 'provisional').sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true })).map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` }))}
          />
          <p role="status" className="text-xs text-ink-secondary">{round.done} dari {round.total} meja sudah dicatat pada {form.shift === 'PAGI' ? 'pagi' : 'sore'} {formatDateShort(form.inspectionDate)}.{round.recorded && <strong className="block text-status-warning">Meja ini sudah dicatat pada shift ini.</strong>}</p>
          <MonitoringMeasurementFields value={measurements} onChange={setMeasurements} disabled={saving} guide={guideFor(form.areaId)} />
          <div className="grid pf-pair grid-cols-2 gap-3">
            <Select
              label="Kondisi Pompa"
              value={form.pumpCondition}
              onChange={(e) => setForm({ ...form, pumpCondition: e.target.value as typeof form.pumpCondition })}
              options={[
                { value: 'TIDAK_TERCATAT', label: 'Tidak tercatat' },
                { value: 'LANCAR', label: 'Lancar' },
                { value: 'TERSUMBAT', label: 'Tersumbat' },
                { value: 'MATI', label: 'Mati' },
                { value: 'LAINNYA', label: 'Lainnya' },
              ]}
            />
            <Select
              label="Kondisi Tanaman"
              value={form.plantCondition}
              onChange={(e) => setForm({ ...form, plantCondition: e.target.value as typeof form.plantCondition })}
              options={[
                { value: 'TIDAK_TERCATAT', label: 'Tidak tercatat' },
                { value: 'SEHAT', label: 'Sehat' },
                { value: 'LAYU_RINGAN', label: 'Layu Ringan' },
                { value: 'STRES', label: 'Stres' },
                { value: 'SAKIT', label: 'Sakit' },
              ]}
            />
          </div>
          {serverReady && <div className="grid pf-pair grid-cols-2 sm:grid-cols-3 gap-3">
            <Input label="Suhu air (°C)" inputMode="decimal" placeholder="Belum diukur" value={around.waterTempC} onChange={e => setAround({ ...around, waterTempC: e.target.value })} disabled={saving} />
            <Input label="Air ditambah (liter)" inputMode="decimal" placeholder="Tidak ada" value={around.waterAddedL} onChange={e => setAround({ ...around, waterAddedL: e.target.value })} disabled={saving} />
            <Select label="Cuaca" value={around.weather} onChange={e => setAround({ ...around, weather: e.target.value })} disabled={saving} options={[{ value: '', label: 'Tidak dicatat' }, { value: 'CERAH', label: 'Cerah' }, { value: 'BERAWAN', label: 'Berawan' }, { value: 'HUJAN', label: 'Hujan' }]} />
          </div>}
          <details className="rounded-input border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium">Kebersihan, hama, tindakan, dan catatan (opsional)</summary>
            <div className="space-y-3 mt-3">
              <Select label="Sirkulasi air" value={form.waterCirculation} onChange={e=>setForm({...form,waterCirculation:e.target.value as typeof form.waterCirculation})}
                options={[{value:'TIDAK_TERCATAT',label:'Tidak tercatat'},{value:'BAIK',label:'Baik'},{value:'LEMAH',label:'Lemah'},{value:'BERHENTI',label:'Berhenti'}]}/>
              {(['gullyCleanliness','areaCleanliness'] as const).map(key=><Select key={key} label={key==='gullyCleanliness'?'Kebersihan gully':'Kebersihan area'}
                value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value as typeof form[typeof key]})}
                options={[{value:'TIDAK_TERCATAT',label:'Tidak tercatat'},{value:'BERSIH',label:'Bersih'},{value:'PERLU_DIBERSIHKAN',label:'Perlu dibersihkan'},{value:'KOTOR',label:'Kotor'}]}/>)}
          <Input label="Observasi Hama (opsional)" value={form.pestObservation} onChange={(e) => setForm({ ...form, pestObservation: e.target.value })} />
          <Input label="Tindakan Korektif (opsional)" value={form.correctiveAction} onChange={(e) => setForm({ ...form, correctiveAction: e.target.value })} />
          <Input label="Catatan (opsional)" value={form.notes ?? ''} onChange={e=>setForm({...form, notes:e.target.value})}/>
            </div>
          </details>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>Tutup</Button>
            {/* Di urutan pertama supaya tombol Enter juga lanjut ke meja berikutnya. */}
            {round.next && <Button type="submit" data-next="1" className="order-last" disabled={saving}>Simpan, lanjut {round.next.code}</Button>}
            <Button type="submit" variant={round.next ? 'outline' : 'primary'} disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default MonitoringPage;
