import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, CheckCircle2 } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { createTaskTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/domain/constants';
import { formatDateShort, getJakartaToday } from '@/utils/format';
import type { TaskPriority, TaskStatus } from '@/types/entities';
import { Badge, Button, Card, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const TasksPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const today = getJakartaToday();
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const [view, setView] = useState<'ALL' | 'MINE' | 'TODAY' | 'OVERDUE'>('TODAY');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    assignedToId: '',
    dueDate: today,
    priority: 'SEDANG' as TaskPriority,
  });

  if (!tasks || !staff) return <LoadingState />;

  const staffById = new Map(staff.map((s) => [s.id, s]));
  const filtered = tasks
    .filter((t) => {
      if (view === 'MINE') return t.assignedToId === currentUser.id;
      if (view === 'TODAY') return t.dueDate === today;
      if (view === 'OVERDUE') return t.status !== 'SELESAI' && t.status !== 'DIBATALKAN' && t.dueDate < today;
      return true;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const toggleDone = async (id: string, cur: TaskStatus) => {
    const next: TaskStatus = cur === 'SELESAI' ? 'BELUM_DIKERJAKAN' : 'SELESAI';
    if (isCloud) { try { await cloudCommand('taskStatus', [id, next]); notify('Status tugas diperbarui.'); } catch (e) { notify((e as Error).message, 'error'); } return; }
    await db.tasks.update(id, {
      status: next,
      completedAt: next === 'SELESAI' ? new Date().toISOString() : undefined,
      updatedAt: new Date().toISOString(),
    });
    notify(`Status tugas diubah menjadi ${TASK_STATUS_LABELS[next]}.`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await createTaskTx(
      {
        title: form.title,
        description: form.description || undefined,
        assignedToId: form.assignedToId || currentUser.id,
        startDate: today,
        dueDate: form.dueDate,
        priority: form.priority,
        status: 'BELUM_DIKERJAKAN',
        isRecurring: false,
      },
      currentUser
    );
    notify('Tugas tim baru berhasil ditambahkan.');
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tugas Tim"
        subtitle="Daftar pekerjaan harian, pengecekan rutin, dan tindak lanjut lapangan."
        actions={
          can('tasks.manage') && (
            <Button onClick={() => { setForm({ title: '', description: '', assignedToId: staff[0]?.id ?? '', dueDate: today, priority: 'SEDANG' }); setModalOpen(true); }}>
              <Plus className="w-4 h-4" /> Tambah Tugas
            </Button>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        {([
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
      </div>

      <Card padding="none" className="divide-y divide-line">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-ink-muted">Tidak ada tugas pada tampilan ini.</p>
        ) : (
          filtered.map((t) => (
            <div key={t.id} className="p-4 flex items-center justify-between gap-3 hover:bg-canvas/60">
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleDone(t.id, t.status)}
                  className={`mt-0.5 p-1 rounded-full border ${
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
                    {t.taskCode} · Tenggat {formatDateShort(t.dueDate)} · PIC: {staffById.get(t.assignedToId)?.fullName ?? '—'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge tone={t.priority === 'TINGGI' ? 'danger' : t.priority === 'SEDANG' ? 'warning' : 'neutral'}>
                  {TASK_PRIORITY_LABELS[t.priority]}
                </Badge>
                <Badge tone={t.status === 'SELESAI' ? 'success' : 'info'}>
                  {TASK_STATUS_LABELS[t.status]}
                </Badge>
              </div>
            </div>
          ))
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Tugas Baru">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Judul Tugas" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <Input label="Deskripsi" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tenggat" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} required />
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
            options={staff.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Tugas</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default TasksPage;
