import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { recordHarvestTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { harvestRecordSchema } from '@/domain/validation';
import { formatDateShort, formatKg, formatNumber, formatPercent, getJakartaTime, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const HarvestingPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const harvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);

  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [closeCycle, setCloseCycle] = useState(false);
  const [form, setForm] = useState({
    plantingCycleId: '',
    harvestDate: getJakartaToday(),
    harvestTime: getJakartaTime(),
    harvestedPlants: '100',
    grossWeightGrams: '9500',
    saleableWeightGrams: '9000',
    rejectedWeightGrams: '300',
    lossWeightGrams: '200',
    qualityGrade: 'A' as 'A' | 'B' | 'C',
    notes: '',
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && cycles && can('harvest.record')) {
      const act = cycles.find((c) => !c.isArchived && c.status !== 'SELESAI' && c.status !== 'GAGAL');
      setForm((prev) => ({ ...prev, plantingCycleId: act?.id ?? '' }));
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, cycles, can]);

  if (!harvests || !cycles || !areas) return <LoadingState />;

  const cycleById = new Map(cycles.map((c) => [c.id, c]));
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const activeCycles = cycles.filter((c) => !c.isArchived && c.status !== 'SELESAI' && c.status !== 'GAGAL');

  const totalGrossKg = harvests.reduce((s, h) => s + h.grossWeightGrams, 0) / 1000;
  const totalSaleableKg = harvests.reduce((s, h) => s + h.saleableWeightGrams, 0) / 1000;
  const totalRejectPct =
    totalGrossKg > 0 ? (harvests.reduce((s, h) => s + h.rejectedWeightGrams, 0) / 1000 / totalGrossKg) * 100 : null;
  const totalLossPct =
    totalGrossKg > 0 ? (harvests.reduce((s, h) => s + h.lossWeightGrams, 0) / 1000 / totalGrossKg) * 100 : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = harvestRecordSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    try {
      await recordHarvestTx({ ...parsed.data, closeCycle }, currentUser);
      notify('Realisasi panen tercatat dan stok hasil panen diperbarui satu kali.');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat panen.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Realisasi Panen"
        subtitle="Pencatatan panen aktual dengan validasi neraca massa (Bruto = Layak Jual + Reject + Susut)."
        actions={
          can('harvest.record') && (
            <Button
              onClick={() => {
                setForm({
                  plantingCycleId: activeCycles[0]?.id ?? '',
                  harvestDate: getJakartaToday(),
                  harvestTime: getJakartaTime(),
                  harvestedPlants: '100',
                  grossWeightGrams: '9500',
                  saleableWeightGrams: '9000',
                  rejectedWeightGrams: '300',
                  lossWeightGrams: '200',
                  qualityGrade: 'A',
                  notes: '',
                });
                setCloseCycle(false);
                setError('');
                setModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" /> Catat Panen
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total Panen Bruto" value={formatKg(totalGrossKg)} />
        <KpiCard label="Total Layak Jual" value={formatKg(totalSaleableKg)} tone="success" />
        <KpiCard label="Rata-rata Reject" value={formatPercent(totalRejectPct)} tone="warning" />
        <KpiCard label="Rata-rata Susut" value={formatPercent(totalLossPct)} />
      </div>

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Batch / Area</th>
              <th className="text-right px-4 py-3 font-medium">Tanaman</th>
              <th className="text-right px-4 py-3 font-medium">Bruto</th>
              <th className="text-right px-4 py-3 font-medium">Layak Jual</th>
              <th className="text-right px-4 py-3 font-medium">Reject</th>
              <th className="text-right px-4 py-3 font-medium">Susut</th>
              <th className="text-left px-4 py-3 font-medium">Grade</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {harvests
              .slice()
              .sort((a, b) => b.harvestDate.localeCompare(a.harvestDate))
              .slice(0, 40)
              .map((h) => (
                <tr key={h.id} className="hover:bg-canvas/70">
                  <td className="px-4 py-2.5 font-semibold">{h.harvestCode}</td>
                  <td className="px-4 py-2.5">{formatDateShort(h.harvestDate)}</td>
                  <td className="px-4 py-2.5">
                    {cycleById.get(h.plantingCycleId)?.batchCode ?? '—'} ·{' '}
                    <span className="text-ink-muted">{areaById.get(h.areaId)?.code ?? '—'}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(h.harvestedPlants)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatKg(h.grossWeightGrams / 1000)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-status-success">
                    {formatKg(h.saleableWeightGrams / 1000)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-status-danger">
                    {formatKg(h.rejectedWeightGrams / 1000)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatKg(h.lossWeightGrams / 1000)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={h.qualityGrade === 'A' ? 'success' : h.qualityGrade === 'B' ? 'warning' : 'danger'}>
                      Grade {h.qualityGrade}
                    </Badge>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Realisasi Panen">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Select
            label="Siklus Tanam"
            value={form.plantingCycleId}
            onChange={(e) => setForm({ ...form, plantingCycleId: e.target.value })}
            options={activeCycles.map((c) => ({
              value: c.id,
              label: `${c.batchCode} — ${areaById.get(c.areaId)?.code ?? ''} (${c.varietyNameSnapshot})`,
            }))}
          />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Tanggal" type="date" value={form.harvestDate} onChange={(e) => setForm({ ...form, harvestDate: e.target.value })} required />
            <Input label="Jam" type="time" value={form.harvestTime} onChange={(e) => setForm({ ...form, harvestTime: e.target.value })} required />
            <Input label="Tanaman Dipanen" type="number" min="1" value={form.harvestedPlants} onChange={(e) => setForm({ ...form, harvestedPlants: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Bruto (g)" type="number" min="1" value={form.grossWeightGrams} onChange={(e) => setForm({ ...form, grossWeightGrams: e.target.value })} required />
            <Input label="Layak Jual (g)" type="number" min="0" value={form.saleableWeightGrams} onChange={(e) => setForm({ ...form, saleableWeightGrams: e.target.value })} required />
            <Input label="Reject (g)" type="number" min="0" value={form.rejectedWeightGrams} onChange={(e) => setForm({ ...form, rejectedWeightGrams: e.target.value })} required />
            <Input label="Susut (g)" type="number" min="0" value={form.lossWeightGrams} onChange={(e) => setForm({ ...form, lossWeightGrams: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <Select
              label="Grade Kualitas"
              value={form.qualityGrade}
              onChange={(e) => setForm({ ...form, qualityGrade: e.target.value as 'A' | 'B' | 'C' })}
              options={[
                { value: 'A', label: 'Grade A' },
                { value: 'B', label: 'Grade B' },
                { value: 'C', label: 'Grade C' },
              ]}
            />
            <label className="flex items-center gap-2 text-sm text-ink pt-5">
              <input
                type="checkbox"
                checked={closeCycle}
                onChange={(e) => setCloseCycle(e.target.checked)}
                className="w-4 h-4 accent-forest"
              />
              <span>Tutup siklus tanam ini</span>
            </label>
          </div>
          <Input label="Catatan" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Panen</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default HarvestingPage;
