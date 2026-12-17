import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createNurseryBatchTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { calculateGerminationRate, calculateRemainingSeedlings } from '@/domain/calculations';
import { addCalendarDays, formatDateShort, formatNumber, formatPercent, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const NurseryPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const batches = useLiveQuery(() => db.nurseryBatches.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    sowingDate: getJakartaToday(),
    cropVarietyId: '',
    nurseryAreaId: '',
    seedLot: '',
    seedsSown: '500',
    successfulSeedlings: '460',
  });

  if (!batches || !crops || !areas) return <LoadingState />;

  const cropById = new Map(crops.map((c) => [c.id, c]));
  const areaById = new Map(areas.map((a) => [a.id, a]));
  const nurseryAreas = areas.filter((a) => a.areaFunction === 'nursery' || a.installationType === 'NURSERY');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const seeds = Number(form.seedsSown);
      const ok = Number(form.successfulSeedlings);
      const crop = cropById.get(form.cropVarietyId);
      await createNurseryBatchTx(
        {
          sowingDate: form.sowingDate,
          cropVarietyId: form.cropVarietyId,
          seedLot: form.seedLot.trim() || undefined,
          seedsSown: seeds,
          successfulSeedlings: ok,
          failedSeedlings: Math.max(0, seeds - ok),
          transplantedSeedlings: 0,
          rejectedSeedlings: 0,
          nurseryAreaId: form.nurseryAreaId,
          expectedTransplantDate: addCalendarDays(form.sowingDate, crop?.nurseryDays ?? 10),
          responsibleId: currentUser.id,
        },
        currentUser
      );
      notify('Batch persemaian berhasil dicatat.');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan persemaian.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Persemaian & Pembibitan"
        subtitle="Pantau daya kecambah, alokasi pindah tanam, dan sisa bibit di meja semai."
        actions={
          can('nursery.manage') && (
            <Button
              onClick={() => {
                setForm({
                  sowingDate: getJakartaToday(),
                  cropVarietyId: crops[0]?.id ?? '',
                  nurseryAreaId: nurseryAreas[0]?.id ?? areas[0]?.id ?? '',
                  seedLot: '',
                  seedsSown: '500',
                  successfulSeedlings: '460',
                });
                setError('');
                setModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" /> Tambah Semai
            </Button>
          )
        }
      />

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tgl Semai</th>
              <th className="text-left px-4 py-3 font-medium">Komoditas</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              <th className="text-right px-4 py-3 font-medium">Benih</th>
              <th className="text-right px-4 py-3 font-medium">Berhasil</th>
              <th className="text-right px-4 py-3 font-medium">Daya Kecambah</th>
              <th className="text-right px-4 py-3 font-medium">Dipindah</th>
              <th className="text-right px-4 py-3 font-medium">Sisa Bibit</th>
              <th className="text-left px-4 py-3 font-medium">Est. Pindah</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {batches
              .slice()
              .sort((a, b) => b.sowingDate.localeCompare(a.sowingDate))
              .map((b) => {
                const germ = calculateGerminationRate(b.successfulSeedlings, b.seedsSown);
                const rem = calculateRemainingSeedlings(
                  b.successfulSeedlings,
                  b.transplantedSeedlings,
                  b.rejectedSeedlings
                );
                return (
                  <tr key={b.id} className="hover:bg-canvas/70">
                    <td className="px-4 py-2.5 font-semibold">{b.batchCode}</td>
                    <td className="px-4 py-2.5">{formatDateShort(b.sowingDate)}</td>
                    <td className="px-4 py-2.5">{cropById.get(b.cropVarietyId)?.varietyName ?? '—'}</td>
                    <td className="px-4 py-2.5">{areaById.get(b.nurseryAreaId)?.code ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(b.seedsSown)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(b.successfulSeedlings)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <Badge tone={(germ ?? 0) >= 85 ? 'success' : 'warning'}>{formatPercent(germ)}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(b.transplantedSeedlings)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatNumber(rem)}</td>
                    <td className="px-4 py-2.5">{formatDateShort(b.expectedTransplantDate)}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Batch Persemaian">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Tanggal Semai"
              type="date"
              value={form.sowingDate}
              onChange={(e) => setForm({ ...form, sowingDate: e.target.value })}
              required
            />
            <Input
              label="Lot Benih (opsional)"
              value={form.seedLot}
              onChange={(e) => setForm({ ...form, seedLot: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Komoditas"
              value={form.cropVarietyId}
              onChange={(e) => setForm({ ...form, cropVarietyId: e.target.value })}
              options={crops.map((c) => ({ value: c.id, label: c.varietyName }))}
            />
            <Select
              label="Meja Persemaian"
              value={form.nurseryAreaId}
              onChange={(e) => setForm({ ...form, nurseryAreaId: e.target.value })}
              options={(nurseryAreas.length ? nurseryAreas : areas).map((a) => ({
                value: a.id,
                label: `${a.code} — ${a.name}`,
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Benih Disemai"
              type="number"
              min="1"
              value={form.seedsSown}
              onChange={(e) => setForm({ ...form, seedsSown: e.target.value })}
              required
            />
            <Input
              label="Bibit Berhasil"
              type="number"
              min="0"
              value={form.successfulSeedlings}
              onChange={(e) => setForm({ ...form, successfulSeedlings: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Semai</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default NurseryPage;
