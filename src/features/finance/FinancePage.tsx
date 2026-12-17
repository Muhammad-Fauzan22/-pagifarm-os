import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts';
import { Plus, RotateCcw } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { reverseCashTransactionTx, writeAuditLog } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { calculateCashSummary } from '@/domain/calculations';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TRANSACTION_TYPE_LABELS } from '@/domain/constants';
import { cashTransactionSchema } from '@/domain/validation';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { generateCode, generateId } from '@/utils/id';
import type { CashTransaction, TransactionType } from '@/types/entities';
import { AccessDenied, Badge, Button, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

const COLORS = ['#164B35', '#3D9B65', '#2865AC', '#B7791F', '#C43D3D', '#687970'];

export const FinancePage: React.FC<{ view: 'cashflow' | 'income' | 'expense' | 'analytics' }> = ({
  view,
}) => {
  const { currentUser, can, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);
  const transactions = useLiveQuery(() => db.cashTransactions.toArray(), []);

  const [accountFilter, setAccountFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [reversalTarget, setReversalTarget] = useState<CashTransaction | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    transactionDate: getJakartaToday(),
    type: (view === 'expense' ? 'PENGELUARAN' : 'PEMASUKAN') as TransactionType,
    category: (view === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]) as string,
    description: '',
    amountIdr: '',
    accountId: 'acc-bank',
    destinationAccountId: 'acc-cash',
    paymentMethod: 'TRANSFER_BANK' as CashTransaction['paymentMethod'],
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && can('finance.manage')) {
      setForm((p) => ({
        ...p,
        type: view === 'expense' ? 'PENGELUARAN' : 'PEMASUKAN',
        category: (view === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]) as string,
      }));
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, view, can]);

  if (!can('finance.view')) return <AccessDenied moduleName="Keuangan & Arus Kas" />;
  if (!accounts || !transactions) return <LoadingState />;

  const summary = calculateCashSummary(
    accounts,
    transactions,
    accountFilter === 'ALL' ? undefined : accountFilter
  );

  const visibleTx = transactions
    .filter((t) => {
      if (accountFilter !== 'ALL' && t.accountId !== accountFilter && t.destinationAccountId !== accountFilter) return false;
      if (view === 'income') return t.type === 'PEMASUKAN' || t.type === 'SETORAN_MODAL';
      if (view === 'expense') return t.type === 'PENGELUARAN' || t.type === 'PENARIKAN_PEMILIK';
      return true;
    })
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));

  const expByCat = new Map<string, number>();
  transactions
    .filter((t) => t.type === 'PENGELUARAN' && t.approvalStatus === 'DISETUJUI')
    .forEach((t) => expByCat.set(t.category, (expByCat.get(t.category) ?? 0) + t.amountIdr));
  const expChart = Array.from(expByCat.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = cashTransactionSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    if (isCloud) { try { await cloudCommand('createCash', [parsed.data]); notify('Transaksi tersimpan.'); setModalOpen(false); } catch (e) { setError((e as Error).message); } return; }
    const count = await db.cashTransactions.count();
    const nowIso = new Date().toISOString();
    const id = generateId();
    await db.transaction('rw', [db.cashTransactions, db.auditLogs], async () => {
      await db.cashTransactions.add({
        id,
        transactionCode: generateCode('KAS', count + 1, parsed.data.transactionDate),
        ...parsed.data,
        responsibleId: currentUser.id,
        approvalStatus: 'DISETUJUI',
        createdAt: nowIso,
      });
      await writeAuditLog(
        currentUser,
        'CREATE_CASH_TX',
        'cash_transactions',
        id,
        `Mencatat ${parsed.data.type} sebesar Rp ${parsed.data.amountIdr.toLocaleString('id-ID')}.`
      );
    });
    notify('Transaksi kas berhasil dicatat.');
    setModalOpen(false);
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTarget) return;
    setError('');
    try {
      await reverseCashTransactionTx(reversalTarget.id, reversalReason, currentUser);
      notify(`Transaksi ${reversalTarget.transactionCode} berhasil dibalikkan dengan jejak audit.`);
      setReversalTarget(null);
      setReversalReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membalikkan transaksi.');
    }
  };

  const titles = {
    cashflow: 'Buku Arus Kas',
    income: 'Pemasukan & Setoran Modal',
    expense: 'Pengeluaran & Penarikan Pemilik',
    analytics: 'Analisis Keuangan',
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={titles[view]}
        subtitle="Seluruh nominal menggunakan aritmetika integer IDR. Transaksi yang disetujui tidak dihapus permanen melainkan dibalikkan (reversal)."
        actions={
          <div className="flex items-center gap-2">
            <Select
              aria-label="Filter akun kas"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Akun (Konsolidasi)' },
                ...accounts.map((a) => ({ value: a.id, label: a.name })),
              ]}
            />
            {can('finance.manage') && (
              <Button onClick={() => { setError(''); setModalOpen(true); }}>
                <Plus className="w-4 h-4" /> Catat Transaksi
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Saldo Awal" value={formatCurrency(summary.openingBalanceIdr)} />
        <KpiCard label="Total Kas Masuk" value={formatCurrency(summary.cashInflowIdr)} sublabel={`Modal: ${formatCurrency(summary.ownerContributionsIdr)}`} tone="success" />
        <KpiCard label="Total Kas Keluar" value={formatCurrency(summary.cashOutflowIdr)} sublabel={`Prive: ${formatCurrency(summary.ownerWithdrawalsIdr)}`} tone="danger" />
        <KpiCard label="Saldo Kas Akhir" value={formatCurrency(summary.closingBalanceIdr)} sublabel="Transfer internal konsolidasi = Rp 0" tone="info" />
      </div>

      {view === 'analytics' && (
        <Card>
          <h2 className="text-base font-semibold text-ink mb-3">Distribusi Pengeluaran Operasional per Kategori</h2>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={expChart} margin={{ top: 8, right: 16, left: 10, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E0E7E2" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#53675C' }} angle={-18} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#53675C' }} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar dataKey="value" name="Pengeluaran" radius={[4, 4, 0, 0]}>
                  {expChart.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Jenis</th>
              <th className="text-left px-4 py-3 font-medium">Kategori</th>
              <th className="text-left px-4 py-3 font-medium">Keterangan</th>
              <th className="text-right px-4 py-3 font-medium">Nominal</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              {can('finance.manage') && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visibleTx.slice(0, 60).map((t) => (
              <tr key={t.id} className={t.approvalStatus === 'DIBATALKAN' ? 'opacity-60 bg-canvas/50' : 'hover:bg-canvas/70'}>
                <td className="px-4 py-2.5 font-mono text-xs">{t.transactionCode}</td>
                <td className="px-4 py-2.5">{formatDateShort(t.transactionDate)}</td>
                <td className="px-4 py-2.5">
                  <Badge
                    tone={
                      t.type === 'PEMASUKAN' || t.type === 'SETORAN_MODAL'
                        ? 'success'
                        : t.type === 'TRANSFER_INTERNAL'
                        ? 'info'
                        : t.type === 'KOREKSI'
                        ? 'purple'
                        : 'danger'
                    }
                  >
                    {TRANSACTION_TYPE_LABELS[t.type]}
                  </Badge>
                </td>
                <td className="px-4 py-2.5 text-xs">{t.category}</td>
                <td className="px-4 py-2.5 text-xs max-w-xs truncate">{t.description}</td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                  {formatCurrency(t.amountIdr)}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={t.approvalStatus === 'DIBATALKAN' ? 'neutral' : 'forest'}>
                    {t.approvalStatus}
                  </Badge>
                </td>
                {can('finance.manage') && (
                  <td className="px-4 py-2.5 text-right">
                    {t.approvalStatus === 'DISETUJUI' && !t.isReversal && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Batalkan / balikkan transaksi"
                        onClick={() => { setReversalTarget(t); setReversalReason(''); setError(''); }}
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-status-danger" />
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Transaksi Kas">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal" type="date" value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} required />
            <Select
              label="Jenis Transaksi"
              value={form.type}
              onChange={(e) => {
                const nextType = e.target.value as TransactionType;
                setForm({
                  ...form,
                  type: nextType,
                  category:
                    nextType === 'PENGELUARAN'
                      ? EXPENSE_CATEGORIES[0]
                      : nextType === 'PEMASUKAN'
                      ? INCOME_CATEGORIES[0]
                      : TRANSACTION_TYPE_LABELS[nextType],
                });
              }}
              options={(Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]).map((k) => ({
                value: k,
                label: TRANSACTION_TYPE_LABELS[k],
              }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Kategori" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
            <Input label="Nominal (Rp)" type="number" min="1" value={form.amountIdr} onChange={(e) => setForm({ ...form, amountIdr: e.target.value })} required />
          </div>
          <Input label="Deskripsi" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Akun Kas" value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
            <Select
              label="Metode"
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as CashTransaction['paymentMethod'] })}
              options={[
                { value: 'TRANSFER_BANK', label: 'Transfer Bank' },
                { value: 'TUNAI', label: 'Tunai' },
                { value: 'QRIS', label: 'QRIS' },
                { value: 'EWALLET', label: 'E-Wallet' },
              ]}
            />
          </div>
          {form.type === 'TRANSFER_INTERNAL' && (
            <Select label="Akun Tujuan" value={form.destinationAccountId} onChange={(e) => setForm({ ...form, destinationAccountId: e.target.value })} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Transaksi</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(reversalTarget)} onClose={() => setReversalTarget(null)} title={`Pembalikan Transaksi ${reversalTarget?.transactionCode ?? ''}`}>
        <form onSubmit={handleReverse} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <p className="text-sm text-ink-secondary">
            Transaksi yang telah disetujui tidak dihapus permanen. Sistem akan menandai transaksi asli sebagai <strong>DIBATALKAN</strong> dan membuat jurnal koreksi pembalik otomatis.
          </p>
          <Input label="Alasan Pembalikan" value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} required placeholder="Contoh: salah input nominal..." />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReversalTarget(null)}>Batal</Button>
            <Button variant="danger" type="submit">Proses Pembalikan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default FinancePage;
