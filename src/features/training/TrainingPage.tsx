import {TrainingProducePanel} from './TrainingProducePanel';
import {trainingProduceRevenue} from '@/domain/trainingProduce';
import {BookingPanel,TrainingMaster} from './BookingPanel';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { selectableRow } from '@/components/ui/selectableRow';
import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import type { TrainingEvent } from '@/types/entities';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { summarizeTrainingEvent } from '@/domain/batch4Management';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, Input, KpiCard, Modal, PageHeader, Select } from '@/components/ui';

type StoredTrainingEvent = TrainingEvent;

const PACKAGE_TEMPLATES: { label: string; title: string; syllabus: string; fee: number; mkt: number }[] = [
  { label: 'Kustom (Isi Manual)', title: '', syllabus: '', fee: 0, mkt: 0 },
  { label: 'Paket 1 — Pengenalan Hidroponik', title: 'Pelatihan Paket 1: Pengenalan Hidroponik', syllabus: 'Dasar nutrisi, pH/PPM, semai rockwool', fee: 0, mkt: 0 },
  { label: 'Paket 2 — NFT & Manajemen Tandon', title: 'Pelatihan Paket 2: NFT & Manajemen Tandon', syllabus: 'Instalasi gully, kalibrasi pompa, nutrisi mingguan', fee: 0, mkt: 0 },
  { label: 'Paket 3 — Bisnis Kebun Komersial', title: 'Pelatihan Paket 3: Bisnis Kebun Komersial', syllabus: 'HPP, estimasi panen, distribusi Horeca/retail', fee: 0, mkt: 0 },
  { label: 'Paket 4 — Workshop Komunitas / Sekolah', title: 'Pelatihan Paket 4: Workshop Komunitas', syllabus: 'Praktik tanam, starterkit mini, Q&A', fee: 0, mkt: 0 },
  { label: 'Paket 5 — Pendampingan Privat', title: 'Pelatihan Paket 5: Pendampingan Privat', syllabus: 'Audit kebun, SOP harian, jadwal panen', fee: 0, mkt: 0 },
];

