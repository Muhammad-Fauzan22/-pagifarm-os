import { RecurringBills } from '@/features/finance/RecurringBills';
import { FinancialAccountsPanel } from '@/features/finance/FinancialAccountsPanel';
import { WorktablePanel } from '@/features/worktables/WorktablePanel';
import { useRowTools } from '@/components/ui/useRowTools';
import { cashSummaryForRange, inDateRange, rangeFromUrl, type DateRange, monthToDate } from '@/domain/dateRange';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { reverseCashTransactionTx, createCashV2Tx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { Dated } from '@/components/ui/DateMenu';
import { cashLedgerAmount } from '@/domain/calculations';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, TRANSACTION_TYPE_LABELS } from '@/domain/constants';
import { cashV2Schema } from '@/domain/commerceV2';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { generateId } from '@/utils/id';
import type { CashTransaction, TransactionType } from '@/types/entities';
import { AccessDenied, Badge, Button, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

const PAGE = 300;
const COLORS = ['#164B35', '#3D9B65', '#2865AC', '#B7791F', '#C43D3D', '#687970'];

const titles = {
  cashflow: 'Buku Arus Kas',
  income: 'Pemasukan & Setoran Modal',
  expense: 'Pengeluaran & Penarikan Pemilik',
  analytics: 'Analisis Keuangan',
};

export const FinancePage: React.FC<{ view: 'cashflow' | 'income' | 'expense' | 'analytics' }> = ({
  view,
}) => {
  const { currentUser, can, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);
  const transactions = useLiveQuery(() => db.cashTransactions.toArray(), []);

  const [subTab, setSubTab] = useState<'LEDGER' | 'FIXED' | 'PAYROLL' | 'ACCOUNTS'>('LEDGER');
  const [period,setPeriod]=useState<DateRange>(()=>rangeFromUrl()??monthToDate());
  const [ledgerPage,setLedgerPage]=useState(0);
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy,setBusy]=useState(false);
  const [error, setError] = useState('');
  const freshForm = () => ({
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
  const [form, setForm] = useState(freshForm);
  const [ownCategory, setOwnCategory] = useState(false);
  const openNew = () => { setForm(freshForm()); setOwnCategory(false); setError(''); setModalOpen(true); };

  useEffect(() => {
    if (searchParams.get('action') === 'new' && can('finance.manage')) {
      setForm(freshForm()); setOwnCategory(false); setError('');
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, view, can]); // eslint-disable-line react-hooks/exhaustive-deps -- isian awal hanya bergantung pada halaman

  const allTx=transactions??[],allAccounts=accounts??[];
  const scope=accountFilter==='ALL'?allTx:allTx.filter(t=>t.accountId===accountFilter||t.destinationAccountId===accountFilter);
  const accountId=accountFilter==='ALL'?undefined:accountFilter;
  const inView=(t:CashTransaction)=>view==='income'?t.type==='PEMASUKAN'||t.type==='SETORAN_MODAL':view==='expense'?t.type==='PENGELUARAN'||t.type==='PENARIKAN_PEMILIK':true;
  const visibleTx = scope
    .filter(t=>inView(t)&&inDateRange(t.transactionDate,period))
    .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));

  const ledgerPages=Math.max(1,Math.ceil(visibleTx.length/PAGE));
  const currentLedgerPage=Math.min(ledgerPage,ledgerPages-1);
  const ledgerRows=visibleTx.slice(currentLedgerPage*PAGE,(currentLedgerPage+1)*PAGE);
  const manage=can('finance.manage');
  const categories=form.type==='PENGELUARAN'||form.type==='PEMASUKAN'?[...new Set<string>([...(form.type==='PENGELUARAN'?EXPENSE_CATEGORIES:INCOME_CATEGORIES),...allTx.filter(t=>t.type===form.type).map(t=>t.category),form.category])].filter(Boolean):null;
  const tools=useRowTools<CashTransaction>({
    name:titles[view],rows:ledgerRows,paged:ledgerPages>1,period:{value:period,onChange:r=>{setPeriod(r);setLedgerPage(0);}},id:t=>t.id,label:t=>t.transactionCode,
    create:manage?openNew:undefined,
    duplicate:manage?t=>{setError('');setOwnCategory(false);setForm({requestId:generateId(),transactionDate:getJakartaToday(),type:t.type==='KOREKSI'?'PENGELUARAN':t.type,category:t.category,description:t.description,amountIdr:String(t.amountIdr),accountId:t.accountId,destinationAccountId:t.destinationAccountId??'',paymentMethod:t.paymentMethod});setModalOpen(true);}:undefined,
    locked:()=>'Buku kas tidak diketik ulang supaya saldonya selalu cocok. Klik kanan, pilih Batalkan, lalu Duplikat baris untuk mencatat yang benar.',
    remove:manage?{
      verb:'Batalkan',note:'Saldo kembali seperti semula lewat satu transaksi pembatalan. Catatan asli tetap ada di buku kas.',
      blocked:t=>t.isReversal?'Ini transaksi pembatalan.':t.reversalTransactionId?'Sudah dibatalkan.':t.approvalStatus!=='DISETUJUI'?'Transaksi belum disetujui atau sudah dibatalkan.':t.invoiceId?{text:'Uang ini berasal dari pembayaran invoice. Batalkan pembayarannya di Piutang, kasnya ikut kembali.',to:'/piutang',toLabel:'Buka Piutang'}:t.purchaseId?{text:'Uang ini dipakai untuk pembelian. Batalkan pembayarannya di Pembelian, kasnya ikut kembali.',to:'/pembelian',toLabel:'Buka Pembelian'}:t.trainingSaleId?'Berasal dari penjualan sayur pelatihan. Koreksi lewat menu Pelatihan.':undefined,
      run:(t,reason)=>reverseCashTransactionTx(t.id,reason,currentUser),
    }:undefined,
  });
  if (!can('finance.view')) return <AccessDenied moduleName="Keuangan & Arus Kas" />;
  if (!accounts || !transactions) return <LoadingState />;

  const expensesIn=(range:DateRange)=>{
    const byCategory=new Map<string,number>();
    for(const t of scope)if(t.type==='PENGELUARAN'&&t.approvalStatus==='DISETUJUI'&&inDateRange(t.transactionDate,range))byCategory.set(t.category,(byCategory.get(t.category)??0)+cashLedgerAmount(t));
    return [...byCategory].map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
  };
  const cards=(range:DateRange)=>{
    if(view==='income'||view==='expense'){
      const list=scope.filter(t=>inView(t)&&t.approvalStatus==='DISETUJUI'&&inDateRange(t.transactionDate,range)),sum=(type:TransactionType)=>list.filter(t=>t.type===type).reduce((n,t)=>n+cashLedgerAmount(t),0);
      const [first,second]=view==='income'?[sum('PEMASUKAN'),sum('SETORAN_MODAL')]:[sum('PENGELUARAN'),sum('PENARIKAN_PEMILIK')];
      return <><KpiCard label={view==='income'?'Total Pemasukan':'Total Pengeluaran'} value={formatCurrency(first)} tone={view==='income'?'success':'danger'}/><KpiCard label={view==='income'?'Setoran Modal':'Penarikan Pemilik'} value={formatCurrency(second)}/><KpiCard label="Jumlah Keduanya" value={formatCurrency(first+second)} tone="info"/><KpiCard label="Jumlah Transaksi" value={String(list.length)}/></>;
    }
    const summary=cashSummaryForRange(allAccounts,allTx,range,accountId),transfer=summary.netInternalTransfersIdr;
    return <><KpiCard label="Saldo Awal" value={formatCurrency(summary.openingBalanceIdr)}/>
      <KpiCard label="Total Kas Masuk" value={formatCurrency(summary.cashInflowIdr)} sublabel={`Modal: ${formatCurrency(summary.ownerContributionsIdr)}`} tone="success"/>
      <KpiCard label="Total Kas Keluar" value={formatCurrency(summary.cashOutflowIdr)} sublabel={`Penarikan pemilik: ${formatCurrency(summary.ownerWithdrawalsIdr)}`} tone="danger"/>
      <KpiCard label="Saldo Kas Akhir" value={formatCurrency(summary.closingBalanceIdr)} sublabel={accountId?`Transfer antar akun: ${formatCurrency(transfer)}`:'Transfer antar akun tidak mengubah total'} tone="info"/></>;
  };

  const handleSave=async(e:React.FormEvent)=>{
    e.preventDefault();if(busy)return;setError('');
    const v=cashV2Schema.safeParse({...form,amountIdr:Number(form.amountIdr),destinationAccountId:form.type==='TRANSFER_INTERNAL'?form.destinationAccountId:null});
    if(!v.success){setError(v.error.issues[0]?.message??'Validasi gagal.');return;}
    setBusy(true);
    try{await createCashV2Tx(v.data,currentUser);notify('Transaksi tersimpan.');setModalOpen(false);setForm(f=>({...f,requestId:generateId(),amountIdr:'',description:'',accountId:'',destinationAccountId:''}));}
    catch(err){setError(err instanceof Error?err.message:'Gagal mencatat kas.');}finally{setBusy(false);}
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={titles[view]}
        subtitle="Catatan uang masuk dan keluar. Transaksi yang salah dibatalkan, bukan dihapus, supaya saldonya tetap bisa ditelusuri."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {can('finance.manage') && (
              <Button onClick={openNew}>
                <Plus className="w-4 h-4" /> Catat Transaksi
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {([
          { k: 'LEDGER', l: 'Transaksi Kas' },
          { k: 'FIXED', l: 'Biaya Tetap Bulanan' },
          { k: 'PAYROLL', l: 'Gaji Mingguan' },
          { k: 'ACCOUNTS', l: 'Akun Kas' },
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

      {subTab === 'FIXED' && <><RecurringBills key="b1" kind="fixed" cash={transactions} accounts={accounts}/><WorktablePanel key="fixed" group="fixed"/></>}
      {subTab === 'PAYROLL' && <><RecurringBills key="b2" kind="payroll" cash={transactions} accounts={accounts}/><WorktablePanel key="payroll" group="payroll"/></>}

      {subTab === 'ACCOUNTS' && <FinancialAccountsPanel/>}

      {subTab === 'LEDGER' && (
      <>
      {!accounts.length && <Card className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>Belum ada akun kas. Buat dulu, misalnya Kas Tunai atau rekening bank, supaya transaksi bisa dicatat.</span><Button size="sm" onClick={() => setSubTab('ACCOUNTS')}>Buat akun kas</Button></Card>}
      <div className="w-full sm:w-72"><Select
              label="Akun kas"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua akun' },
                ...accounts.map((a) => ({ value: a.id, label: a.name })),
              ]}
            /></div>
      <Dated title="Ringkasan kas">{range=><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{cards(range)}</div>}</Dated>
      {allTx.some(t=>t.sourceRef)&&<p className="text-xs text-ink-secondary">Sebagian transaksi berasal dari Excel lama. Saldo di sini adalah saldo menurut catatan, jadi cocokkan dengan rekening bank.</p>}

      {view === 'analytics' && (
        <Card>
          <Dated title="Distribusi Pengeluaran Operasional per Kategori" >{range=>{const expChart=expensesIn(range);return expChart.length?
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
          :<p className="py-8 text-center text-sm text-ink-muted">Belum ada pengeluaran pada periode ini.</p>;}}</Dated>
        </Card>
      )}

      <Card padding="none" className="overflow-x-auto">
        {tools.bar}{tools.cards((t) => ({ title: t.description || t.category, amount: <span className={['PEMASUKAN', 'SETORAN_MODAL'].includes(t.type) ? 'text-status-success' : ['TRANSFER_INTERNAL', 'KOREKSI'].includes(t.type) ? '' : 'text-status-danger'}>{formatCurrency(t.isReversal && t.reversalVersion === 2 ? -t.amountIdr : t.amountIdr)}</span>, detail: `${formatDateShort(t.transactionDate)} · ${TRANSACTION_TYPE_LABELS[t.type]} · ${t.category}` }))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Jenis</th>
              <th className="text-left px-4 py-3 font-medium">Kategori</th>
              <th className="text-left px-4 py-3 font-medium">Keterangan</th>
              <th className="text-right px-4 py-3 font-medium">Nominal</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              {tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!ledgerRows.length&&<tr><td colSpan={9} className="p-5 text-ink-secondary">Belum ada transaksi untuk filter ini.</td></tr>}
            {tools.view.map((t) => (
              <tr key={t.id} {...tools.rowProps(t)}>{tools.cell(t)}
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
                    {t.reversalTransactionId?'Dibatalkan':t.isReversal?'Pembatalan':({DISETUJUI:'Tercatat',DIBATALKAN:'Dibatalkan'} as Record<string,string>)[t.approvalStatus]??'Menunggu persetujuan'}
                  </Badge>
                </td>
                {tools.menuCell(t)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>{tools.overlay}
      <div className="flex flex-wrap justify-between gap-2 items-center"><span className="text-xs text-ink-secondary">{visibleTx.length?currentLedgerPage*PAGE+1:0}–{Math.min((currentLedgerPage+1)*PAGE,visibleTx.length)} dari {visibleTx.length} transaksi</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={currentLedgerPage===0} onClick={()=>setLedgerPage(currentLedgerPage-1)}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={currentLedgerPage+1>=ledgerPages} onClick={()=>setLedgerPage(currentLedgerPage+1)}>Berikutnya</Button></div></div>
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
                const nextType = e.target.value as TransactionType; setOwnCategory(false);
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
            {categories&&!ownCategory?<Select label="Kategori" value={form.category} onChange={(e) => { if (e.target.value === '+') { setOwnCategory(true); setForm({ ...form, category: '' }); } else setForm({ ...form, category: e.target.value }); }} options={[...categories.map((c) => ({ value: c, label: c })), { value: '+', label: 'Kategori baru…' }]} required />:<Input label={categories?'Nama kategori baru':'Kategori'} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />}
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
    </div>
  );
};

export default FinancePage;
