import {RemoveOperationalButton} from '@/components/ui/RemoveOperationalButton';
import { mayEditOperational } from '@/domain/operationalRows';
import { RowActionButton } from '@/components/ui/RowActionButton';
import { OperationalRowEditor } from '@/features/operational/OperationalRowEditor';
import type { OperationalRow } from '@/domain/operationalRows';
import { selectableRow } from '@/components/ui/selectableRow';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createPackingBatchTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { PACKAGING_SIZES_GRAMS } from '@/domain/constants';
import { formatDateShort, formatKg, formatNumber, getJakartaToday } from '@/utils/format';
import { Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const PackingPage: React.FC = () => {
  const { currentUser, notify } = useApp();
  const batches = useLiveQuery(() => db.packingBatches.toArray(), []);
  const harvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);

  const [editing,setEditing]=useState<OperationalRow|null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    harvestRecordId: '',
    packingDate: getJakartaToday(),
    packSizeGrams: '250',
    packCount: '20',
    lossWeightGrams: '0',
  });

  if (!batches || !harvests || !crops) return <LoadingState />;

  const harvestById = new Map(harvests.map((h) => [h.id, h]));
  const cropById = new Map(crops.map((c) => [c.id, c]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const hrv = harvestById.get(form.harvestRecordId);
    if (!hrv) return;
    const packSize = Number(form.packSizeGrams);
    const packCount = Number(form.packCount);
    const packedWeight = packSize * packCount;
    const loss = Number(form.lossWeightGrams);
    const available=hrv.saleableWeightGrams-batches.filter(b=>b.harvestRecordId===hrv.id).reduce((n,b)=>n+b.packedWeightGrams+b.lossWeightGrams,0);
    const remaining = available - packedWeight - loss;
    if (remaining < 0) {
      setError('Total berat kemasan + susut melebihi berat layak jual panen sumber.');
      return;
    }
    try {
      await createPackingBatchTx(
        {
          harvestRecordId: hrv.id,
          cropVarietyId: hrv.cropVarietyId,
          packingDate: form.packingDate,
          availableInputGrams: available,
          packSizeGrams: packSize,
          packCount,
          packedWeightGrams: packedWeight,
          remainingWeightGrams: remaining,
          lossWeightGrams: loss,
          responsibleId: currentUser.id,
        },
        currentUser
      );
      notify('Batch sortasi & pengemasan berhasil dicatat.');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengemasan.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sortasi & Pengemasan"
        subtitle="Ketertelusuran pasca panen dari batch panen ke kemasan siap kirim."
        actions={
          <Button
            onClick={() => {
              setForm({
                harvestRecordId: harvests[0]?.id ?? '',
                packingDate: getJakartaToday(),
                packSizeGrams: '250',
                packCount: '10',
                lossWeightGrams: '0',
              });
              setError('');
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Tambah Batch Kemas
          </Button>
        }
      />

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Sumber Panen</th>
              <th className="text-left px-4 py-3 font-medium">Komoditas</th>
              <th className="text-right px-4 py-3 font-medium">Ukuran</th>
              <th className="text-right px-4 py-3 font-medium">Jumlah Pack</th>
              <th className="text-right px-4 py-3 font-medium">Dikemas</th>
              <th className="text-right px-4 py-3 font-medium">Sisa</th>
              <th className="text-right px-4 py-3 font-medium">Susut</th><th className="pf-row-actions p-2">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {batches.map((b) => (
              <tr key={b.id} {...selectableRow('Buka '+ b.packingCode,()=>setEditing({kind:'packing',row:b}),true)}>
                <td className="px-4 py-2.5 font-semibold">{b.packingCode}</td>
                <td className="px-4 py-2.5">{formatDateShort(b.packingDate)}</td>
                <td className="px-4 py-2.5">{harvestById.get(b.harvestRecordId)?.harvestCode ?? '—'}</td>
                <td className="px-4 py-2.5">{cropById.get(b.cropVarietyId)?.varietyName ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{b.packSizeGrams} g</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(b.packCount)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatKg(b.packedWeightGrams / 1000)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatKg(b.remainingWeightGrams / 1000)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatKg(b.lossWeightGrams / 1000)}</td><td className="pf-row-actions p-2"><div className="flex items-center gap-1"><RowActionButton label={b.packingCode} editable={mayEditOperational(currentUser,{kind:"packing",row:b})} onClick={()=>setEditing({kind:"packing",row:b})}/>{mayEditOperational(currentUser,{kind:"packing",row:b})&&<RemoveOperationalButton kind="packing" id={b.id} expectedUpdatedAt={b.updatedAt??b.createdAt}/>}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {editing&&<OperationalRowEditor key={editing.row.id} selected={editing} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi berhasil disimpan.')}/>}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Batch Pengemasan">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Select
            label="Sumber Hasil Panen"
            value={form.harvestRecordId}
            onChange={(e) => setForm({ ...form, harvestRecordId: e.target.value })}
            options={harvests.slice(0, 30).map((h) => ({
              value: h.id,
              label: `${h.harvestCode} — layak jual ${formatKg(h.saleableWeightGrams / 1000)}`,
            }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal Kemas" type="date" value={form.packingDate} onChange={(e) => setForm({ ...form, packingDate: e.target.value })} required />
            <Select
              label="Ukuran Kemasan"
              value={form.packSizeGrams}
              onChange={(e) => setForm({ ...form, packSizeGrams: e.target.value })}
              options={PACKAGING_SIZES_GRAMS.map((g) => ({ value: String(g), label: `${g} gram` }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Jumlah Kemasan" type="number" min="1" value={form.packCount} onChange={(e) => setForm({ ...form, packCount: e.target.value })} required />
            <Input label="Susut Kemas (gram)" type="number" min="0" value={form.lossWeightGrams} onChange={(e) => setForm({ ...form, lossWeightGrams: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PackingPage;
