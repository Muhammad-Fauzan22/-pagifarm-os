import {askConfirm} from '@/components/ui/confirm';
import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { formatDateShort, getJakartaToday } from '@/utils/format';
import { Badge, Button,CancelButton, Card, Input, Modal, PageHeader, Select} from '@/components/ui';

type AgendaCategory = 'KEBUN' | 'PERSONAL' | 'PELATIHAN' | 'PANEN' | 'PENGIRIMAN';

interface CalendarAgendaItem {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string;
  title: string;
  category: AgendaCategory;
  notes?: string;
  isFromTraining?: boolean;
}

const STORAGE_KEY = 'pagifarm_calendar_events_v1';
const TRAINING_KEY = 'pagifarm_training_events_v1';

const CATEGORY_LABEL: Record<AgendaCategory, string> = {
  KEBUN: 'Kebun',
  PERSONAL: 'Personal',
  PELATIHAN: 'Pelatihan',
  PANEN: 'Panen',
  PENGIRIMAN: 'Pengiriman',
};

const CATEGORY_TONE: Record<AgendaCategory, 'success' | 'info' | 'purple' | 'warning' | 'neutral'> = {
  KEBUN: 'success',
  PERSONAL: 'info',
  PELATIHAN: 'purple',
  PANEN: 'warning',
  PENGIRIMAN: 'neutral',
};

function loadSavedAgenda(): CalendarAgendaItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CalendarAgendaItem[]) : [];
  } catch {
    return [];
  }
}

