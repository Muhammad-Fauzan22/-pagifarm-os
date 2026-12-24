import {TrainingProducePanel} from './TrainingProducePanel';
import {trainingProduceRevenue} from '@/domain/trainingProduce';
import {BookingPanel,TrainingMaster} from './BookingPanel';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { useRowTools } from '@/components/ui/useRowTools';
import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import type { TrainingEvent } from '@/types/entities';
import { Plus } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { summarizeTrainingEvent } from '@/domain/batch4Management';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, Input, KpiCard, Modal, PageHeader, Select } from '@/components/ui';

type StoredTrainingEvent = TrainingEvent;

const CUSTOM_PACKAGE = 'Kustom (isi manual)';

export const TrainingPage: React.FC = () => {
  const { notify, can, currentUser } = useApp();
  const stored = useLiveQuery(()=>db.trainingEvents.toArray(),[]);
  const events = useMemo(()=>(stored||[]).filter(e=>!e.archivedAt),[stored]);
  const [section,setSection]=useState<'booking'|'history'>('booking');
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    packageName: CUSTOM_PACKAGE,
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
  const canEdit=(ev:StoredTrainingEvent)=>can('training.manage')&&!ev.booking;
  const saveCell=async(ev:StoredTrainingEvent,patch:Partial<Pick<StoredTrainingEvent,'title'|'syllabus'|'eventDate'|'participants'|'revenueIdr'|'expenseIdr'|'teamFeeIdr'|'marketingBudgetIdr'|'primarySharePct'>>)=>{
    const next={...ev,...patch};
    if(isCloud)await cloudCommand('saveTraining',[{...next,expectedUpdatedAt:ev.updatedAt}]);
    else{if(ev.produceSales?.length&&next.eventDate!==ev.eventDate)throw Error('Tanggal terkait penjualan tidak dapat diubah.');await db.trainingEvents.put({...next,updatedAt:new Date().toISOString()});await db.agendaEvents.put({id:'training-'+next.id,title:next.title,date:next.eventDate,category:'PELATIHAN',source:'training',creatorId:currentUser.id,linkPath:'/pelatihan'});}
    notify('Sel pelatihan disimpan.');
  };
  const saveHistoryCell=async(ev:StoredTrainingEvent,key:"title"|"eventDate"|"participants",value:string)=>{
    const next={...ev,[key]:key==="participants"?Number(value):value};
    if(!next.title.trim()||next.title.length>120||!Number.isInteger(next.participants)||next.participants<0||!/^\d{4}-\d{2}-\d{2}$/.test(next.eventDate))throw new Error("Isi program, tanggal dan jumlah yang valid.");
    if(isCloud)await cloudCommand("saveTraining",[{...next,expectedUpdatedAt:ev.updatedAt}]);else await db.trainingEvents.put({...next,updatedAt:new Date().toISOString()});
    notify("Riwayat pelatihan disimpan.");
  };

  const openNew = () => {
    setEditId(null);
    setForm({
      packageName: CUSTOM_PACKAGE,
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
      packageName: ev.packageName ?? CUSTOM_PACKAGE,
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

  const packages = useLiveQuery(() => db.settings.toCollection().first(), [])?.trainingPackages?.filter((p) => p.active) ?? [];
  const packageOptions = [...new Set([CUSTOM_PACKAGE, ...packages.map((p) => p.name), form.packageName])];
  const applyTemplate = (name: string) => {
    const p = packages.find((x) => x.name === name);
    setForm((prev) => ({
      ...prev, packageName: name,
      ...(p ? { title: p.name, syllabus: p.syllabus, revenueIdr: String(p.basis === 'paket' ? p.priceIdr : p.priceIdr * (Number(prev.participants) || 0)) } : {}),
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
    if (!can('training.manage')) throw Error('Tidak memiliki izin mengelola pelatihan.');
    if(isCloud)await cloudCommand('archiveTraining',[id]);else {if(events.find(e=>e.id===id)?.produceSales?.some(s=>!s.reversedAt))throw Error('Balikkan penjualan sayur terlebih dahulu.');await db.trainingEvents.update(id,{archivedAt:new Date().toISOString()});await db.agendaEvents.update('training-'+id,{cancelledAt:new Date().toISOString()});}
  };

  const manage = can('training.manage');
  const removal = manage ? {
    askReason: false, note: 'Program hilang dari daftar dan agenda. Datanya tetap tersimpan sebagai arsip.',
    blocked: (ev: StoredTrainingEvent) => ev.booking ? 'Berasal dari booking yang sudah dikonfirmasi. Koreksi lewat bagian Booking.' : undefined,
    run: (ev: StoredTrainingEvent) => handleDelete(ev.id),
  } : undefined;
  const doneTools = useRowTools<StoredTrainingEvent>({name:'Pelatihan terlaksana', date:e=>e.eventDate,create:manage?openNew:undefined, rows: summaries.map((s) => s.raw), id: (e) => e.id, label: (e) => e.title, locked: (e, c) => e.booking ? 'Program ini berasal dari booking. Ubah lewat tabel Booking di halaman ini.' : c === 'Profit Bersih' ? 'Profit dihitung otomatis dari pendapatan dan biaya.' : undefined, open: manage ? (e) => { if (e.booking) notify('Program dari booking dikoreksi lewat bagian Booking.', 'info'); else openEdit(e); } : undefined, remove: removal });
  const historyTools = useRowTools<StoredTrainingEvent>({name:'Riwayat pelatihan', date:e=>e.eventDate, rows: history, id: (e) => e.id, label: (e) => e.title, open: manage ? openEdit : undefined, remove: removal });
  const inPeriod = new Set(doneTools.dated.map((e) => e.id)), counted = summaries.filter((x) => inPeriod.has(x.raw.id));
  const totalRevenue = counted.reduce((s, x) => s + x.summary.revenueIdr, 0);
  const totalExpense = counted.reduce((s, x) => s + x.totalCost, 0);
  const totalProfit = totalRevenue - totalExpense;
  const totalPrimary = counted.reduce((s, x) => s + x.summary.primaryShareIdr, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pelatihan"
        subtitle="Booking yang akan datang, invoice-nya, dan pelatihan yang sudah terlaksana."
        actions={section==="history"&&
          <Button disabled={!can('training.manage')} onClick={openNew}>
            <Plus className="w-4 h-4" /> Tambah Pelatihan
          </Button>
        }
      />

      <div className="flex gap-2"><Button variant={section==='booking'?'primary':'outline'} onClick={()=>setSection('booking')}>Mendatang / Booking</Button><Button variant={section==='history'?'primary':'outline'} onClick={()=>setSection('history')}>Terlaksana & Bisdev</Button></div>
      {doneTools.overlay}{historyTools.overlay}
      {section==='booking'?<><BookingPanel/><TrainingMaster/></>:<>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total Pendapatan" value={formatCurrency(totalRevenue)} tone="success" />
        <KpiCard label="Total Biaya + Fee + Mkt" value={formatCurrency(totalExpense)} />
        <KpiCard label="Profit Bersih" value={formatCurrency(totalProfit)} tone={totalProfit >= 0 ? 'success' : 'danger'} />
        <KpiCard label="Alokasi Utama" value={formatCurrency(totalPrimary)} />
      </div>

      <Card className="p-0 overflow-x-auto">
        {doneTools.bar}{doneTools.cards(raw=>{const {totalCost,summary}=summaries.find(s=>s.raw.id===raw.id)!;return {title:raw.title,amount:formatCurrency(summary.revenueIdr),detail:<>{formatDateShort(raw.eventDate)} · {summary.participants} peserta<br/>Biaya {formatCurrency(totalCost)}</>};})}<table className="w-full text-sm">
          <thead className="bg-canvas text-ink-secondary text-xs">
            <tr>{doneTools.head}
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Program & Silabus</th>
              <th className="text-right px-4 py-3 font-medium">Peserta</th>
              <th className="text-right px-4 py-3 font-medium">Pendapatan</th>
              <th className="text-right px-4 py-3 font-medium">Total Biaya</th>
              <th className="text-right px-4 py-3 font-medium">Profit Bersih</th>
              <th className="text-right px-4 py-3 font-medium">Bagi Hasil</th>
              {doneTools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {summaries.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-sm text-ink-secondary">
                  Belum ada jadwal pelatihan. Klik <strong>Tambah Pelatihan</strong> untuk mulai mencatat.
                </td>
              </tr>
            ) : (
              doneTools.view.map((raw) => { const { totalCost, summary } = summaries.find((s) => s.raw.id === raw.id)!; return (
                <tr key={raw.id} {...doneTools.rowProps(raw)}>{doneTools.cell(raw)}
                  <td className="px-4 py-2.5 whitespace-nowrap"><InlineEditableCell label={'Tanggal '+raw.title} kind="date" value={raw.eventDate} editable={canEdit(raw)} onSave={v=>saveCell(raw,{eventDate:v})}>{formatDateShort(raw.eventDate)}</InlineEditableCell></td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium"><InlineEditableCell label={'Program '+raw.title}  value={raw.title} editable={canEdit(raw)} onSave={v=>saveCell(raw,{title:v})}>{raw.title}</InlineEditableCell></div>
                    <div className="text-xs text-ink-secondary"><InlineEditableCell label={'Silabus '+raw.title} required={false} value={raw.syllabus??''} editable={canEdit(raw)} onSave={v=>saveCell(raw,{syllabus:v})}>{raw.syllabus||'—'}</InlineEditableCell></div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={'Peserta '+raw.title} kind="number" min={0} step={1} value={raw.participants} editable={canEdit(raw)} onSave={v=>saveCell(raw,{participants:Number(v)})}>{summary.participants}</InlineEditableCell></td>
                  <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={'Pendapatan '+raw.title} kind="number" min={0} step={1} value={raw.revenueIdr} editable={canEdit(raw)} onSave={v=>saveCell(raw,{revenueIdr:Number(v)})}>{formatCurrency(summary.revenueIdr)}</InlineEditableCell></td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <div>{formatCurrency(totalCost)}</div>
                    <div className="text-xs text-ink-secondary">
                      <InlineEditableCell label={'Biaya operasional '+raw.title} kind="number" min={0} step={1} value={raw.expenseIdr} editable={canEdit(raw)} onSave={v=>saveCell(raw,{expenseIdr:Number(v)})}>Operasional {formatCurrency(raw.expenseIdr)}</InlineEditableCell>
                      <InlineEditableCell label={'Fee tim '+raw.title} kind="number" min={0} step={1} value={raw.teamFeeIdr??0} editable={canEdit(raw)} onSave={v=>saveCell(raw,{teamFeeIdr:Number(v)})}>Fee {formatCurrency(raw.teamFeeIdr ?? 0)}</InlineEditableCell>
                      <InlineEditableCell label={'Marketing '+raw.title} kind="number" min={0} step={1} value={raw.marketingBudgetIdr??0} editable={canEdit(raw)} onSave={v=>saveCell(raw,{marketingBudgetIdr:Number(v)})}>Mkt {formatCurrency(raw.marketingBudgetIdr ?? 0)}</InlineEditableCell>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                    <Badge tone={summary.isBreakEvenOrProfit ? 'success' : 'danger'}>
                      {formatCurrency(summary.netProfitIdr)}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs whitespace-nowrap">
                    <InlineEditableCell label={'Bagi hasil (%) '+raw.title} kind="number" min={0} max={100} step={1} value={raw.primarySharePct} editable={canEdit(raw)} onSave={v=>saveCell(raw,{primarySharePct:Number(v)})}>{raw.primarySharePct}%: {formatCurrency(summary.primaryShareIdr)}</InlineEditableCell>
                    {100 - raw.primarySharePct}%: {formatCurrency(summary.secondaryShareIdr)}
                  </td>
                  {doneTools.menuCell(raw)}
                </tr>
              ); })
            )}
          </tbody>
        </table>
      </Card>

      <Card className="space-y-3">
        <div><h2 className="font-semibold">Riwayat Pelatihan Terlaksana ({history.length})</h2><p className="text-xs text-ink-secondary">Catatan dokumentasi dari sumber yang disahkan, bukan transaksi pendapatan atau jadwal baru. Nama instansi tetap internal.</p></div>
        {!history.length?<p className="text-sm text-ink-muted">Belum ada riwayat.</p>:<div className="overflow-x-auto">{historyTools.bar}{historyTools.cards(ev=>({title:ev.title,amount:ev.participants+' peserta',detail:formatDateShort(ev.eventDate)+' · '+(ev.historicalReference?.organization||'—')}))}<table className="w-full text-sm"><thead className="text-xs text-ink-secondary bg-canvas"><tr>{historyTools.head}{["Tanggal","Program","Instansi / klien","Peserta"].map(h=><th key={h} className="text-left p-2">{h}</th>)}{historyTools.menuHead}</tr></thead><tbody className="divide-y divide-line">{historyTools.view.map(ev=><tr key={ev.id} {...historyTools.rowProps(ev)}>{historyTools.cell(ev)}<td className="p-2"><InlineEditableCell label={"Tanggal "+ev.title} value={ev.eventDate} kind="date" editable={can("training.manage")} onSave={v=>saveHistoryCell(ev,"eventDate",v)}>{formatDateShort(ev.eventDate)}</InlineEditableCell></td><td className="p-2"><InlineEditableCell label={"Program "+ev.id} value={ev.title} editable={can("training.manage")} onSave={v=>saveHistoryCell(ev,"title",v)}/></td><td className="p-2">{ev.historicalReference?.organization||"—"}</td><td className="p-2"><InlineEditableCell label={"Peserta "+ev.id} value={ev.participants} kind="number" min={0} max={100000} step={1} editable={can("training.manage")} onSave={v=>saveHistoryCell(ev,"participants",v)}/></td>{historyTools.menuCell(ev)}</tr>)}</tbody></table></div>}
      </Card>
      </>}
      <TrainingProducePanel/>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editId ? 'Ubah Pelatihan' : 'Tambah Pelatihan'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          {editingHistory?<p className="text-xs text-ink-secondary">Riwayat selesai; biaya dan pendapatan tidak dipulihkan.</p>:<Select
            label="Paket (diatur di Paket pelatihan)"
            value={form.packageName}
            onChange={(e) => applyTemplate(e.target.value)}
            options={packageOptions.map((v) => ({ value: v, label: v }))}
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
