import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Edit2 } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { useApp } from '@/app/providers/AppContext';
import { generateId } from '@/utils/id';
import type { CropVariety, VerificationStatus } from '@/types/entities';
import { Badge, Button, Card, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const CropsPage: React.FC = () => {
  const { can, notify } = useApp();
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CropVariety | null>(null);
  const [form, setForm] = useState({
    cropName: '',
    varietyName: '',
    category: 'Sayuran Daun',
    nurseryDays: '10',
    harvestDays: '30',
    targetWeightGrams: '100',
    expectedSurvivalPct: '92',
    expectedLossPct: '5',
    verificationStatus: 'unverified' as VerificationStatus,
  });

  if (!crops) return <LoadingState />;

  const openEdit = (c: CropVariety) => {
    setEditing(c);
    setForm({
      cropName: c.cropName,
      varietyName: c.varietyName,
      category: c.category,
      nurseryDays: String(c.nurseryDays ?? ''),
      harvestDays: String(c.harvestDays ?? ''),
      targetWeightGrams: String(c.targetWeightGrams ?? ''),
      expectedSurvivalPct: String(c.expectedSurvivalPct ?? ''),
      expectedLossPct: String(c.expectedLossPct ?? ''),
      verificationStatus: c.verificationStatus,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const payload = {
      cropName: form.cropName.trim(),
      varietyName: form.varietyName.trim(),
      category: form.category.trim(),
      nurseryDays: form.nurseryDays ? Number(form.nurseryDays) : null,
      harvestDays: form.harvestDays ? Number(form.harvestDays) : null,
      targetWeightGrams: form.targetWeightGrams ? Number(form.targetWeightGrams) : null,
      expectedSurvivalPct: form.expectedSurvivalPct ? Number(form.expectedSurvivalPct) : null,
      expectedLossPct: form.expectedLossPct ? Number(form.expectedLossPct) : null,
      verificationStatus: form.verificationStatus,
      updatedAt: nowIso,
    };
    if (isCloud) { try { await cloudCommand('saveCrop', [editing?.id ?? null, payload]); notify('Komoditas tersimpan.'); setModalOpen(false); } catch (e) { notify((e as Error).message, 'error'); } return; }
    if (editing) {
      await db.crops.update(editing.id, payload);
      notify(`Parameter ${payload.varietyName} diperbarui. Siklus tanam lama tetap memakai snapshot historisnya.`);
    } else {
      await db.crops.add({
        id: generateId(),
        ...payload,
        harvestAgeBasis: 'transplant',
        plantsPerHole: 1,
        phMin: 5.8,
        phMax: 6.4,
        ecMin: 1.4,
        ecMax: 2.0,
        ppmMin: 800,
        ppmMax: 1150,
        waterTempMin: 22,
        waterTempMax: 28,
        harvestMethod: 'single',
        isActive: true,
        createdAt: nowIso,
      });
      notify(`Komoditas ${payload.varietyName} ditambahkan.`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Master Komoditas & Varietas"
        subtitle="Parameter referensi untuk estimasi panen. Perubahan tidak mengubah snapshot historis siklus yang sudah berjalan."
        actions={
          can('crops.manage') && (
            <Button onClick={() => { setEditing(null); setModalOpen(true); }}>
              <Plus className="w-4 h-4" /> Tambah Varietas
            </Button>
          )
        }
      />

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Varietas</th>
              <th className="text-left px-4 py-3 font-medium">Kategori</th>
              <th className="text-right px-4 py-3 font-medium">Semai (hr)</th>
              <th className="text-right px-4 py-3 font-medium">Panen (hr)</th>
              <th className="text-right px-4 py-3 font-medium">Target Bobot</th>
              <th className="text-right px-4 py-3 font-medium">Daya Hidup</th>
              <th className="text-right px-4 py-3 font-medium">Susut</th>
              <th className="text-left px-4 py-3 font-medium">Status Parameter</th>
              {can('crops.manage') && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {crops.map((c) => (
              <tr key={c.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-ink">{c.varietyName}</div>
                  <div className="text-xs text-ink-muted">{c.cropName}</div>
                </td>
                <td className="px-4 py-2.5">{c.category}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{c.nurseryDays ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{c.harvestDays ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {c.targetWeightGrams !== null ? `${c.targetWeightGrams} g` : '—'}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {c.expectedSurvivalPct !== null ? `${c.expectedSurvivalPct}%` : '—'}
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {c.expectedLossPct !== null ? `${c.expectedLossPct}%` : '—'}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={c.verificationStatus === 'verified' ? 'success' : 'warning'}>
                    {c.verificationStatus === 'verified' ? 'Terverifikasi' : 'Belum Verifikasi'}
                  </Badge>
                </td>
                {can('crops.manage') && (
                  <td className="px-4 py-2.5 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                      <Edit2 className="w-3.5 h-3.5" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit ${editing.varietyName}` : 'Tambah Komoditas'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Nama Komoditas" value={form.cropName} onChange={(e) => setForm({ ...form, cropName: e.target.value })} required />
            <Input label="Nama Varietas" value={form.varietyName} onChange={(e) => setForm({ ...form, varietyName: e.target.value })} required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Durasi Semai (hari)" type="number" value={form.nurseryDays} onChange={(e) => setForm({ ...form, nurseryDays: e.target.value })} />
            <Input label="Durasi Panen (hari)" type="number" value={form.harvestDays} onChange={(e) => setForm({ ...form, harvestDays: e.target.value })} />
            <Input label="Target Bobot (gram)" type="number" value={form.targetWeightGrams} onChange={(e) => setForm({ ...form, targetWeightGrams: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Daya Hidup (%)" type="number" value={form.expectedSurvivalPct} onChange={(e) => setForm({ ...form, expectedSurvivalPct: e.target.value })} />
            <Input label="Susut Panen (%)" type="number" value={form.expectedLossPct} onChange={(e) => setForm({ ...form, expectedLossPct: e.target.value })} />
            <Select
              label="Verifikasi"
              value={form.verificationStatus}
              onChange={(e) => setForm({ ...form, verificationStatus: e.target.value as VerificationStatus })}
              options={[
                { value: 'unverified', label: 'Belum Verifikasi' },
                { value: 'verified', label: 'Terverifikasi' },
              ]}
            />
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

export default CropsPage;
