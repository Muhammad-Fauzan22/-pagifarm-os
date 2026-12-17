import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Plus } from 'lucide-react';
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

  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    inspectionDate: getJakartaToday(),
    inspectionTime: getJakartaTime(),
    shift: 'PAGI' as 'PAGI' | 'SORE',
    areaId: '',
    ph: '6.0',
    ppm: '1050',
    ec: '1.6',
    waterTempC: '26.2',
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
  const sorted = logs.slice().sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate) || b.inspectionTime.localeCompare(a.inspectionTime));

  // Trend chart for last 14 days average
  const dailyMap = new Map<string, { date: string; phSum: number; phCount: number; tempSum: number; tempCount: number }>();
  sorted.slice(0, 84).forEach((l) => {
    const cur = dailyMap.get(l.inspectionDate) ?? { date: l.inspectionDate.slice(5), phSum: 0, phCount: 0, tempSum: 0, tempCount: 0 };
    if (l.ph !== null) { cur.phSum += l.ph; cur.phCount++; }
    if (l.waterTempC !== null) { cur.tempSum += l.waterTempC; cur.tempCount++; }
    dailyMap.set(l.inspectionDate, cur);
  });
  const trendData = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([, v]) => ({
      date: v.date,
      pH: v.phCount ? Number((v.phSum / v.phCount).toFixed(2)) : null,
      suhu: v.tempCount ? Number((v.tempSum / v.tempCount).toFixed(1)) : null,
    }));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = monitoringLogSchema.safeParse({
      ...form,
      ph: form.ph === '' ? null : Number(form.ph),
      ppm: form.ppm === '' ? null : Number(form.ppm),
      ec: form.ec === '' ? null : Number(form.ec),
      waterTempC: form.waterTempC === '' ? null : Number(form.waterTempC),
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
        subtitle="Pemeriksaan kualitas air, pompa, kebersihan instalasi, dan kondisi tanaman (Shift Pagi & Sore)."
        actions={
          <Button
            onClick={() => {
              setForm((p) => ({ ...p, areaId: areas[0]?.id ?? '', inspectionDate: getJakartaToday(), inspectionTime: getJakartaTime() }));
              setError('');
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Catat Monitoring
          </Button>
        }
      />

      <Card>
        <h2 className="text-base font-semibold text-ink mb-3">Tren pH & Suhu Air (14 Hari Terakhir)</h2>
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#53675C' }} />
              <YAxis yAxisId="left" domain={[4.5, 8]} tick={{ fontSize: 11, fill: '#53675C' }} />
              <YAxis yAxisId="right" orientation="right" domain={[18, 34]} tick={{ fontSize: 11, fill: '#53675C' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line yAxisId="left" type="monotone" dataKey="pH" name="Rata-rata pH" stroke="#164B35" strokeWidth={2} />
              <Line yAxisId="right" type="monotone" dataKey="suhu" name="Suhu Air (°C)" stroke="#2865AC" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Tanggal & Jam</th>
              <th className="text-left px-4 py-3 font-medium">Shift</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              <th className="text-right px-4 py-3 font-medium">pH</th>
              <th className="text-right px-4 py-3 font-medium">PPM</th>
              <th className="text-right px-4 py-3 font-medium">EC (mS/cm)</th>
              <th className="text-right px-4 py-3 font-medium">Suhu Air</th>
              <th className="text-left px-4 py-3 font-medium">Pompa</th>
              <th className="text-left px-4 py-3 font-medium">Tanaman</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.slice(0, 40).map((l) => (
              <tr key={l.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5">
                  <div>{formatDateShort(l.inspectionDate)}</div>
                  <div className="text-xs text-ink-muted">{formatTimeWib(l.inspectionTime)}</div>
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={l.shift === 'PAGI' ? 'info' : 'purple'}>{l.shift}</Badge>
                </td>
                <td className="px-4 py-2.5 font-semibold">{areaById.get(l.areaId)?.code ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.ph ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.ppm ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.ec ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{l.waterTempC !== null ? `${l.waterTempC}°C` : '—'}</td>
                <td className="px-4 py-2.5">
                  <Badge tone={l.pumpCondition === 'LANCAR' ? 'success' : 'danger'}>{l.pumpCondition}</Badge>
                </td>
                <td className="px-4 py-2.5 text-xs">{l.plantCondition.replace(/_/g, ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Input Monitoring Cepat">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-3 gap-3">
            <Input label="Tanggal" type="date" value={form.inspectionDate} onChange={(e) => setForm({ ...form, inspectionDate: e.target.value })} required />
            <Input label="Jam" type="time" value={form.inspectionTime} onChange={(e) => setForm({ ...form, inspectionTime: e.target.value })} required />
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="pH" type="number" step="0.01" value={form.ph} onChange={(e) => setForm({ ...form, ph: e.target.value })} />
            <Input label="PPM" type="number" value={form.ppm} onChange={(e) => setForm({ ...form, ppm: e.target.value })} />
            <Input label="EC (mS/cm)" type="number" step="0.01" value={form.ec} onChange={(e) => setForm({ ...form, ec: e.target.value })} />
            <Input label="Suhu Air (°C)" type="number" step="0.1" value={form.waterTempC} onChange={(e) => setForm({ ...form, waterTempC: e.target.value })} />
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
