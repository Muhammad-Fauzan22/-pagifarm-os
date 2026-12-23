import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, Input } from '@/components/ui';

interface HydroProductSale {
  id: string;
  date: string;
  productName: string;
  sourceName: string;
  costIdr: number;
  revenueIdr: number;
}

const STORAGE_KEY = 'pagifarm_hydro_products_v1';

function loadRows(): HydroProductSale[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as HydroProductSale[]) : [];
  } catch {
    return [];
  }
}

export const HydroponicProductsPanel: React.FC = () => {
  const { notify } = useApp();
  const [rows, setRows] = useState<HydroProductSale[]>(() => loadRows());
  const [date, setDate] = useState(getJakartaToday());
  const [productName, setProductName] = useState('');
  const [sourceName, setSourceName] = useState('PagiFarm');
  const [costIdr, setCostIdr] = useState('');
  const [revenueIdr, setRevenueIdr] = useState('');

  const persist = (next: HydroProductSale[]) => {
    setRows(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan error localStorage
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim()) return;
    const record: HydroProductSale = {
      id: `HY-${Date.now()}`,
      date,
      productName: productName.trim(),
      sourceName: sourceName.trim() || 'PagiFarm',
      costIdr: Math.max(0, Math.round(Number(costIdr) || 0)),
      revenueIdr: Math.max(0, Math.round(Number(revenueIdr) || 0)),
    };
    persist([record, ...rows]);
    setProductName('');
    setCostIdr('');
    setRevenueIdr('');
    notify('Penjualan produk hidroponik ditambahkan (tersimpan lokal browser).');
  };

  const totalRevenue = rows.reduce((s, r) => s + r.revenueIdr, 0);
  const totalCost = rows.reduce((s, r) => s + r.costIdr, 0);
  const totalMargin = totalRevenue - totalCost;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Produk Hidroponik (Margin = Jumlah − Harga Beli)</h2>
          <p className="text-xs text-ink-secondary">
            Omzet: {formatCurrency(totalRevenue)} · Harga Beli: {formatCurrency(totalCost)} · Margin:{' '}
            <strong className={totalMargin >= 0 ? 'text-status-success' : 'text-status-danger'}>
              {formatCurrency(totalMargin)}
            </strong>
          </p>
        </div>
        <Badge tone="warning">Lokal Browser</Badge>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
        <Input label="Tanggal" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <Input label="Produk" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="AB Mix / Netpot / Starterkit" required />
        <Input label="Sumber Sayur / Revenue PF" value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder="PagiFarm / Mitra" />
        <Input label="Harga Beli (Rp)" type="number" min="0" value={costIdr} onChange={(e) => setCostIdr(e.target.value)} required />
        <Input label="Jumlah Jual (Rp)" type="number" min="0" value={revenueIdr} onChange={(e) => setRevenueIdr(e.target.value)} required />
        <Button type="submit"><Plus className="w-4 h-4" /> Tambah</Button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Tanggal</th>
              <th className="text-left px-3 py-2 font-medium">Produk</th>
              <th className="text-left px-3 py-2 font-medium">Sumber / Revenue PF</th>
              <th className="text-right px-3 py-2 font-medium">Harga Beli</th>
              <th className="text-right px-3 py-2 font-medium">Jumlah Jual</th>
              <th className="text-right px-3 py-2 font-medium">Margin</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-xs text-ink-secondary">Belum ada penjualan produk hidroponik.</td></tr>
            ) : rows.map((r) => {
              const margin = r.revenueIdr - r.costIdr;
              return (
                <tr key={r.id}>
                  <td className="px-3 py-2">{formatDateShort(r.date)}</td>
                  <td className="px-3 py-2 font-medium">{r.productName}</td>
                  <td className="px-3 py-2 text-xs text-ink-secondary">{r.sourceName}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.costIdr)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.revenueIdr)}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold">
                    <span className={margin >= 0 ? 'text-status-success' : 'text-status-danger'}>
                      {formatCurrency(margin)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => persist(rows.filter((x) => x.id !== r.id))}
                      className="text-status-danger p-1"
                      aria-label={`Hapus ${r.productName}`}
                    >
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
