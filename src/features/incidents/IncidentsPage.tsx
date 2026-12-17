import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { updateIncidentStatusTx, writeAuditLog } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { INCIDENT_CATEGORY_LABELS, INCIDENT_STATUS_LABELS, RISK_LEVEL_LABELS } from '@/domain/constants';
import { incidentSchema } from '@/domain/validation';
import { formatDateShort } from '@/utils/format';
import { generateCode, generateId } from '@/utils/id';
import type { Incident, IncidentCategory, IncidentStatus, RiskLevel } from '@/types/entities';
import { Badge, Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select, Textarea } from '@/components/ui';

export const IncidentsPage: React.FC = () => {
  const { currentUser, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const incidents = useLiveQuery(() => db.incidents.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const historyAll = useLiveQuery(() => db.incidentHistory.toArray(), []);

  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedInc, setSelectedInc] = useState<Incident | null>(null);
  const [nextStatus, setNextStatus] = useState<IncidentStatus>('DALAM_PENANGANAN');
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    areaId: '',
    category: 'KUALITAS_AIR_DAN_NUTRISI' as IncidentCategory,
    title: '',
    description: '',
    riskLevel: 'SEDANG' as RiskLevel,
    affectedPlants: '10',
    responsibleId: '',
    deadlineDate: '',
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && areas && staff) {
      setForm((p) => ({
        ...p,
        areaId: searchParams.get('area') ?? areas[0]?.id ?? '',
        responsibleId: currentUser.id,
      }));
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, areas, staff, currentUser.id]);

  if (!incidents || !areas || !staff || !historyAll) return <LoadingState />;

  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));

  const filtered = incidents
    .filter((i) => (statusFilter === 'OPEN' ? i.status !== 'SELESAI' : statusFilter === 'ALL' ? true : i.status === statusFilter))
    .sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = incidentSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    if (isCloud) { try { await cloudCommand('createIncident', [parsed.data]); notify('Temuan tersimpan.'); setModalOpen(false); } catch (e) { setError((e as Error).message); } return; }
    const nowIso = new Date().toISOString();
    const id = generateId();
    const count = await db.incidents.count();
    await db.transaction('rw', [db.incidents, db.incidentHistory, db.auditLogs], async () => {
      await db.incidents.add({
        id,
        incidentCode: generateCode('TMN', count + 1),
        detectedAt: nowIso,
        areaId: parsed.data.areaId,
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description,
        suspectedCause: parsed.data.suspectedCause,
        riskLevel: parsed.data.riskLevel,
        affectedPlants: parsed.data.affectedPlants,
        reporterId: currentUser.id,
        responsibleId: parsed.data.responsibleId,
        deadlineDate: parsed.data.deadlineDate || undefined,
        status: 'BARU_DILAPORKAN',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await db.incidentHistory.add({
        id: generateId(),
        incidentId: id,
        actorId: currentUser.id,
        fromStatus: null,
        toStatus: 'BARU_DILAPORKAN',
        note: 'Temuan baru dilaporkan.',
        createdAt: nowIso,
      });
      await writeAuditLog(currentUser, 'CREATE_INCIDENT', 'incidents', id, `Melaporkan temuan: ${parsed.data.title}.`);
    });
    notify('Temuan masalah berhasil dilaporkan.');
    setModalOpen(false);
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInc) return;
    await updateIncidentStatusTx(selectedInc.id, nextStatus, statusNote, currentUser);
    notify(`Status temuan ${selectedInc.incidentCode} diperbarui.`);
    setSelectedInc(null);
    setStatusNote('');
  };

  const selectedHistory = selectedInc
    ? historyAll.filter((h) => h.incidentId === selectedInc.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Temuan & Masalah Operasional"
        subtitle="Pelacakan insiden kebun, penanggung jawab, tindakan korektif, dan riwayat perubahan status permanen."
        actions={
          <Button
            onClick={() => {
              setForm({
                areaId: areas[0]?.id ?? '',
                category: 'KUALITAS_AIR_DAN_NUTRISI',
                title: '',
                description: '',
                riskLevel: 'SEDANG',
                affectedPlants: '10',
                responsibleId: currentUser.id,
                deadlineDate: '',
              });
              setError('');
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Laporkan Temuan
          </Button>
        }
      />

      <Card padding="sm">
        <div className="w-56">
          <Select
            aria-label="Filter status temuan"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'OPEN', label: 'Belum Selesai' },
              { value: 'ALL', label: 'Semua Temuan' },
              ...(Object.keys(INCIDENT_STATUS_LABELS) as IncidentStatus[]).map((s) => ({
                value: s,
                label: INCIDENT_STATUS_LABELS[s],
              })),
            ]}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((inc) => (
          <Card key={inc.id} className="flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-ink-muted">
                    {inc.incidentCode} · Area {areaById.get(inc.areaId)?.code ?? '—'} · {formatDateShort(inc.detectedAt)}
                  </div>
                  <h3 className="text-sm font-semibold text-ink mt-0.5">{inc.title}</h3>
                </div>
                <Badge tone={inc.riskLevel === 'TINGGI' ? 'danger' : inc.riskLevel === 'SEDANG' ? 'warning' : 'neutral'}>
                  Risiko {RISK_LEVEL_LABELS[inc.riskLevel]}
                </Badge>
              </div>
              <p className="text-xs text-ink-secondary mt-2">{inc.description}</p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-line">
              <div className="flex items-center gap-2">
                <Badge tone={inc.status === 'SELESAI' ? 'success' : 'info'}>
                  {INCIDENT_STATUS_LABELS[inc.status]}
                </Badge>
                <span className="text-[11px] text-ink-muted">
                  PIC: {staffById.get(inc.responsibleId)?.fullName.split(' ')[0] ?? '—'}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedInc(inc);
                  setNextStatus(inc.status);
                  setStatusNote('');
                }}
              >
                Detail / Ubah Status
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Laporkan Temuan Baru">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Area"
              value={form.areaId}
              onChange={(e) => setForm({ ...form, areaId: e.target.value })}
              options={areas.filter((a) => !a.isArchived).map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` }))}
            />
            <Select
              label="Kategori"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as IncidentCategory })}
              options={(Object.keys(INCIDENT_CATEGORY_LABELS) as IncidentCategory[]).map((k) => ({
                value: k,
                label: INCIDENT_CATEGORY_LABELS[k],
              }))}
            />
          </div>
          <Input label="Judul Temuan" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <Textarea label="Deskripsi" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          <div className="grid grid-cols-3 gap-3">
            <Select
              label="Tingkat Risiko"
              value={form.riskLevel}
              onChange={(e) => setForm({ ...form, riskLevel: e.target.value as RiskLevel })}
              options={[
                { value: 'RENDAH', label: 'Rendah' },
                { value: 'SEDANG', label: 'Sedang' },
                { value: 'TINGGI', label: 'Tinggi' },
              ]}
            />
            <Input label="Tanaman Terdampak" type="number" min="0" value={form.affectedPlants} onChange={(e) => setForm({ ...form, affectedPlants: e.target.value })} />
            <Input label="Tenggat" type="date" value={form.deadlineDate} onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })} />
          </div>
          <Select
            label="Penanggung Jawab"
            value={form.responsibleId}
            onChange={(e) => setForm({ ...form, responsibleId: e.target.value })}
            options={staff.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Kirim Laporan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selectedInc)} onClose={() => setSelectedInc(null)} title={`Riwayat Temuan ${selectedInc?.incidentCode ?? ''}`}>
        {selectedInc && (
          <div className="space-y-4">
            <div className="text-sm">
              <div className="font-semibold text-ink">{selectedInc.title}</div>
              <p className="text-ink-secondary mt-1">{selectedInc.description}</p>
            </div>
            <form onSubmit={handleUpdateStatus} className="space-y-3 border-t border-line pt-3">
              <Select
                label="Perbarui Status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as IncidentStatus)}
                options={(Object.keys(INCIDENT_STATUS_LABELS) as IncidentStatus[]).map((s) => ({
                  value: s,
                  label: INCIDENT_STATUS_LABELS[s],
                }))}
              />
              <Textarea label="Catatan Tindakan" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} required />
              <div className="flex justify-end">
                <Button type="submit" size="sm">Simpan Status</Button>
              </div>
            </form>
            <div className="border-t border-line pt-3">
              <div className="text-xs font-semibold text-ink-secondary mb-2">Riwayat Perubahan Status</div>
              <div className="space-y-2">
                {selectedHistory.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-input bg-canvas border border-line text-xs">
                    <div className="font-medium text-ink">
                      {h.fromStatus ? `${INCIDENT_STATUS_LABELS[h.fromStatus]} → ` : ''}
                      {INCIDENT_STATUS_LABELS[h.toStatus]}
                    </div>
                    <div className="text-ink-secondary mt-0.5">{h.note}</div>
                    <div className="text-ink-muted mt-0.5">
                      {formatDateShort(h.createdAt)} · {staffById.get(h.actorId)?.fullName ?? '—'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default IncidentsPage;