function loadTrainingAsAgenda(): CalendarAgendaItem[] {
  try {
    const raw = window.localStorage.getItem(TRAINING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{ id: string; title: string; eventDate: string }>;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((ev) => ({
      id: `trn-${ev.id}`,
      date: ev.eventDate,
      title: ev.title,
      category: 'PELATIHAN' as const,
      notes: 'Otomatis dari menu Pelatihan & Bisdev',
      isFromTraining: true,
    }));
  } catch {
    return [];
  }
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const DAY_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const CalendarPage: React.FC = () => {
  const { notify } = useApp();
  const today = getJakartaToday();
  const [cursor, setCursor] = useState(() => {
    const [y, m] = today.split('-').map(Number);
    return { year: y, month: m - 1 }; // 0-indexed month
  });
  const [items, setItems] = useState<CalendarAgendaItem[]>(() => loadSavedAgenda());
  const [filterCat, setFilterCat] = useState<'ALL' | AgendaCategory>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    date: today,
    time: '',
    title: '',
    category: 'KEBUN' as AgendaCategory,
    notes: '',
  });

  const persist = (next: CalendarAgendaItem[]) => {
    setItems(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan error penyimpanan lokal
    }
  };

  const allItems = useMemo(() => {
    const combined = [...items, ...loadTrainingAsAgenda()];
    return combined
      .filter((x) => filterCat === 'ALL' || x.category === filterCat)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [items, filterCat]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarAgendaItem[]>();
    for (const it of allItems) {
      const list = map.get(it.date) ?? [];
      list.push(it);
      map.set(it.date, list);
    }
    return map;
  }, [allItems]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(cursor.year, cursor.month, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < startWeekday; i += 1) cells.push({ day: null, dateStr: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mm = String(cursor.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateStr: `${cursor.year}-${mm}-${dd}` });
    }
    return cells;
  }, [cursor]);

  const shiftMonth = (delta: number) => {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const record: CalendarAgendaItem = {
      id: `AGD-${Date.now()}`,
      date: form.date,
      time: form.time.trim() || undefined,
      title: form.title.trim(),
      category: form.category,
      notes: form.notes.trim() || undefined,
    };
    persist([record, ...items]);
    notify('Agenda ditambahkan ke kalender.');
    setModalOpen(false);
    setForm({ date: form.date, time: '', title: '', category: form.category, notes: '' });
  };

  const handleDelete = async (id: string) => {
    if (!(await askConfirm('Hapus agenda ini dari kalender?', 'Hapus', true))) return;
    persist(items.filter((x) => x.id !== id));
    notify('Agenda dihapus.');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kalender Agenda"
        subtitle="Agenda kebun, jadwal pelatihan otomatis, panen, pengiriman, dan catatan personal dalam satu kalender."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Tambah Agenda
          </Button>
        }
      />

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => shiftMonth(-1)} aria-label="Bulan sebelumnya">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <h2 className="text-base font-semibold text-ink min-w-[160px] text-center">
              {MONTH_NAMES[cursor.month]} {cursor.year}
            </h2>
            <Button variant="outline" size="sm" onClick={() => shiftMonth(1)} aria-label="Bulan berikutnya">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'KEBUN', 'PERSONAL', 'PELATIHAN', 'PANEN', 'PENGIRIMAN'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`rounded-input px-2.5 py-1 text-xs font-medium border ${
                  filterCat === cat
                    ? 'bg-forest text-on-brand border-forest'
                    : 'bg-surface text-ink-secondary border-line hover:bg-canvas'
                }`}
              >
                {cat === 'ALL' ? 'Semua' : CATEGORY_LABEL[cat]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-ink-secondary">
          {DAY_NAMES.map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, idx) => {
            const list = cell.dateStr ? byDate.get(cell.dateStr) ?? [] : [];
            const isToday = cell.dateStr === today;
            return (
              <button
                key={idx}
                type="button"
                disabled={!cell.dateStr}
                onClick={() => {
                  if (!cell.dateStr) return;
                  setForm((prev) => ({ ...prev, date: cell.dateStr! }));
                  setModalOpen(true);
                }}
                className={`min-h-[72px] sm:min-h-[88px] rounded-lg border p-1.5 text-left align-top transition-colors ${
                  cell.dateStr
                    ? isToday
                      ? 'border-forest bg-forest/5 hover:bg-forest/10'
                      : 'border-line bg-surface hover:bg-canvas'
                    : 'border-transparent bg-transparent cursor-default'
                }`}
              >
                {cell.day && (
                  <>
                    <div className={`text-xs font-semibold ${isToday ? 'text-forest' : 'text-ink'}`}>
                      {cell.day}
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {list.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="truncate rounded bg-canvas px-1 py-0.5 text-xs font-medium text-ink"
                          title={ev.title}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {list.length > 2 && (
                        <div className="text-xs text-ink-secondary">+{list.length - 2} lagi</div>
                      )}
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="space-y-2">
        <h3 className="text-sm font-semibold text-ink">Daftar Agenda ({allItems.length})</h3>
        {allItems.length === 0 ? (
          <p className="text-sm text-ink-secondary py-4">
            Belum ada agenda. Klik tanggal di kalender atau tekan <strong>Tambah Agenda</strong>.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {allItems.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{ev.title}</span>
                    <Badge tone={CATEGORY_TONE[ev.category]}>{CATEGORY_LABEL[ev.category]}</Badge>
                  </div>
                  <div className="text-xs text-ink-secondary mt-0.5">
                    {formatDateShort(ev.date)}{ev.time ? ` · ${ev.time}` : ''}{ev.notes ? ` — ${ev.notes}` : ''}
                  </div>
                </div>
                {!ev.isFromTraining && (
                  <Button variant="ghost" size="sm" onClick={() => handleDelete(ev.id)} title="Hapus agenda">
                    <Trash2 className="w-3.5 h-3.5 text-status-danger" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Agenda Kalender">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Judul Agenda" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required placeholder="Contoh: Rapat tim / Cek pompa / Agenda pribadi" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            <Input label="Jam (opsional)" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          </div>
          <Select
            label="Kategori Agenda"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as AgendaCategory })}
            options={(Object.keys(CATEGORY_LABEL) as AgendaCategory[]).map((k) => ({
              value: k,
              label: CATEGORY_LABEL[k],
            }))}
          />
          <Input label="Catatan (opsional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <CancelButton onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit">Simpan Agenda</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CalendarPage;
