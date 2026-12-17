import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Plus } from 'lucide-react';
import { DateRangeControls } from '@/components/ui/DateRangeControls';
import { useReportDateRange } from '@/components/ui/useReportDateRange';
import { monitoringDailyTrend, monitoringInRange, monitoringStatusLabel } from '@/domain/monitoringHistory';
import { db } from '@/repositories/local/db';
import { createMonitoringLogTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { monitoringLogSchema } from '@/domain/validation';
import { formatDateShort, formatTimeWib, getJakartaTime, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const MonitoringPage: React.FC = () => {
  const { currentUser, isOnline, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const logs = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);

  const [range, setRange] = useReportDateRange();
  const [areaFilter, setAreaFilter] = useState('');
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    inspectionDate: getJakartaToday(),
    shift: 'PAGI' as 'PAGI' | 'SORE',
    areaId: '',
    ph: '',
    ppm: '',
    pumpCondition: 'LANCAR' as 'LANCAR' | 'TERSUMBAT' | 'MATI' | 'LAINNYA',
    waterCirculation: 'BAIK' as 'BAIK' | 'LEMAH' | 'BERHENTI',
    gullyCleanliness: 'BERSIH' as 'BERSIH' | 'PERLU_DIBERSIHKAN' | 'KOTOR',
    areaCleanliness: 'BERSIH' as 'BERSIH' | 'PERLU_DIBERSIHKAN' | 'KOTOR',
    plantCondition: 'SEHAT' as 'SEHAT' | 'LAYU_RINGAN' | 'STRES' | 'SAKIT',
    pestObservation: '',
    correctiveAction: '',
    notes: '',
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && areas) {
      setForm((prev) => ({
        ...prev,
        areaId: searchParams.get('area') ?? areas[0]?.id ?? '',
      }));
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, areas]);

  if (!logs || !areas) return <LoadingState />;

  const areaById = new Map(areas.map((a) => [a.id, a]));
  const sorted = monitoringInRange(logs, range, areaFilter);
  const trendData = monitoringDailyTrend(sorted);
  const pageSize = 40;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const oldest = logs.reduce((min, l) => l.inspectionDate < min ? l.inspectionDate : min, getJakartaToday());

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = monitoringLogSchema.safeParse({
      ...form,
      inspectionTime: getJakartaTime(),
      ph: form.ph === '' ? null : Number(form.ph),
      ppm: form.ppm === '' ? null : Number(form.ppm),
      ec: null,
      waterTempC: null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    try {
      await createMonitoringLogTx(
        {
          ...parsed.data,
          employeeId: currentUser.id,
          ph: parsed.data.ph ?? null,
          ppm: parsed.data.ppm ?? null,
          ec: parsed.data.ec ?? null,
          waterTempC: parsed.data.waterTempC ?? null,
          ambientTempC: null,
          humidityPct: null,
          waterLevel: 'CUKUP',
        },
        currentUser,
        !isOnline
      );
      notify('Catatan monitoring berhasil disimpan.');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan monitoring.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Monitoring Kebun Harian"
        subtitle="Pemeriksaan kualitas air, pompa, kebersihan instalasi, dan kondisi tanaman."
        actions={
          <Button
            onClick={() => {
              setForm((p) => ({ ...p, areaId: areas[0]?.id ?? '', inspectionDate: getJakartaToday() }));
              setError('');
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Catat Monitoring
          </Button>
        }
      />

      <Card>
        <div className="space-y-3">
          <DateRangeControls value={range} onChange={next => { setRange(next); setPage(0); }} />
          <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
            <Select label="Area" value={areaFilter} onChange={e => { setAreaFilter(e.target.value); setPage(0); }} options={[{ value: '', label: 'Semua area' }, ...areas.map(a => ({ value: a.id, label: a.code }))]} />
            <Button onClick={() => { setRange({ start: oldest, end: getJakartaToday() }); setPage(0); }}>Seluruh riwayat</Button>
          </div>
          <p className="text-xs text-ink-secondary">{sorted.length} catatan dalam periode terpilih. Data historis tanpa jam, shift, atau kondisi tidak dianggap sebagai pemeriksaan pagi/sore.</p>
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-semibold text-ink mb-3">Tren pH & PPM (Rata-rata Harian)</h2>
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#53675C' }} />
              <YAxis yAxisId="left" domain={[0, 14]} tick={{ fontSize: 11, fill: '#53675C' }} />
              <YAxis yAxisId="right" orientation="right" domain={[0, "auto"]} tick={{ fontSize: 11, fill: '#53675C' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line yAxisId="left" type="monotone" dataKey="pH" name="Rata-rata pH" stroke="#164B35" strokeWidth={2} />
              <Line yAxisId="right" type="monotone" dataKey="ppm" name="Rata-rata PPM" stroke="#2865AC" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="space-y-2 md:hidden">
        {sorted.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(l => (
          <Card key={l.id}>
            <div className="flex justify-between gap-2 items-start">
              <div className="min-w-0">
                <div className="font-semibold">{areaById.get(l.areaId)?.code ?? '—'} · {formatDateShort(l.inspectionDate)}</div>
                <div className="text-xs text-ink-secondary">{formatTimeWib(l.inspectionTime)} · {monitoringStatusLabel(l.shift)}</div>
              </div>
              {l.historicalSource && <Badge tone="neutral">Excel</Badge>}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2 tabular-nums">
              <div className="rounded-input border border-line p-2"><span className="text-xs text-ink-secondary block">pH</span>{l.ph ?? '—'}</div>
              <div className="rounded-input border border-line p-2"><span className="text-xs text-ink-secondary block">PPM</span>{l.ppm ?? '—'}</div>
            </div>
            <details className="mt-2 text-sm break-words">
              <summary className="cursor-pointer text-ink-secondary py-2">Lihat detail</summary>
              <p>Pompa: {monitoringStatusLabel(l.pumpCondition)}</p>
              <p>Tanaman: {l.historicalSource?.plantConditionRaw || monitoringStatusLabel(l.plantCondition)}</p>
              {l.historicalSource && <>
                <p>AB Mix: {l.historicalSource.abMixMl ?? '—'} ml</p>
                <p>pH setelah: {l.historicalSource.phAfter ?? '—'} · PPM setelah: {l.historicalSource.ppmAfter ?? '—'}</p>
                <p className="text-xs text-ink-muted">Sumber: {l.historicalSource.sheet.trim()} #{l.historicalSource.row}</p>
              </>}
              {l.pestObservation && <p>Hama: {l.pestObservation}</p>}
              {l.notes && <p>Catatan: {l.notes}</p>}
            </details>
          </Card>
        ))}
      </div>
      <Card padding="none" className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Tanggal & Jam</th>
              <th className="text-left px-4 py-3 font-medium">Shift</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              <th className="text-right px-4 py-3 font-medium">pH</th>
              <th className="text-right px-4 py-3 font-medium">PPM</th>
              <th className="text-left px-4 py-3 font-medium">Pompa</th>
              <th className="text-left px-4 py-3 font-medium">Tanaman</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((l) => (
              <tr key={l.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5">
                  <div>{formatDateShort(l.inspectionDate)}</div>
                  <div className="text-xs text-ink-muted">{formatTimeWib(l.inspectionTime)}</div>{l.historicalSource && <div className="text-xs text-ink-muted">Excel · {l.historicalSource.sheet.trim()} #{l.historicalSource.row}</div>}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={l.shift === 'PAGI' ? 'info' : l.shift === 'SORE' ? 'purple' : 'neutral'}>{monitoringStatusLabel(l.shift)}</Badge>
                </td>
                <td className="px-4 py-2.5 font-semibold">{areaById.get(l.areaId)?.code ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.ph ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.ppm ?? '—'}</td>
                <td className="px-4 py-2.5">
                  <Badge tone={l.pumpCondition === 'LANCAR' ? 'success' : l.pumpCondition === 'TIDAK_TERCATAT' ? 'neutral' : 'danger'}>{monitoringStatusLabel(l.pumpCondition)}</Badge>
                </td>
                <td className="px-4 py-2.5 text-xs">
                  {l.historicalSource?.plantConditionRaw || monitoringStatusLabel(l.plantCondition)}
                  {l.historicalSource && <details className="mt-1 max-w-xs break-words"><summary className="cursor-pointer">Detail Excel</summary>
                    <p>AB Mix: {l.historicalSource.abMixMl ?? '—'} ml</p>
                    <p>pH setelah: {l.historicalSource.phAfter ?? '—'} · PPM setelah: {l.historicalSource.ppmAfter ?? '—'}</p>
                    {l.pestObservation && <p>Hama: {l.pestObservation}</p>}
                    {l.notes && <p>Catatan: {l.notes}</p>}
                  </details>}
                </td>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Input Monitoring Cepat">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-2 gap-3">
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
            label="Area Tanam"
            value={form.areaId}
            onChange={(e) => setForm({ ...form, areaId: e.target.value })}
            options={areas.filter((a) => !a.isArchived).map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="pH" type="number" step="0.01" value={form.ph} onChange={(e) => setForm({ ...form, ph: e.target.value })} />
            <Input label="PPM" type="number" value={form.ppm} onChange={(e) => setForm({ ...form, ppm: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Kondisi Pompa"
              value={form.pumpCondition}
              onChange={(e) => setForm({ ...form, pumpCondition: e.target.value as typeof form.pumpCondition })}
              options={[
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
                { value: 'SEHAT', label: 'Sehat' },
                { value: 'LAYU_RINGAN', label: 'Layu Ringan' },
                { value: 'STRES', label: 'Stres' },
                { value: 'SAKIT', label: 'Sakit' },
              ]}
            />
          </div>
          <Input label="Observasi Hama (opsional)" value={form.pestObservation} onChange={(e) => setForm({ ...form, pestObservation: e.target.value })} />
          <Input label="Tindakan Korektif (opsional)" value={form.correctiveAction} onChange={(e) => setForm({ ...form, correctiveAction: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Monitoring</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default MonitoringPage;
