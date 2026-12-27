import {IncidentPhotos,PhotoPicker} from './IncidentPhotos';
import {addPhotos,photosAvailable,removeAllPhotos} from './photos';
import {RowMenu} from '@/components/ui/RowMenu';
import {MoreFields} from '@/components/ui/MoreFields';
import {selectableRow} from '@/components/ui/selectableRow';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { correctIncidentTx, writeAuditLog } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { INCIDENT_CATEGORY_LABELS, INCIDENT_STATUS_LABELS, RISK_LEVEL_LABELS } from '@/domain/constants';
import { incidentSchema } from '@/domain/validation';
import { agoText, formatDateShort, getJakartaToday } from '@/utils/format';
import { generateCode, generateId } from '@/utils/id';
import type { Incident, IncidentCategory, IncidentStatus, RiskLevel } from '@/types/entities';
import { Badge, Button,CancelButton, Card, EmptyState, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select, Textarea} from '@/components/ui';

import { ALL_DATES, dayOf, inDateRange, rangeFromUrl, type DateRange } from '@/domain/dateRange';
import { DateMenu } from '@/components/ui/DateMenu';

export const IncidentsPage: React.FC = () => {
  const { currentUser, notify, can } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const incidents = useLiveQuery(() => db.incidents.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const historyAll = useLiveQuery(() => db.incidentHistory.toArray(), []);

  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [period, setPeriod] = useState<DateRange>(() => rangeFromUrl() ?? ALL_DATES);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedInc, setSelectedInc] = useState<Incident | null>(null);
  const [busy,setBusy]=useState(false);
  const [editForm,setEditForm]=useState({areaId:'',title:'',description:'',category:'LAINNYA' as IncidentCategory,riskLevel:'SEDANG' as RiskLevel,affectedPlants:'',responsibleId:'',deadlineDate:'',suspectedCause:'',correctiveAction:'',status:'BARU_DILAPORKAN' as IncidentStatus});
  const openIncident=(inc:Incident)=>{setSelectedInc(inc);setEditForm({areaId:inc.areaId,title:inc.title,description:inc.description,category:inc.category,riskLevel:inc.riskLevel,affectedPlants:inc.affectedPlants==null?'':String(inc.affectedPlants),responsibleId:inc.responsibleId,deadlineDate:inc.deadlineDate??'',suspectedCause:inc.suspectedCause??'',correctiveAction:inc.correctiveAction??'',status:inc.status});setStatusNote('');setError('');};
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [form, setForm] = useState({
    areaId: '',
    category: 'KUALITAS_AIR_DAN_NUTRISI' as IncidentCategory,
    title: '',
    description: '',
    riskLevel: 'SEDANG' as RiskLevel,
    affectedPlants: '',
    responsibleId: '',
    deadlineDate: '',
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && areas && staff) {
      setForm((p) => ({
        ...p,
        areaId: searchParams.get('area') ?? '',
        responsibleId: currentUser.id,
      }));
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, areas, staff, currentUser.id]);
  // Dibuka langsung dari pencarian.
  const wanted = searchParams.get('buka');
  useEffect(() => {
    if (!wanted || !incidents) return;
    const found = incidents.find((i) => i.id === wanted);
    if (found) openIncident(found);
    const next = new URLSearchParams(searchParams);
    next.delete('buka');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, incidents]);

  if (!incidents || !areas || !staff || !historyAll) return <LoadingState />;

  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));

  const urgent = (i: Incident) => i.status !== 'SELESAI' && i.riskLevel === 'TINGGI';
  const filtered = incidents
    .filter((i) => inDateRange(dayOf(i.detectedAt), period))
    .filter((i) => (statusFilter === 'OPEN' ? i.status !== 'SELESAI' : statusFilter === 'ALL' ? true : i.status === statusFilter))
    .sort((a, b) => Number(urgent(b)) - Number(urgent(a)) || b.detectedAt.localeCompare(a.detectedAt));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = incidentSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    if (busy) return;
    if (isCloud) {
      setBusy(true);
      try {
        const before = new Set((await db.incidents.toArray()).map(i => i.id));
        await cloudCommand('createIncident', [parsed.data]);
        let failed = photos.length;
        if (photos.length) {
          const made = (await db.incidents.toArray()).find(i => !before.has(i.id) && i.reporterId === currentUser.id && i.title === parsed.data.title);
          if (made) failed = await addPhotos(made.id, photos).catch(() => photos.length);
        }
        if (failed) notify(`Temuan tersimpan, tetapi ${failed} foto gagal diunggah. Buka temuannya untuk menambahkan lagi.`, 'error'); else notify('Temuan tersimpan.');
        setPhotos([]); setModalOpen(false);
      } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
      return;
    }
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
    if (!selectedInc||busy||!can('incidents.manage')) return;
    setBusy(true);setError('');
    try{await correctIncidentTx({id:selectedInc.id,expectedUpdatedAt:selectedInc.updatedAt,reason:statusNote,fields:{...editForm,correctiveAction:editForm.status==='SELESAI'&&!editForm.correctiveAction.trim()?statusNote:editForm.correctiveAction}},currentUser);
    notify(editForm.status!==selectedInc.status?`${selectedInc.incidentCode}: ${INCIDENT_STATUS_LABELS[editForm.status]}.`:`Perubahan ${selectedInc.incidentCode} disimpan.`);
    setSelectedInc(null);setStatusNote('');}
    catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan koreksi.');}finally{setBusy(false);}
  };

  const selectedHistory = selectedInc
    ? historyAll.filter((h) => h.incidentId === selectedInc.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Temuan & Masalah Operasional"
        subtitle="Masalah di kebun, siapa yang menangani, dan sampai mana penanganannya."
        actions={
          <Button
            onClick={() => {
              setForm({
                areaId: '',
                category: 'KUALITAS_AIR_DAN_NUTRISI',
                title: '',
                description: '',
                riskLevel: 'SEDANG',
                affectedPlants: '',
                responsibleId: currentUser.id,
                deadlineDate: '',
              });
              setError('');
              setPhotos([]);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Laporkan Temuan
          </Button>
        }
      />

      <Card padding="sm">
        <div className="flex flex-wrap items-center gap-2">
          <DateMenu name="temuan" value={period} onChange={setPeriod} />
          <div className="min-w-0 flex-[1_1_10rem] sm:max-w-xs"><Select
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
          /></div>
        </div>
      </Card>

      {!filtered.length && <Card><EmptyState title={incidents.length ? 'Tidak ada temuan pada pilihan ini' : 'Belum ada temuan'} description={incidents.length ? 'Ubah status atau tanggalnya untuk melihat temuan lain.' : 'Laporkan hama, pompa rusak, atau masalah lain supaya ada yang menindaklanjuti.'} /></Card>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((inc) => (
          <div key={inc.id} {...selectableRow('Buka temuan '+inc.incidentCode,()=>openIncident(inc),true)}><Card className="flex flex-col justify-between gap-3">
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
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <Badge tone={inc.status === 'SELESAI' ? 'success' : 'info'}>
                  {INCIDENT_STATUS_LABELS[inc.status]}
                </Badge>
                <span className="text-xs text-ink-muted">
                  {staffById.get(inc.responsibleId)?.fullName ?? '—'} · diperbarui {agoText(inc.updatedAt || inc.detectedAt)}
                </span>
                {inc.deadlineDate && inc.status !== 'SELESAI' && <span className={'text-xs ' + (inc.deadlineDate < getJakartaToday() ? 'font-semibold text-status-danger' : 'text-ink-muted')}>{inc.deadlineDate < getJakartaToday() ? 'Lewat tenggat ' : 'Tenggat '}{formatDateShort(inc.deadlineDate)}</span>}
              </div>
              <RowMenu label={inc.incidentCode} items={[{ text: can('incidents.manage') ? 'Buka dan tindak lanjuti' : 'Buka', icon: <Pencil size={16} />, run: () => openIncident(inc) }]} remove={can('incidents.manage') ? { kind: 'incident', id: inc.id, expectedUpdatedAt: inc.updatedAt ?? inc.createdAt, onRemoved: photosAvailable ? () => removeAllPhotos(inc.id) : undefined } : undefined} />
            </div>
          </Card></div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => { if (!busy) setModalOpen(false); }} title="Laporkan Temuan Baru">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Input label="Judul Temuan" placeholder="Contoh: pompa tandon C1 tersumbat" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Area"
              value={form.areaId}
              onChange={(e) => setForm({ ...form, areaId: e.target.value })}
              required
              options={[{ value: '', label: 'Pilih meja' }, ...areas.filter((a) => !a.isArchived).map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` }))]}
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
          <Textarea label="Deskripsi" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          <div>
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
          </div>
          {photosAvailable && <PhotoPicker files={photos} onChange={setPhotos} disabled={busy} />}
          <MoreFields key={String(modalOpen)} summary={`Penanggung jawab ${staffById.get(form.responsibleId)?.fullName ?? 'belum dipilih'}, tenggat, dan jumlah tanaman`}>
              <Input label="Jumlah tanaman terdampak (opsional)" type="number" min={0} step={1} value={form.affectedPlants} onChange={(e) => setForm({ ...form, affectedPlants: e.target.value })} placeholder="Belum diketahui" />
          <Select
            label="Penanggung Jawab"
            value={form.responsibleId}
            onChange={(e) => setForm({ ...form, responsibleId: e.target.value })}
            options={staff.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <Input label="Batas tindak lanjut (opsional)" type="date" value={form.deadlineDate} onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })} />
          </MoreFields>
          <div className="flex justify-end gap-2">
            <CancelButton onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim Laporan'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selectedInc)} onClose={() => {if(!busy)setSelectedInc(null);}} title={`Detail Temuan ${selectedInc?.incidentCode ?? ''}`}>
        {selectedInc && (
          <div className="space-y-4">
            <div className="text-sm">
              <div className="font-semibold text-ink">{selectedInc.title}</div>
              <p className="text-ink-secondary mt-1">{selectedInc.description}</p>
            </div>
            {photosAvailable && <IncidentPhotos key={selectedInc.id} incidentId={selectedInc.id} canAdd={can('incidents.manage') || [selectedInc.reporterId, selectedInc.responsibleId].includes(currentUser.id)} />}
            {can('incidents.manage')&&<form onSubmit={handleUpdateStatus} className="space-y-3 border-t border-line pt-3">
              {error&&<ErrorBanner message={error}/>}
              <fieldset disabled={busy} className="space-y-2"><legend className="text-sm font-semibold text-ink">Sampai mana sekarang?</legend>
                <div className="flex flex-wrap gap-2">{(Object.keys(INCIDENT_STATUS_LABELS) as IncidentStatus[]).filter(k=>k!=='BARU_DILAPORKAN'||selectedInc.status===k).map(k=><Button key={k} type="button" size="sm" variant={editForm.status===k?'primary':'outline'} aria-pressed={editForm.status===k} onClick={()=>setEditForm({...editForm,status:k})}>{INCIDENT_STATUS_LABELS[k]}</Button>)}</div>
              </fieldset>
              <Textarea label={editForm.status==='SELESAI'?'Apa yang dilakukan sampai beres?':'Apa yang sudah dilakukan?'} placeholder="Contoh: saringan pompa dibersihkan, aliran kembali lancar" value={statusNote} onChange={e=>setStatusNote(e.target.value)} required minLength={5} maxLength={500} disabled={busy}/>
              <MoreFields key={selectedInc.id} title="Ubah data temuan" summary="Judul, area, risiko, penanggung jawab, tenggat, dan penyebab">
              <Input label="Judul temuan" value={editForm.title} onChange={e=>setEditForm({...editForm,title:e.target.value})} disabled={busy} required/>
              <Textarea label="Deskripsi" value={editForm.description} onChange={e=>setEditForm({...editForm,description:e.target.value})} disabled={busy} required/>
              <Select label="Area" value={editForm.areaId} onChange={e=>setEditForm({...editForm,areaId:e.target.value})} disabled={busy} options={areas.filter(a=>!a.isArchived||a.id===selectedInc.areaId).map(a=>({value:a.id,label:a.code+' — '+a.name}))}/>
              <Select label="Kategori" value={editForm.category} onChange={e=>setEditForm({...editForm,category:e.target.value as IncidentCategory})} disabled={busy} options={Object.entries(INCIDENT_CATEGORY_LABELS).map(([value,label])=>({value,label}))}/>
              <Select label="Risiko" value={editForm.riskLevel} onChange={e=>setEditForm({...editForm,riskLevel:e.target.value as RiskLevel})} disabled={busy} options={Object.entries(RISK_LEVEL_LABELS).map(([value,label])=>({value,label}))}/>
              <Input label="Tanaman terdampak (opsional)" type="number" min="0" step="1" value={editForm.affectedPlants} onChange={e=>setEditForm({...editForm,affectedPlants:e.target.value})} disabled={busy}/>
              <Select label="Penanggung jawab" value={editForm.responsibleId} onChange={e=>setEditForm({...editForm,responsibleId:e.target.value})} disabled={busy} options={staff.filter(s=>s.isActive||s.id===selectedInc.responsibleId).map(s=>({value:s.id,label:s.fullName}))}/>
              <Input label="Tenggat" type="date" value={editForm.deadlineDate} onChange={e=>setEditForm({...editForm,deadlineDate:e.target.value})} disabled={busy}/>
              <Textarea label="Dugaan penyebab" value={editForm.suspectedCause} onChange={e=>setEditForm({...editForm,suspectedCause:e.target.value})} disabled={busy}/>
              <Textarea label="Tindakan korektif" value={editForm.correctiveAction} onChange={e=>setEditForm({...editForm,correctiveAction:e.target.value})} disabled={busy}/>
              </MoreFields>
              <div className="flex justify-end"><Button type="submit" size="sm" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
            </form>}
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
