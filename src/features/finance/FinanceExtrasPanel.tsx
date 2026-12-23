import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { formatCurrency } from '@/utils/format';
import { Badge, Button, Card, Input } from '@/components/ui';

interface FixedCostItem {
  id: string;
  label: string;
  monthlyIdr: number;
}

interface PayrollRow {
  id: string;
  worker: string;
  weeklyRateIdr: number;
  weeks: number;
  bonusIdr: number;
}

interface RabItem {
  id: string;
  item: string;
  qty: number;
  unitPriceIdr: number;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Abaikan error localStorage
  }
}

const DEFAULT_PAYROLL: PayrollRow[] = [
  { id: 'w-1', worker: 'Ridho', weeklyRateIdr: 730000, weeks: 1, bonusIdr: 0 },
  { id: 'w-2', worker: 'Juan', weeklyRateIdr: 730000, weeks: 1, bonusIdr: 0 },
  { id: 'w-3', worker: 'Rasya', weeklyRateIdr: 730000, weeks: 1, bonusIdr: 0 },
  { id: 'w-4', worker: 'Muhdor', weeklyRateIdr: 730000, weeks: 1, bonusIdr: 0 },
];

export const FixedCostsPanel: React.FC = () => {
  const { notify } = useApp();
  const key = 'pagifarm_fixed_costs_v1';
  const [rows, setRows] = useState<FixedCostItem[]>(() => loadJson<FixedCostItem[]>(key, []));
  const [label, setLabel] = useState('');
  const [monthlyIdr, setMonthlyIdr] = useState('');

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const next = [{ id: `FC-${Date.now()}`, label: label.trim(), monthlyIdr: Math.max(0, Math.round(Number(monthlyIdr) || 0)) }, ...rows];
    setRows(next);
    saveJson(key, next);
    setLabel('');
    setMonthlyIdr('');
    notify('Beban tetap bulanan ditambahkan (tersimpan lokal browser).');
  };

  const total = rows.reduce((s, r) => s + r.monthlyIdr, 0);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Beban Tetap per Bulan</h2>
          <p className="text-xs text-ink-secondary">Total komitmen bulanan: <strong>{formatCurrency(total)}</strong></p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>
      <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
        <Input label="Nama Beban" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Sewa, Internet, Langganan..." required />
        <Input label="Nominal / Bulan (Rp)" type="number" min="0" value={monthlyIdr} onChange={(e) => setMonthlyIdr(e.target.value)} required />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah</Button>
      </form>
      <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-3 py-5 text-center text-xs text-ink-secondary">Belum ada daftar beban tetap.</p>
        ) : rows.map((r) => (
          <div key={r.id} className="flex items-center justify-between px-3 py-2.5 bg-surface text-sm">
            <span>{r.label}</span>
            <div className="flex items-center gap-3">
              <strong className="tabular-nums">{formatCurrency(r.monthlyIdr)}</strong>
              <button
                type="button"
                onClick={() => {
                  const next = rows.filter((x) => x.id !== r.id);
                  setRows(next);
                  saveJson(key, next);
                }}
                className="text-status-danger"
                aria-label={`Hapus ${r.label}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
};

export const WeeklyPayrollPanel: React.FC = () => {
  const { notify } = useApp();
  const key = 'pagifarm_weekly_payroll_v1';
  const [rows, setRows] = useState<PayrollRow[]>(() => loadJson<PayrollRow[]>(key, DEFAULT_PAYROLL));
  const [worker, setWorker] = useState('');
  const [rate, setRate] = useState('730000');

  const persist = (next: PayrollRow[]) => {
    setRows(next);
    saveJson(key, next);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!worker.trim()) return;
    persist([...rows, { id: `PR-${Date.now()}`, worker: worker.trim(), weeklyRateIdr: Math.max(0, Math.round(Number(rate) || 0)), weeks: 1, bonusIdr: 0 }]);
    setWorker('');
    notify('Nama pekerja ditambahkan ke kalkulator gaji mingguan.');
  };

  const totalPayroll = rows.reduce((s, r) => s + r.weeklyRateIdr * r.weeks + r.bonusIdr, 0);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Kalkulator Gaji Mingguan (TOTALAN.xlsx)</h2>
          <p className="text-xs text-ink-secondary">Default acuan Rp 730.000/minggu · Total: <strong>{formatCurrency(totalPayroll)}</strong></p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>
      <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
        <Input label="Nama Pekerja" value={worker} onChange={(e) => setWorker(e.target.value)} placeholder="Nama..." required />
        <Input label="Tarif / Minggu (Rp)" type="number" min="0" value={rate} onChange={(e) => setRate(e.target.value)} required />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah Pekerja</Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Pekerja</th>
              <th className="text-right px-3 py-2 font-medium">Tarif/Minggu</th>
              <th className="text-right px-3 py-2 font-medium">Minggu</th>
              <th className="text-right px-3 py-2 font-medium">Bonus (Rp)</th>
              <th className="text-right px-3 py-2 font-medium">Total</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const subtotal = r.weeklyRateIdr * r.weeks + r.bonusIdr;
              return (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-medium">{r.worker}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <input
                      type="number"
                      min="0"
                      value={r.weeklyRateIdr}
                      onChange={(e) => persist(rows.map((x) => x.id === r.id ? { ...x, weeklyRateIdr: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x))}
                      className="w-28 rounded border border-border px-2 py-1 text-right text-xs"
                    />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <input
                      type="number"
                      min="0"
                      value={r.weeks}
                      onChange={(e) => persist(rows.map((x) => x.id === r.id ? { ...x, weeks: Math.max(0, Number(e.target.value) || 0) } : x))}
                      className="w-16 rounded border border-border px-2 py-1 text-right text-xs"
                    />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <input
                      type="number"
                      min="0"
                      value={r.bonusIdr}
                      onChange={(e) => persist(rows.map((x) => x.id === r.id ? { ...x, bonusIdr: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x))}
                      className="w-24 rounded border border-border px-2 py-1 text-right text-xs"
                    />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatCurrency(subtotal)}</td>
                  <td className="px-3 py-2 text-right">
                    <button type="button" onClick={() => persist(rows.filter((x) => x.id !== r.id))} className="text-status-danger p-1" aria-label={`Hapus ${r.worker}`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

export const RabAFramePanel: React.FC = () => {
  const { notify } = useApp();
  const key = 'pagifarm_rab_items_v1';
  const [rows, setRows] = useState<RabItem[]>(() => loadJson<RabItem[]>(key, []));
  const [item, setItem] = useState('');
  const [qty, setQty] = useState('1');
  const [unitPriceIdr, setUnitPriceIdr] = useState('');

  const persist = (next: RabItem[]) => {
    setRows(next);
    saveJson(key, next);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!item.trim()) return;
    persist([
      { id: `RAB-${Date.now()}`, item: item.trim(), qty: Math.max(1, Number(qty) || 1), unitPriceIdr: Math.max(0, Math.round(Number(unitPriceIdr) || 0)) },
      ...rows,
    ]);
    setItem('');
    setQty('1');
    setUnitPriceIdr('');
    notify('Item RAB A-Frame ditambahkan.');
  };

  const totalRab = rows.reduce((s, r) => s + r.qty * r.unitPriceIdr, 0);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">RAB Instalasi 12 A-Frame (Capex)</h2>
          <p className="text-xs text-ink-secondary">Total estimasi investasi: <strong>{formatCurrency(totalRab)}</strong></p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>
      <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <Input label="Item Material" value={item} onChange={(e) => setItem(e.target.value)} placeholder="Baja ringan, Gully NFT, Pompa..." required />
        <Input label="Qty" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} required />
        <Input label="Harga Satuan (Rp)" type="number" min="0" value={unitPriceIdr} onChange={(e) => setUnitPriceIdr(e.target.value)} required />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah</Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Item</th>
              <th className="text-right px-3 py-2 font-medium">Qty</th>
              <th className="text-right px-3 py-2 font-medium">Harga Satuan</th>
              <th className="text-right px-3 py-2 font-medium">Subtotal</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-ink-secondary">Belum ada item RAB A-Frame.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-medium">{r.item}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.qty}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.unitPriceIdr)}</td>
                <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatCurrency(r.qty * r.unitPriceIdr)}</td>
                <td className="px-3 py-2 text-right">
                  <button type="button" onClick={() => persist(rows.filter((x) => x.id !== r.id))} className="text-status-danger p-1" aria-label={`Hapus ${r.item}`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