export const TrainingPage: React.FC = () => {
  const { notify, can, currentUser } = useApp();
  const stored = useLiveQuery(()=>db.trainingEvents.toArray(),[]);
  const events = useMemo(()=>(stored||[]).filter(e=>!e.archivedAt),[stored]);
  const [section,setSection]=useState<'booking'|'history'>('booking');
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    packageName: PACKAGE_TEMPLATES[0].label,
    title: '',
    syllabus: '',
    eventDate: getJakartaToday(),
    participants: '0',
    revenueIdr: '0',
    expenseIdr: '0',
    teamFeeIdr: '0',
    marketingBudgetIdr: '0',
    primarySharePct: '60',
  });

  const summaries = useMemo(
    () =>
      events.filter(ev=>!ev.historicalReference&&(!ev.booking||ev.booking.status==="COMPLETED")).map((ev) => {
        const totalCost = ev.expenseIdr + (ev.teamFeeIdr ?? 0) + (ev.marketingBudgetIdr ?? 0);
        return {
          raw: ev,
          totalCost,
          summary: summarizeTrainingEvent({
            id: ev.id,
            title: ev.title,
            eventDate: ev.eventDate,
            participants: ev.participants,
            revenueIdr: ev.revenueIdr+trainingProduceRevenue(ev),
            expenseIdr: totalCost,
            primaryShareBps: Math.round(ev.primarySharePct * 100),
          }),
        };
      }),
    [events],
  );

  const history = events.filter(ev=>!!ev.historicalReference).sort((a,b)=>b.eventDate.localeCompare(a.eventDate));
  const edited = events.find(e=>e.id===editId);
  const editingHistory=!!edited?.historicalReference;
  const saveHistoryCell=async(ev:StoredTrainingEvent,key:"title"|"eventDate"|"participants",value:string)=>{
    const next={...ev,[key]:key==="participants"?Number(value):value};
    if(!next.title.trim()||next.title.length>120||!Number.isInteger(next.participants)||next.participants<0||!/^\d{4}-\d{2}-\d{2}$/.test(next.eventDate))throw new Error("Isi program, tanggal dan jumlah yang valid.");
    if(isCloud)await cloudCommand("saveTraining",[{...next,expectedUpdatedAt:ev.updatedAt}]);else await db.trainingEvents.put({...next,updatedAt:new Date().toISOString()});
    notify("Riwayat pelatihan disimpan.");
  };
  const totalRevenue = summaries.reduce((s, x) => s + x.summary.revenueIdr, 0);
  const totalExpense = summaries.reduce((s, x) => s + x.totalCost, 0);
  const totalProfit = totalRevenue - totalExpense;
  const totalPrimary = summaries.reduce((s, x) => s + x.summary.primaryShareIdr, 0);

  const openNew = () => {
    setEditId(null);
    setForm({
      packageName: PACKAGE_TEMPLATES[0].label,
      title: '',
      syllabus: '',
      eventDate: getJakartaToday(),
      participants: '0',
      revenueIdr: '0',
      expenseIdr: '0',
      teamFeeIdr: '0',
      marketingBudgetIdr: '0',
      primarySharePct: '60',
    });
    setModalOpen(true);
  };

  const openEdit = (ev: StoredTrainingEvent) => {
    setEditId(ev.id);
    setForm({
      packageName: ev.packageName ?? PACKAGE_TEMPLATES[0].label,
      title: ev.title,
      syllabus: ev.syllabus ?? '',
      eventDate: ev.eventDate,
      participants: String(ev.participants),
      revenueIdr: String(ev.revenueIdr),
      expenseIdr: String(ev.expenseIdr),
      teamFeeIdr: String(ev.teamFeeIdr ?? 0),
      marketingBudgetIdr: String(ev.marketingBudgetIdr ?? 0),
      primarySharePct: String(ev.primarySharePct),
    });
    setModalOpen(true);
  };

  const applyTemplate = (label: string) => {
    const tpl = PACKAGE_TEMPLATES.find((p) => p.label === label);
    if (!tpl) {
      setForm((prev) => ({ ...prev, packageName: label }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      packageName: tpl.label,
      title: tpl.title || prev.title,
      syllabus: tpl.syllabus || prev.syllabus,
      teamFeeIdr: String(tpl.fee),
      marketingBudgetIdr: String(tpl.mkt),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Math.min(100, Math.max(0, Math.round(Number(form.primarySharePct) || 0)));
    const record: StoredTrainingEvent = {
      id: editId ?? crypto.randomUUID(),
      packageName: form.packageName,
      title: form.title.trim(),
      syllabus: form.syllabus.trim(),
      eventDate: form.eventDate,
      participants: Math.max(0, Math.round(Number(form.participants) || 0)),
      revenueIdr: Math.max(0, Math.round(Number(form.revenueIdr) || 0)),
      expenseIdr: Math.max(0, Math.round(Number(form.expenseIdr) || 0)),
      teamFeeIdr: Math.max(0, Math.round(Number(form.teamFeeIdr) || 0)),
      marketingBudgetIdr: Math.max(0, Math.round(Number(form.marketingBudgetIdr) || 0)),
      primarySharePct: pct,
    };

    try {
      if(!can('training.manage'))throw new Error('Tidak memiliki izin mengelola pelatihan.');
      if(isCloud)await cloudCommand('saveTraining',[{...record,id:editId||undefined,expectedUpdatedAt:edited?.updatedAt}]);
      else { if(edited?.produceSales?.length&&edited.eventDate!==record.eventDate)throw Error("Tanggal terkait penjualan tidak dapat diubah.");await db.trainingEvents.put({...record,produceSales:edited?.produceSales,...(edited?.historicalReference?{historicalReference:edited.historicalReference}:{}),updatedAt:new Date().toISOString()}); if(!editingHistory)await db.agendaEvents.put({id:'training-'+record.id,title:record.title,date:record.eventDate,category:'PELATIHAN',source:'training',creatorId:currentUser.id,linkPath:'/pelatihan'}); }
      notify(editingHistory?'Riwayat pelatihan disimpan tanpa mencatat transaksi atau kalender baru.':'Program pelatihan disimpan dan kalender diperbarui.');setModalOpen(false);
    }catch(e){notify((e as Error).message,'error');}
  };

  const handleDelete = async (id: string) => {
    if (!can('training.manage')||!window.confirm('Arsipkan jadwal pelatihan ini?')) return;
    try{if(isCloud)await cloudCommand('archiveTraining',[id]);else {if(events.find(e=>e.id===id)?.produceSales?.some(s=>!s.reversedAt))throw Error('Balikkan penjualan sayur terlebih dahulu.');await db.trainingEvents.update(id,{archivedAt:new Date().toISOString()});await db.agendaEvents.update('training-'+id,{cancelledAt:new Date().toISOString()});}notify('Program pelatihan diarsipkan.');}catch(e){notify((e as Error).message,'error');}
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pelatihan & Bisdev"
        subtitle="Jadwal baru dan dokumentasi kegiatan yang telah terlaksana. Riwayat referensi tidak dihitung sebagai keuangan baru."
        actions={section==="history"&&
          <Button disabled={!can('training.manage')} onClick={openNew}>
            <Plus className="w-4 h-4" /> Tambah Pelatihan
          </Button>
        }
      />

      <div className="flex gap-2"><Button variant={section==='booking'?'primary':'outline'} onClick={()=>setSection('booking')}>Mendatang / Booking</Button><Button variant={section==='history'?'primary':'outline'} onClick={()=>setSection('history')}>Terlaksana & Bisdev</Button></div>
      <TrainingProducePanel/>
      {section==='booking'?<><BookingPanel/><TrainingMaster/></>:<>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total Pendapatan" value={formatCurrency(totalRevenue)} tone="success" />
        <KpiCard label="Total Biaya + Fee + Mkt" value={formatCurrency(totalExpense)} />
        <KpiCard label="Profit Bersih" value={formatCurrency(totalProfit)} tone={totalProfit >= 0 ? 'success' : 'danger'} />
        <KpiCard label="Alokasi Utama" value={formatCurrency(totalPrimary)} />
      </div>

      <Card className="p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas text-ink-secondary text-xs">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Program & Silabus</th>
              <th className="text-right px-4 py-3 font-medium">Peserta</th>
              <th className="text-right px-4 py-3 font-medium">Pendapatan</th>
              <th className="text-right px-4 py-3 font-medium">Total Biaya</th>
              <th className="text-right px-4 py-3 font-medium">Profit Bersih</th>
              <th className="text-right px-4 py-3 font-medium">Bagi Hasil</th>
              <th className="text-right px-4 py-3 font-medium">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {summaries.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-ink-secondary">
                  Belum ada jadwal pelatihan. Klik <strong>Tambah Pelatihan</strong> untuk mulai mencatat.
                </td>
              </tr>
            ) : (
              summaries.map(({ raw, totalCost, summary }) => (
                <tr key={raw.id} {...selectableRow("Edit "+raw.title,()=>openEdit(raw),can("training.manage")&&!raw.booking)}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{formatDateShort(raw.eventDate)}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{raw.title}</div>
                    {raw.syllabus && <div className="text-[11px] text-ink-secondary">{raw.syllabus}</div>}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{summary.participants}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(summary.revenueIdr)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <div>{formatCurrency(totalCost)}</div>
                    <div className="text-[10px] text-ink-secondary">
                      Fee {formatCurrency(raw.teamFeeIdr ?? 0)} · Mkt {formatCurrency(raw.marketingBudgetIdr ?? 0)}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                    <Badge tone={summary.isBreakEvenOrProfit ? 'success' : 'danger'}>
                      {formatCurrency(summary.netProfitIdr)}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs whitespace-nowrap">
                    {raw.primarySharePct}%: {formatCurrency(summary.primaryShareIdr)}
                    <br />
                    {100 - raw.primarySharePct}%: {formatCurrency(summary.secondaryShareIdr)}
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="sm" disabled={!can('training.manage')||!!raw.booking} onClick={() => openEdit(raw)} title="Ubah">
                        <Pencil className="w-3.5 h-3.5 text-forest" /> Edit
                      </Button>
                      <Button variant="ghost" size="sm" disabled={!can('training.manage')||!!raw.booking} onClick={() => handleDelete(raw.id)} title="Hapus">
                        <Trash2 className="w-3.5 h-3.5 text-status-danger" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Card className="space-y-3">
        <div><h2 className="font-semibold">Riwayat Pelatihan Terlaksana ({history.length})</h2><p className="text-xs text-ink-secondary">Catatan dokumentasi dari sumber yang disahkan, bukan transaksi pendapatan atau jadwal baru. Nama instansi tetap internal.</p></div>
        {!history.length?<p className="text-sm text-ink-muted">Belum ada riwayat.</p>:<div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-xs text-ink-secondary bg-canvas"><tr>{["Tanggal","Program","Instansi / klien","Peserta","Aksi"].map(h=><th key={h} className="text-left p-2">{h}</th>)}</tr></thead><tbody className="divide-y divide-line">{history.map(ev=><tr key={ev.id}><td className="p-2"><InlineEditableCell label={"Tanggal "+ev.title} value={ev.eventDate} kind="date" editable={can("training.manage")} onSave={v=>saveHistoryCell(ev,"eventDate",v)}>{formatDateShort(ev.eventDate)}</InlineEditableCell></td><td className="p-2"><InlineEditableCell label={"Program "+ev.id} value={ev.title} editable={can("training.manage")} onSave={v=>saveHistoryCell(ev,"title",v)}/></td><td className="p-2">{ev.historicalReference?.organization||"—"}</td><td className="p-2"><InlineEditableCell label={"Peserta "+ev.id} value={ev.participants} kind="number" min={0} max={100000} step={1} editable={can("training.manage")} onSave={v=>saveHistoryCell(ev,"participants",v)}/></td><td className="p-2">{can("training.manage")&&<Button size="sm" variant="outline" onClick={()=>openEdit(ev)}><Pencil className="w-4 h-4"/> Edit</Button>}{can("training.manage")&&<Button size="sm" variant="ghost" onClick={()=>handleDelete(ev.id)} aria-label={"Hapus "+ev.title}><Trash2 size={16}/> Hapus</Button>}</td></tr>)}</tbody></table></div>}
      </Card>
      </>}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editId ? 'Ubah Pelatihan' : 'Tambah Pelatihan'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {editingHistory?<p className="text-xs text-ink-secondary">Riwayat selesai; biaya dan pendapatan tidak dipulihkan.</p>:<Select
            label="Template Paket"
            value={form.packageName}
            onChange={(e) => applyTemplate(e.target.value)}
            options={PACKAGE_TEMPLATES.map((p) => ({ value: p.label, label: p.label }))}
          />}
          <Input label="Nama Program Pelatihan" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <Input label="Silabus / Rundown Singkat" value={form.syllabus} onChange={(e) => setForm({ ...form, syllabus: e.target.value })} placeholder="Materi utama, durasi, alat..." />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal Pelatihan" type="date" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} required />
            <Input label="Jumlah Peserta" type="number" min="0" value={form.participants} onChange={(e) => setForm({ ...form, participants: e.target.value })} />
          </div>
          {!editingHistory&&<>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Pendapatan (Rp)" type="number" min="0" value={form.revenueIdr} onChange={(e) => setForm({ ...form, revenueIdr: e.target.value })} />
            <Input label="Biaya Operasional (Rp)" type="number" min="0" value={form.expenseIdr} onChange={(e) => setForm({ ...form, expenseIdr: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Team Fee (Rp)" type="number" min="0" value={form.teamFeeIdr} onChange={(e) => setForm({ ...form, teamFeeIdr: e.target.value })} />
            <Input label="Marketing Budget (Rp)" type="number" min="0" value={form.marketingBudgetIdr} onChange={(e) => setForm({ ...form, marketingBudgetIdr: e.target.value })} />
          </div>
          <Input
            label="Persentase Bagi Hasil Utama (%)"
            type="number"
            min="0"
            max="100"
            value={form.primarySharePct}
            onChange={(e) => setForm({ ...form, primarySharePct: e.target.value })}
          />
          <p className="text-xs text-ink-secondary">
            Sisa persentase ({100 - Math.min(100, Math.max(0, Math.round(Number(form.primarySharePct) || 0)))}%) dialokasikan otomatis tanpa selisih pembulatan Rupiah.
          </p></>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Pelatihan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default TrainingPage;
