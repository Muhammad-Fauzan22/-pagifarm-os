import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { formatCurrency, formatDateShort, formatNumber, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, Input } from '@/components/ui';

interface AssetRow {
  id: string;
  name: string;
  qty: number;
  condition: string;
  serviceIntervalDays?: number;
  lastServiceDate?: string;
}

interface ElectricityRow {
  id: string;
  date: string;
  kwh: number;
  costIdr: number;
  note: string;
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

export const OfficeAssetsPanel: React.FC = () => {
  const { notify } = useApp();
  const key = 'pagifarm_assets_office_v1';
  const [rows, setRows] = useState<AssetRow[]>(() => loadJson<AssetRow[]>(key, []));
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [interval, setIntervalDays] = useState('90');
  const [lastService, setLastService] = useState(getJakartaToday());

  const addRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next: AssetRow[] = [
      {
        id: `AK-${Date.now()}`,
        name: name.trim(),
        qty: Math.max(1, Math.round(Number(qty) || 1)),
        condition: 'Baik',
        serviceIntervalDays: Math.max(0, Math.round(Number(interval) || 0)),
        lastServiceDate: lastService,
      },
      ...rows,
    ];
    setRows(next);
    saveJson(key, next);
    setName('');
    notify('Aset kantor ditambahkan (tersimpan lokal browser).');
  };

  const remove = (id: string) => {
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    saveJson(key, next);
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Aset Kantor & Jadwal Servis</h2>
          <p className="text-xs text-ink-secondary">Tersimpan di perangkat ini saja, belum terkirim ke server.</p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>
      <form onSubmit={addRow} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
        <Input label="Nama Aset" value={name} onChange={(e) => setName(e.target.value)} placeholder="Laptop, Printer, AC..." required />
        <Input label="Jumlah" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
        <Input label="Interval Servis (hari)" type="number" min="0" value={interval} onChange={(e) => setIntervalDays(e.target.value)} />
        <Input label="Servis Terakhir" type="date" value={lastService} onChange={(e) => setLastService(e.target.value)} />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah</Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Aset</th>
              <th className="text-right px-3 py-2 font-medium">Qty</th>
              <th className="text-right px-3 py-2 font-medium">Interval Servis</th>
              <th className="text-left px-3 py-2 font-medium">Servis Terakhir</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-ink-secondary">Belum ada aset kantor.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-medium">{r.name}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.qty}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.serviceIntervalDays ?? 0} hari</td>
                <td className="px-3 py-2">{r.lastServiceDate ? formatDateShort(r.lastServiceDate) : '—'}</td>
                <td className="px-3 py-2 text-right">
                  <button type="button" onClick={() => remove(r.id)} className="text-status-danger p-1" aria-label={`Hapus ${r.name}`}>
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

export const FarmFacilitiesPanel: React.FC = () => {
  const { notify } = useApp();
  const key = 'pagifarm_assets_farm_v1';
  const [rows, setRows] = useState<AssetRow[]>(() => loadJson<AssetRow[]>(key, []));
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [condition, setCondition] = useState('Baik');

  const addRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next: AssetRow[] = [
      { id: `SK-${Date.now()}`, name: name.trim(), qty: Math.max(1, Math.round(Number(qty) || 1)), condition },
      ...rows,
    ];
    setRows(next);
    saveJson(key, next);
    setName('');
    notify('Sarana kebun ditambahkan (tersimpan lokal browser).');
  };

  const remove = (id: string) => {
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    saveJson(key, next);
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Sarana Kebun</h2>
          <p className="text-xs text-ink-secondary">Pompa, tandon, instalasi NFT/A-Frame, TDS/pH meter. Tersimpan lokal browser.</p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>
      <form onSubmit={addRow} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <Input label="Nama Sarana" value={name} onChange={(e) => setName(e.target.value)} placeholder="Pompa Submersible..." required />
        <Input label="Jumlah" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
        <Input label="Kondisi" value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="Baik / Perlu Servis" />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah</Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Sarana</th>
              <th className="text-right px-3 py-2 font-medium">Qty</th>
              <th className="text-left px-3 py-2 font-medium">Kondisi</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr><td colSpan={4} className="px-3 py-6 text-center text-xs text-ink-secondary">Belum ada sarana kebun.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-medium">{r.name}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.qty}</td>
                <td className="px-3 py-2"><Badge tone={r.condition.toLowerCase().includes('baik') ? 'success' : 'warning'}>{r.condition}</Badge></td>
                <td className="px-3 py-2 text-right">
                  <button type="button" onClick={() => remove(r.id)} className="text-status-danger p-1" aria-label={`Hapus ${r.name}`}>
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

export const ElectricityPanel: React.FC = () => {
  const { notify } = useApp();
  const key = 'pagifarm_electricity_logs_v1';
  const [rows, setRows] = useState<ElectricityRow[]>(() => loadJson<ElectricityRow[]>(key, []));
  const [date, setDate] = useState(getJakartaToday());
  const [kwh, setKwh] = useState('');
  const [costIdr, setCostIdr] = useState('');
  const [note, setNote] = useState('');

  const addRow = (e: React.FormEvent) => {
    e.preventDefault();
    const k = Math.max(0, Number(kwh) || 0);
    const c = Math.max(0, Math.round(Number(costIdr) || 0));
    if (k <= 0 && c <= 0) return;
    const next: ElectricityRow[] = [
      { id: `EL-${Date.now()}`, date, kwh: k, costIdr: c, note: note.trim() },
      ...rows,
    ];
    setRows(next);
    saveJson(key, next);
    setKwh('');
    setCostIdr('');
    setNote('');
    notify('Catatan token listrik ditambahkan (tersimpan lokal browser).');
  };

  const remove = (id: string) => {
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    saveJson(key, next);
  };

  const totalKwh = rows.reduce((s, r) => s + r.kwh, 0);
  const totalCost = rows.reduce((s, r) => s + r.costIdr, 0);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Monitoring Token Listrik (kWh)</h2>
          <p className="text-xs text-ink-secondary">
            Total tercatat: {formatNumber(totalKwh, 1)} kWh · {formatCurrency(totalCost)}
          </p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>
      <form onSubmit={addRow} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
        <Input label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <Input label="kWh" type="number" step="0.1" min="0" value={kwh} onChange={(e) => setKwh(e.target.value)} placeholder="150.5" required />
        <Input label="Biaya (Rp)" type="number" min="0" value={costIdr} onChange={(e) => setCostIdr(e.target.value)} placeholder="500000" required />
        <Input label="Keterangan" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Meteran utama..." />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah</Button>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Tanggal</th>
              <th className="text-right px-3 py-2 font-medium">kWh</th>
              <th className="text-right px-3 py-2 font-medium">Biaya (Rp)</th>
              <th className="text-right px-3 py-2 font-medium">Rp / kWh</th>
              <th className="text-left px-3 py-2 font-medium">Catatan</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-ink-secondary">Belum ada catatan listrik.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2">{formatDateShort(r.date)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatNumber(r.kwh, 1)}</td>
                <td className="px-3 py-2 text-right tabular-nums font-medium">{formatCurrency(r.costIdr)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-xs text-ink-secondary">
                  {r.kwh > 0 ? formatCurrency(Math.round(r.costIdr / r.kwh)) : '—'}
                </td>
                <td className="px-3 py-2 text-xs text-ink-secondary">{r.note || '—'}</td>
                <td className="px-3 py-2 text-right">
                  <button type="button" onClick={() => remove(r.id)} className="text-status-danger p-1" aria-label={`Hapus ${r.date}`}>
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
