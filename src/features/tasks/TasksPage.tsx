import { serverReady } from '@/app/serverReady';
import { REPEAT_LABELS, stepsFromText, type RepeatEvery } from '@/domain/taskRepeat';
import {MoreFields} from '@/components/ui/MoreFields';
import {RowMenu} from '@/components/ui/RowMenu';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, CheckCircle2, Pencil } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createTaskTx, editTaskRowTx, setTaskStatusTx, setTaskStepTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/domain/constants';
import { isTaskOverdue, jakartaDateTime, reminderTime } from '@/domain/coordination';
import { hasPermission } from '@/domain/policies';
import { formatDateShort, getJakartaToday } from '@/utils/format';
import type { FarmTask, TaskPriority, TaskStatus } from '@/types/entities';
import { selectableRow } from '@/components/ui/selectableRow';
import { Badge, Button, Card, ErrorBanner, Textarea, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

import { ALL_DATES, inDateRange, rangeFromUrl, type DateRange } from '@/domain/dateRange';
import { DateMenu } from '@/components/ui/DateMenu';

export const TasksPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const today = getJakartaToday();
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const [view, setView] = useState<'OPEN' | 'ALL' | 'MINE' | 'TODAY' | 'OVERDUE'>('OPEN');
  const [period, setPeriod] = useState<DateRange>(() => rangeFromUrl() ?? ALL_DATES);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing,setEditing]=useState<FarmTask|null>(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [form, setForm] = useState({
    title: '',
    description: '',
    assignedToId: '',
    dueDate: today,
    dueTime: '17:00',
    reminder: '',
    priority: 'SEDANG' as TaskPriority,
    repeat: '' as RepeatEvery | '',
    steps: '',
  });

  const openTask=(t:FarmTask)=>{setEditing(t);setReason('');setError('');setForm({title:t.title,description:t.description??'',assignedToId:t.assignedToId,dueDate:t.dueDate,dueTime:t.dueTime??'',reminder:t.reminderAt?new Date(Date.parse(t.reminderAt)+7*3600000).toISOString().slice(0,16):'',priority:t.priority,repeat:t.repeat?.every??'',steps:(t.steps??[]).map(s=>s.text).join('\n')});setModalOpen(true);};
  // Dibuka langsung dari pencarian.
  const [params,setParams]=useSearchParams(),wanted=params.get('buka');
  useEffect(()=>{
    if(!wanted||!tasks)return;
    const t=tasks.find(x=>x.id===wanted&&x.status!=='DIBATALKAN'&&(can('tasks.manage')||x.assignedToId===currentUser.id));if(t)openTask(t);
    const next=new URLSearchParams(params);next.delete('buka');setParams(next,{replace:true});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[wanted,tasks]);
  const editable=!editing||(can('tasks.manage')&&!['SELESAI','DIBATALKAN'].includes(editing.status));
  if (!tasks || !staff) return <LoadingState />;

  const staffById = new Map(staff.map((s) => [s.id, s]));
  const filtered = tasks
    .filter(t=>t.status!=="DIBATALKAN").filter(t=>can('tasks.manage')||t.assignedToId===currentUser.id)
    .filter((t) => {
      if (!inDateRange(t.startDate, period)) return false;
      if (view === 'OPEN') return t.status !== 'SELESAI';
      if (view === 'MINE') return t.assignedToId === currentUser.id;
      if (view === 'TODAY') return t.dueDate === today;
      if (view === 'OVERDUE') return isTaskOverdue(t);
      return true;
    })
    .sort((a, b) => (a.dueDate+(a.dueTime||'23:59')).localeCompare(b.dueDate+(b.dueTime||'23:59')));

  const toggleDone = async (id: string, cur: TaskStatus) => {
    const existing=tasks.find(t=>t.id===id);if(!existing||existing.status==='DIBATALKAN'||(!can('tasks.manage')&&existing.assignedToId!==currentUser.id))return;
    const next: TaskStatus = cur === 'SELESAI' ? 'BELUM_DIKERJAKAN' : 'SELESAI';
    try { const upcoming = await setTaskStatusTx(id, next, currentUser); notify(next === 'SELESAI' ? upcoming?.dueDate ? `Selesai. Jadwal berikutnya ${formatDateShort(upcoming.dueDate)}.` : 'Tugas selesai.' : 'Tugas dibuka kembali.'); }
    catch (e) { notify((e as Error).message, 'error'); }
  };

  const current=editing&&tasks.find(t=>t.id===editing.id);
  const tick=async(i:number,done:boolean)=>{if(!editing)return;try{await setTaskStepTx(editing.id,i,done,currentUser);const fresh=await db.tasks.get(editing.id);if(fresh)setEditing(fresh);}catch(e){setError((e as Error).message);}};

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if(busy||!editable)return;setBusy(true);setError('');
    try {
    const repeat=form.repeat?{every:form.repeat,day:editing?.repeat?.every===form.repeat&&editing.dueDate===form.dueDate?editing.repeat.day:Number(form.dueDate.slice(8))}:null;
    if(editing){const reminderAt=form.reminder?jakartaDateTime(...form.reminder.split('T') as [string,string]):null;await editTaskRowTx({id:editing.id,expectedUpdatedAt:editing.updatedAt,reason,fields:{title:form.title,description:form.description,assignedToId:form.assignedToId,dueDate:form.dueDate,dueTime:form.dueTime,reminderAt,priority:form.priority,...(serverReady?{repeat,steps:stepsFromText(form.steps,editing.steps)}:{})}},currentUser);notify('Tugas diperbarui.');setModalOpen(false);return;}
    const configured=settings?.reminderLeadMinutes;
    const candidate=form.reminder?jakartaDateTime(...form.reminder.split('T') as [string,string]):configured!=null?reminderTime(form.dueDate,form.dueTime,configured):undefined;
    const reminderAt=candidate&&Date.parse(candidate)>Date.now()?candidate:undefined;
    if(form.reminder&&!reminderAt)throw new Error('Pengingat khusus harus di masa depan.');
    if(reminderAt&&Date.parse(reminderAt)>Date.parse(jakartaDateTime(form.dueDate,form.dueTime)))throw new Error('Pengingat tidak boleh setelah tenggat.');
    await createTaskTx(
      {
        title: form.title,
        description: form.description || undefined,
        assignedToId: form.assignedToId || currentUser.id,
        startDate: today,
        dueDate: form.dueDate,
        dueTime: form.dueTime,
        reminderAt,
        priority: form.priority,
        status: 'BELUM_DIKERJAKAN',
        isRecurring: !!repeat,
        ...(repeat ? { repeat } : {}),
        ...(form.steps.trim() ? { steps: stepsFromText(form.steps) } : {}),
      },
      currentUser
    );
    notify('Tugas tim baru berhasil ditambahkan.');
    setModalOpen(false);
    } catch(e) { setError((e as Error).message); }finally{setBusy(false);}
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tugas Tim"
        subtitle="Daftar pekerjaan harian, pengecekan rutin, dan tindak lanjut lapangan."
        actions={
          can('tasks.manage') && (
            <Button onClick={() => { setEditing(null);setError('');setForm({ title: '', description: '', assignedToId: staff.find(s=>s.isActive&&hasPermission(s.role,'tasks.view',!!s.financeDelegated,s.permissionOverrides))?.id ?? '', dueDate: today, dueTime:'17:00', reminder:'', priority: 'SEDANG', repeat: '', steps: '' }); setModalOpen(true); }}>
              <Plus className="w-4 h-4" /> Tambah Tugas
            </Button>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        {([
          ['OPEN', 'Belum Selesai'],
          ['TODAY', 'Hari Ini'],
          ['OVERDUE', 'Terlambat'],
          ['MINE', 'Tugas Saya'],
          ['ALL', 'Semua Tugas'],
        ] as const).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={view === key ? 'primary' : 'outline'}
            onClick={() => setView(key)}
          >
            {label}
          </Button>
        ))}
        <span className="sm:ml-auto"><DateMenu name="mulai tugas" value={period} onChange={setPeriod} future /></span>
      </div>

      <Card padding="none" className="divide-y divide-line">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-ink-muted">Tidak ada tugas pada tampilan ini.</p>
        ) : (
          filtered.map((t) => (
            <div key={t.id} {...selectableRow('Buka tugas '+t.taskCode,()=>openTask(t),true)} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-canvas/60 focus-visible:outline focus-visible:outline-2">
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleDone(t.id, t.status)}
                  className={`mt-0.5 inline-flex shrink-0 items-center justify-center p-1 rounded-full border ${
                    t.status === 'SELESAI'
                      ? 'bg-forest border-forest text-white'
                      : 'border-line text-ink-muted hover:border-forest'
                  }`}
                  aria-label="Tandai selesai"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className={`text-sm font-medium ${t.status === 'SELESAI' ? 'line-through text-ink-muted' : 'text-ink'}`}>
                    {t.title}
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5">
                    {t.taskCode} · Tenggat {formatDateShort(t.dueDate)}{t.dueTime?' · '+t.dueTime+' WIB':''} · {staffById.get(t.assignedToId)?.fullName ?? '—'}{t.repeat?' · '+REPEAT_LABELS[t.repeat.every]:''}{t.steps?.length?` · ${t.steps.filter(s=>s.done).length} dari ${t.steps.length} langkah`:''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge tone={t.priority === 'TINGGI' ? 'danger' : t.priority === 'SEDANG' ? 'warning' : 'neutral'}>
                  {TASK_PRIORITY_LABELS[t.priority]}
                </Badge>
                <Badge tone={t.status === 'SELESAI' ? 'success' : isTaskOverdue(t) ? 'danger' : 'info'}>
                  {t.status !== 'SELESAI' && isTaskOverdue(t) ? 'Terlambat' : TASK_STATUS_LABELS[t.status]}
                </Badge>
                <span className="ml-auto"><RowMenu label={t.taskCode} items={[{text:'Buka dan ubah',icon:<Pencil size={16}/>,run:()=>openTask(t)},{text:t.status==='SELESAI'?'Buka kembali':'Tandai selesai',icon:<CheckCircle2 size={16}/>,run:()=>void toggleDone(t.id,t.status)}]} remove={can('tasks.manage')?{kind:'task',id:t.id,expectedUpdatedAt:t.updatedAt??t.createdAt,blocked:t.status==='SELESAI'?'Tugas selesai merupakan riwayat.':undefined}:undefined}/></span>
              </div>
            </div>
          ))
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => {if(!busy)setModalOpen(false);}} title={editing?'Detail Tugas '+editing.taskCode:'Tambah Tugas Baru'}>
        <form onSubmit={handleSave} className="space-y-4">
          {error&&<ErrorBanner message={error}/>}
          {current?.steps?.length?<fieldset className="space-y-1 rounded-input border border-line p-3"><legend className="px-1 text-sm font-medium text-ink">Langkah kerja</legend>{current.steps.map((s,i)=><label key={i} className="flex min-h-[44px] items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={s.done} disabled={['SELESAI','DIBATALKAN'].includes(current.status)} onChange={e=>void tick(i,e.target.checked)}/><span className={s.done?'text-ink-muted line-through':'text-ink'}>{s.text}</span></label>)}</fieldset>:null}
          <fieldset disabled={busy||!editable} className="space-y-4">
          <Input label="Judul Tugas" placeholder="Contoh: Cek pompa tandon A1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <Input label="Deskripsi" placeholder="Hasil yang diharapkan dan langkah kerja" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Tanggal tenggat" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} required />
            <Input label="Jam tenggat (WIB)" type="time" value={form.dueTime} onChange={e=>setForm({...form,dueTime:e.target.value})} required={!editing}/>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Prioritas"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
              options={[
                { value: 'RENDAH', label: 'Rendah' },
                { value: 'SEDANG', label: 'Sedang' },
                { value: 'TINGGI', label: 'Tinggi' },
              ]}
            />
          </div>
          <Select
            label="Ditugaskan Kepada"
            value={form.assignedToId}
            onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
            options={staff.filter(s=>s.isActive&&hasPermission(s.role,'tasks.view',!!s.financeDelegated,s.permissionOverrides)).map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <MoreFields key={editing?.id??String(modalOpen)} summary={[form.repeat?REPEAT_LABELS[form.repeat]:'Tidak diulang',form.steps.trim()?form.steps.trim().split('\n').length+' langkah kerja':'pengingat dan langkah kerja'].join(', ')}>
            <Input label="Pengingat khusus (WIB, opsional)" type="datetime-local" value={form.reminder} onChange={e=>setForm({...form,reminder:e.target.value})}/>
          {serverReady&&<><Select label="Ulangi" value={form.repeat} onChange={e=>setForm({...form,repeat:e.target.value as RepeatEvery|''})} options={[{value:'',label:'Tidak diulang'},...Object.entries(REPEAT_LABELS).map(([value,label])=>({value,label}))]} hint={form.repeat?'Jadwal berikutnya dibuat otomatis setelah tugas ini ditandai selesai.':undefined}/>
          <Textarea label="Langkah kerja (satu baris satu langkah)" rows={3} placeholder={'Matikan pompa\nBersihkan saringan\nNyalakan lagi pompa'} value={form.steps} onChange={e=>setForm({...form,steps:e.target.value})}/></>}
          </MoreFields>
          <p className="text-xs text-ink-muted">Pegawai menerima pemberitahuan penugasan setelah sinkronisasi. Pengingat khusus mengganti pengingat default Owner.</p>
          </fieldset>
          {editing&&editable&&<Textarea label="Alasan koreksi" value={reason} onChange={e=>setReason(e.target.value)} minLength={5} maxLength={500} disabled={busy} required/>}
          <div className="flex justify-end gap-2">
            <Button type="button" disabled={busy} variant="outline" onClick={() => setModalOpen(false)}>Tutup</Button>
            {editable&&<Button type="submit" disabled={busy}>{busy?'Menyimpan…':editing?'Simpan Koreksi Tugas':'Simpan Tugas'}</Button>}
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default TasksPage;
