import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createPlantingCycleTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { PLANTING_STATUS_LABELS } from '@/domain/constants';
import { plantingCycleSchema } from '@/domain/validation';
import { formatDateShort, formatKg, formatNumber, getJakartaToday } from '@/utils/format';
import type { PlantingStatus } from '@/types/entities';
import { Badge, Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select, Textarea } from '@/components/ui';

export const PlantingPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    cropVarietyId: '',
    areaId: '',
    sowingDate: getJakartaToday(),
    transplantDate: getJakartaToday(),
    occupiedHoles: '100',
    transplantedPlants: '100',
    responsibleId: '',
    notes: '',
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && crops && areas && staff && can('planting.manage')) {
      setForm({
        cropVarietyId: crops[0]?.id ?? '',
        areaId: searchParams.get('area') ?? areas.find((a) => a.areaFunction === 'production')?.id ?? '',
        sowingDate: getJakartaToday(),
        transplantDate: getJakartaToday(),
        occupiedHoles: '100',
        transplantedPlants: '100',
        responsibleId: currentUser.id,
        notes: '',
      });
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, crops, areas, staff, currentUser.id, can]);

  const filtered = useMemo(() => {
    if (!cycles) return [];
    return cycles
      .filter((c) => !c.isArchived)
      .filter((c) => {
        if (statusFilter === 'ACTIVE') return c.status !== 'SELESAI' && c.status !== 'GAGAL';
        if (statusFilter === 'ALL') return true;
        return c.status === statusFilter;
      })
      .filter((c) =>
        `${c.batchCode} ${c.varietyNameSnapshot}`.toLowerCase().includes(search.toLowerCase())
      )
      .sort((a, b) => b.sowingDate.localeCompare(a.sowingDate));
  }, [cycles, statusFilter, search]);

  if (!cycles || !areas || !crops || !staff) return <LoadingState />;

  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = plantingCycleSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    try {
      await createPlantingCycleTx(
        {
          cropVarietyId: parsed.data.cropVarietyId,
          areaId: parsed.data.areaId,
          sowingDate: parsed.data.sowingDate,
          transplantDate: parsed.data.transplantDate || null,
          occupiedHoles: parsed.data.occupiedHoles,
          transplantedPlants: parsed.data.transplantedPlants,
          responsibleId: parsed.data.responsibleId,
          notes: parsed.data.notes,
        },
        currentUser
      );
      notify('Siklus tanam baru berhasil dibuat dan estimasi panen otomatis dihitung.');
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan siklus tanam.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Penanaman"
        subtitle="Daftar siklus tanam dengan snapshot parameter dan estimasi panen historis yang terjaga."
        actions={
          can('planting.manage') && (
            <Button
              onClick={() => {
                setForm({
                  cropVarietyId: crops[0]?.id ?? '',
                  areaId: areas.find((a) => a.areaFunction === 'production' && a.occupiedHoles === 0)?.id ?? areas[0]?.id ?? '',
                  sowingDate: getJakartaToday(),
                  transplantDate: getJakartaToday(),
                  occupiedHoles: '100',
                  transplantedPlants: '100',
                  responsibleId: currentUser.id,
                  notes: '',
                });
                setFormError('');
                setModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" /> Tambah Penanaman
            </Button>
          )
        }
      />

      <Card padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input placeholder="Cari kode batch atau komoditas..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select
            aria-label="Filter status siklus"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'ACTIVE', label: 'Siklus Aktif' },
              { value: 'ALL', label: 'Semua Status' },
              ...(Object.keys(PLANTING_STATUS_LABELS) as PlantingStatus[]).map((s) => ({
                value: s,
                label: PLANTING_STATUS_LABELS[s],
              })),
            ]}
          />
          <div className="flex items-center justify-end text-xs text-ink-muted">
            Menampilkan {filtered.length} siklus tanam
          </div>
        </div>
      </Card>

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Batch</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              <th className="text-left px-4 py-3 font-medium">Komoditas</th>
              <th className="text-left px-4 py-3 font-medium">Pindah Tanam</th>
              <th className="text-right px-4 py-3 font-medium">Populasi</th>
              <th className="text-left px-4 py-3 font-medium">Est. Panen</th>
              <th className="text-right px-4 py-3 font-medium">Est. Neto</th>
              <th className="text-left px-4 py-3 font-medium">PIC</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.slice(0, 40).map((c) => (
              <tr key={c.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5 font-semibold">{c.batchCode}</td>
                <td className="px-4 py-2.5">{areaById.get(c.areaId)?.code ?? '—'}</td>
                <td className="px-4 py-2.5">{c.varietyNameSnapshot}</td>
                <td className="px-4 py-2.5">{formatDateShort(c.transplantDate || c.sowingDate)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {formatNumber(Math.max(0, c.transplantedPlants - c.confirmedMortality))}
                </td>
                <td className="px-4 py-2.5">{formatDateShort(c.originalEstimatedHarvestDate)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {c.forecastComplete && c.originalEstimatedNetGrams !== null
                    ? formatKg(c.originalEstimatedNetGrams / 1000)
                    : <Badge tone="warning">Belum lengkap</Badge>}
                </td>
                <td className="px-4 py-2.5 text-xs text-ink-secondary">
                  {staffById.get(c.responsibleId)?.fullName ?? '—'}
                </td>
                <td className="px-4 py-2.5">
                  <Badge
                    tone={
                      c.status === 'GAGAL'
                        ? 'danger'
                        : c.status === 'SELESAI'
                        ? 'neutral'
                        : c.status === 'SIAP_PANEN'
                        ? 'forest'
                        : c.status === 'MENDEKATI_PANEN'
                        ? 'warning'
                        : 'success'
                    }
                  >
                    {PLANTING_STATUS_LABELS[c.status]}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Siklus Tanam">
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Komoditas / Varietas"
              value={form.cropVarietyId}
              onChange={(e) => setForm({ ...form, cropVarietyId: e.target.value })}
              options={crops.map((c) => ({ value: c.id, label: `${c.varietyName} (${c.harvestDays ?? '?'} hr)` }))}
            />
            <Select
              label="Area Tanam"
              value={form.areaId}
              onChange={(e) => setForm({ ...form, areaId: e.target.value })}
              options={areas
                .filter((a) => !a.isArchived && a.areaFunction === 'production')
                .map((a) => ({
                  value: a.id,
                  label: `${a.code} — tersisa ${a.capacityHoles !== null ? a.capacityHoles - a.occupiedHoles : '?'} lubang`,
                }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Tanggal Semai"
              type="date"
              value={form.sowingDate}
              onChange={(e) => setForm({ ...form, sowingDate: e.target.value })}
              required
            />
            <Input
              label="Tanggal Pindah Tanam"
              type="date"
              value={form.transplantDate}
              onChange={(e) => setForm({ ...form, transplantDate: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Lubang Tanam Terisi"
              type="number"
              min="1"
              value={form.occupiedHoles}
              onChange={(e) => setForm({ ...form, occupiedHoles: e.target.value })}
              required
            />
            <Input
              label="Jumlah Tanaman Pindah Tanam"
              type="number"
              min="0"
              value={form.transplantedPlants}
              onChange={(e) => setForm({ ...form, transplantedPlants: e.target.value })}
              required
            />
          </div>
          <Select
            label="Penanggung Jawab"
            value={form.responsibleId}
            onChange={(e) => setForm({ ...form, responsibleId: e.target.value })}
            options={staff.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <Textarea
            label="Catatan"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Penanaman</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PlantingPage;
