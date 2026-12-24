import {askConfirm} from '@/components/ui/confirm';
import React, { useState } from 'react';
import { Plus, SlidersHorizontal, RotateCcw } from 'lucide-react';
import {
  DEFAULT_DYNAMIC_OPTIONS,
  addDynamicOption,
  toggleDynamicOption,
  type DynamicMasterOptions,
} from '@/domain/dynamicOptions';
import { Badge, Button, Card } from '@/components/ui';

const STORAGE_KEY = 'pagifarm_dynamic_options_v1';

const GROUP_LABELS: { key: keyof DynamicMasterOptions; title: string }[] = [
  { key: 'customRoles', title: 'Peran Dasar Kustom' },
  { key: 'installationTypes', title: 'Tipe Instalasi Meja' },
  { key: 'inventoryCategories', title: 'Kategori Persediaan' },
  { key: 'incomeCategories', title: 'Kategori Pemasukan' },
  { key: 'expenseCategories', title: 'Kategori Pengeluaran' },
  { key: 'units', title: 'Satuan' },
  { key: 'harvestGrades', title: 'Grade Panen' },
];

function loadSavedOptions(): DynamicMasterOptions {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DYNAMIC_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<DynamicMasterOptions>;
    return { ...DEFAULT_DYNAMIC_OPTIONS, ...parsed };
  } catch {
    return DEFAULT_DYNAMIC_OPTIONS;
  }
}

export const DynamicOptionsEditor: React.FC = () => {
  const [options, setOptions] = useState<DynamicMasterOptions>(() => loadSavedOptions());
  const [activeGroup, setActiveGroup] = useState<keyof DynamicMasterOptions>('installationTypes');
  const [newLabel, setNewLabel] = useState('');

  const persist = (next: DynamicMasterOptions) => {
    setOptions(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan jika penyimpanan lokal penuh/diblokir
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    persist(addDynamicOption(options, activeGroup, newLabel));
    setNewLabel('');
  };

  const handleToggle = (id: string) => {
    persist(toggleDynamicOption(options, activeGroup, id));
  };

  const handleReset = async () => {
    if (!(await askConfirm('Kembalikan seluruh pilihan dropdown ke bawaan awal?', 'Kembalikan', true))) return;
    persist(DEFAULT_DYNAMIC_OPTIONS);
  };

  const items = options[activeGroup];

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-forest" />
          <h2 className="text-base font-semibold text-ink">Opsi Dinamis Owner</h2>
        </div>
        <Button variant="outline" onClick={handleReset}>
          <RotateCcw className="w-4 h-4" /> Bawaan
        </Button>
      </div>

      <p className="text-sm text-ink-secondary">
        Tambah atau aktifkan/nonaktifkan pilihan dropdown langsung dari aplikasi. Perubahan tersimpan lokal di browser ini dan siap disinkronkan ke backend saat integrasi penuh.
      </p>

      <div className="flex flex-wrap gap-1.5">
        {GROUP_LABELS.map((grp) => (
          <button
            key={grp.key}
            type="button"
            onClick={() => setActiveGroup(grp.key)}
            className={`rounded-input px-3 py-1.5 text-xs font-medium border transition-colors ${
              activeGroup === grp.key
                ? 'bg-forest text-on-brand border-forest'
                : 'bg-surface text-ink-secondary border-border hover:bg-canvas'
            }`}
          >
            {grp.title}
          </button>
        ))}
      </div>

      <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Tambah pilihan baru..."
          className="flex-1 min-w-[180px] rounded-input border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-forest/30"
        />
        <Button type="submit" variant="primary">
          <Plus className="w-4 h-4" /> Tambah
        </Button>
      </form>

      <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
        {items.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5 bg-surface">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`text-sm truncate ${item.active ? 'text-ink font-medium' : 'text-ink-secondary line-through'}`}>
                {item.label}
              </span>
              {item.isSystem && <Badge tone="neutral">Sistem</Badge>}
            </div>
            <button
              type="button"
              disabled={item.isSystem}
              onClick={() => handleToggle(item.id)}
              className="rounded-input border border-border px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-canvas disabled:opacity-40"
            >
              {item.active ? 'Nonaktifkan' : 'Aktifkan'}
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
};
