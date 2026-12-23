import { FinancialAccountsPanel } from '@/features/finance/FinancialAccountsPanel';
import { WorktablePanel } from '@/features/worktables/WorktablePanel';
import { selectableRow } from '@/components/ui/selectableRow';
import { cashSummaryForRange } from '@/domain/dateRange';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { reverseCashTransactionTx, createCashV2Tx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { calculateCashSummary,cashLedgerAmount } from '@/domain/calculations';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TRANSACTION_TYPE_LABELS } from '@/domain/constants';
import { cashV2Schema } from '@/domain/commerceV2';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { generateId } from '@/utils/id';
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

  const [subTab, setSubTab] = useState<'LEDGER' | 'FIXED' | 'PAYROLL'>('LEDGER');
  const [rangeStart,setRangeStart]=useState('');
  const [rangeEnd,setRangeEnd]=useState('');
  const [ledgerPage,setLedgerPage]=useState(0);
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [reversalTarget, setReversalTarget] = useState<CashTransaction | null>(null);
  const [busy,setBusy]=useState(false);
  const [reversalReason, setReversalReason] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    requestId:generateId(),
    transactionDate: getJakartaToday(),
    type: (view === 'expense' ? 'PENGELUARAN' : 'PEMASUKAN') as TransactionType,
    category: (view === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]) as string,
    description: '',
    amountIdr: '',
    accountId: '',
    destinationAccountId: '',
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

  const scope=accountFilter==='ALL'?transactions:transactions.filter(t=>t.accountId===accountFilter||t.destinationAccountId===accountFilter);
  const scopedAccounts=accountFilter==='ALL'?accounts:accounts.filter(a=>a.id===accountFilter);
  const periodTx=scope.filter(t=>(!rangeStart||t.transactionDate>=rangeStart)&&(!rangeEnd||t.transactionDate<=rangeEnd));
  const summary=rangeStart&&rangeEnd&&rangeStart<=rangeEnd&&accountFilter==='ALL'
   ? cashSummaryForRange(accounts,transactions,{start:rangeStart,end:rangeEnd})
   : calculateCashSummary(scopedAccounts,periodTx,accountFilter==='ALL'?undefined:accountFilter);

  const visibleTx = periodTx
    .filter((t) => {
      if (accountFilter !== 'ALL' && t.accountId !== accountFilter && t.destinationAccountId !== accountFilter) return false;
      if (view === 'income') return t.type === 'PEMASUKAN' || t.type === 'SETORAN_MODAL';
      if (view === 'expense') return t.type === 'PENGELUARAN' || t.type === 'PENARIKAN_PEMILIK';
      return true;
    })
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));

  const ledgerPages=Math.max(1,Math.ceil(visibleTx.length/30));
  const currentLedgerPage=Math.min(ledgerPage,ledgerPages-1);
  const expByCat = new Map<string, number>();
  periodTx
    .filter((t) => t.type === 'PENGELUARAN' && t.approvalStatus === 'DISETUJUI')
    .forEach((t) => expByCat.set(t.category, (expByCat.get(t.category) ?? 0) + cashLedgerAmount(t)));
  const expChart = Array.from(expByCat.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const handleSave=async(e:React.FormEvent)=>{
    e.preventDefault();if(busy)return;setError('');
    const v=cashV2Schema.safeParse({...form,amountIdr:Number(form.amountIdr),destinationAccountId:form.type==='TRANSFER_INTERNAL'?form.destinationAccountId:null});
    if(!v.success){setError(v.error.issues[0]?.message??'Validasi gagal.');return;}
    setBusy(true);
    try{await createCashV2Tx(v.data,currentUser);notify('Transaksi kas tercatat satu kali.');setModalOpen(false);setForm(f=>({...f,requestId:generateId(),amountIdr:'',description:'',accountId:'',destinationAccountId:''}));}
    catch(err){setError(err instanceof Error?err.message:'Gagal mencatat kas.');}finally{setBusy(false);}
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalTarget||busy) return;
    setBusy(true);
    setError('');
    try {
      await reverseCashTransactionTx(reversalTarget.id, reversalReason, currentUser);
      notify(`Transaksi ${reversalTarget.transactionCode} berhasil dibalikkan dengan jejak audit.`);
      setReversalTarget(null);
      setReversalReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membalikkan transaksi.');
    }finally{setBusy(false);}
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

      <div className="flex flex-wrap gap-1.5">
        {([
          { k: 'LEDGER', l: 'Transaksi Kas' },
          { k: 'FIXED', l: 'Beban Tetap / Bulan' },
          { k: 'PAYROLL', l: 'Gaji Mingguan' },
        ] as const).map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setSubTab(t.k)}
            className={`rounded-input px-3 py-1.5 text-xs font-medium border ${
              subTab === t.k ? 'bg-forest text-on-brand border-forest' : 'bg-surface text-ink-secondary border-border hover:bg-canvas'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {subTab === 'FIXED' && <WorktablePanel key="fixed" group="fixed"/>}
      {subTab === 'PAYROLL' && <WorktablePanel key="payroll" group="payroll"/>}

      {subTab === 'LEDGER' && (
      <>
      <FinancialAccountsPanel/>
      <Card className="space-y-2"><div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
       <Input label="Dari tanggal" type="date" value={rangeStart} onChange={e=>{setRangeStart(e.target.value);setLedgerPage(0);}}/>
       <Input label="Sampai tanggal" type="date" min={rangeStart||undefined} value={rangeEnd} onChange={e=>{setRangeEnd(e.target.value);setLedgerPage(0);}}/>
       <Button variant="outline" onClick={()=>{setRangeStart('');setRangeEnd('');setLedgerPage(0);}}>Seluruh riwayat</Button>
      </div><p className="text-xs text-ink-secondary">Jurnal kas historis diimpor dari transaksi Transfer di Excel. Saldo pembuka buku belum direkonsiliasi ke saldo bank; saldo akhir adalah saldo tercatat, bukan saldo rekening terverifikasi.</p></Card>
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
            {visibleTx.slice(currentLedgerPage*30,(currentLedgerPage+1)*30).map((t) => (
              <tr key={t.id} {...selectableRow("Koreksi "+t.transactionCode,()=>{setReversalTarget(t);setReversalReason('');setError('');},can("finance.manage")&&t.approvalStatus==='DISETUJUI'&&!t.isReversal&&!t.reversalTransactionId&&!t.invoiceId&&!t.purchaseId&&!t.trainingSaleId)}>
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
                <td className="px-4 py-2.5 text-xs max-w-xs whitespace-normal break-words">{t.description}{t.sourceRef&&<p className="text-ink-secondary mt-1">Sumber Excel {t.sourceRef.includes(':Input:')?'· baris '+t.sourceRef.split(':').pop():''}</p>}</td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                  {formatCurrency(t.isReversal&&t.reversalVersion===2?-t.amountIdr:t.amountIdr)}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={t.approvalStatus === 'DIBATALKAN' ? 'neutral' : 'forest'}>
                    {t.reversalTransactionId?'SUDAH DIBALIKKAN':t.isReversal?'PEMBALIKAN':t.approvalStatus}
                  </Badge>
                </td>
                {can('finance.manage') && (
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    {t.approvalStatus === 'DISETUJUI' && !t.isReversal && !t.reversalTransactionId && !t.invoiceId && !t.purchaseId && !t.trainingSaleId && (
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Batalkan / balikkan transaksi"
                          onClick={() => { setReversalTarget(t); setReversalReason(''); setError(''); }}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-status-danger" /> Hapus / balikkan
                        </Button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="flex flex-wrap justify-between gap-2 items-center"><span className="text-xs text-ink-secondary">{visibleTx.length?currentLedgerPage*30+1:0}–{Math.min((currentLedgerPage+1)*30,visibleTx.length)} dari {visibleTx.length} transaksi</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={currentLedgerPage===0} onClick={()=>setLedgerPage(currentLedgerPage-1)}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={currentLedgerPage+1>=ledgerPages} onClick={()=>setLedgerPage(currentLedgerPage+1)}>Berikutnya</Button></div></div>
      </>
      )}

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
              options={(Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]).filter(k=>k!=='KOREKSI').map((k) => ({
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
            <Select label="Akun Kas" value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })} required options={[{value:'',label:'Pilih akun'},...accounts.filter(a=>a.isActive).map(a=>({value:a.id,label:a.name}))]} />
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
            <Select label="Akun Tujuan" value={form.destinationAccountId} onChange={(e) => setForm({ ...form, destinationAccountId: e.target.value })} required options={[{value:'',label:'Pilih akun'},...accounts.filter(a=>a.isActive).map(a=>({value:a.id,label:a.name}))]} />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" disabled={busy}>Simpan Transaksi</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(reversalTarget)} onClose={() => setReversalTarget(null)} title={`Pembalikan Transaksi ${reversalTarget?.transactionCode ?? ''}`}>
        <form onSubmit={handleReverse} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <p className="text-sm text-ink-secondary">
            Transaksi yang telah disetujui tidak dihapus permanen. Sistem mempertahankan transaksi asli dan membuat jurnal pembalik bertanggal hari ini. Buku kas menghitung dampaknya satu kali.
          </p>
          <Input label="Alasan Pembalikan" value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} required placeholder="Contoh: salah input nominal..." />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReversalTarget(null)}>Batal</Button>
            <Button variant="danger" type="submit" disabled={busy}>Proses Pembalikan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default FinancePage;
