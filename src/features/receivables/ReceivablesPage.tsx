import {useSearchParams} from 'react-router-dom';
import {Tabs} from '@/components/ui/Tabs';
import { ALL_DATES, inDateRange, type DateRange } from '@/domain/dateRange';
import {InvoiceEditorDialog} from './InvoiceEditorDialog';
import {FileDown,MessageCircle,Pencil,Send,Wallet} from 'lucide-react';
import {printInvoice} from '@/services/reporting/printInvoice';
import {InvoiceTools} from './InvoiceTools';
import {SendInvoiceDialog} from './SendInvoiceDialog';
import {resolveAccount} from '@/domain/commercialWorkflow';
import { INVOICE_PAYMENT, invoicePaymentLines, whatsAppLink } from '@/domain/invoicePayment';
import { useRowTools } from '@/components/ui/useRowTools';
import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { recordCustomerPaymentTx,reverseCustomerPaymentTx,cancelSaleDraftTx,splitInvoiceGroupTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import {
  AGING_BUCKET_LABELS,
  calculateOutstandingReceivable,
  classifyReceivableAging,
} from '@/domain/calculations';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { generateId } from '@/utils/id';
import type { Invoice, Payment } from '@/types/entities';
import { AccessDenied, Badge, Button,CancelButton, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select} from '@/components/ui';

export const ReceivablesPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const today = getJakartaToday();
  const invoices = useLiveQuery(() => db.invoices.toArray(), []);
  const payments=useLiveQuery(()=>db.payments.toArray(),[]);
  const [busy,setBusy]=useState(false);
  const customers = useLiveQuery(() => db.customers.toArray(), []);
  const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);

  const [selectedInv, setSelectedInv] = useState<Invoice | null>(null);
  const [error, setError] = useState('');
  const [payForm, setPayForm] = useState({
    requestId:generateId(),
    paymentDate: '',
    amountIdr: '',
    method: 'TRANSFER_BANK' as Payment['method'],
    cashAccountId: '',
    notes: '',
  });

  const custById = new Map((customers ?? []).map((c) => [c.id, c]));
  const openInvoices = (invoices ?? [])
    .map((inv) => ({
      invoice: inv,
      outstanding: calculateOutstandingReceivable(inv),
      due:inv.dpDueDate&&inv.paidAmountIdr<(inv.dpRequiredIdr??0)?inv.dpDueDate:inv.dueDate,
      aging: classifyReceivableAging(inv.dpDueDate&&inv.paidAmountIdr<(inv.dpRequiredIdr??0)?inv.dpDueDate:inv.dueDate, today),
    }))
    .filter((x) => x.outstanding > 0)
    .sort((a, b) => a.due.localeCompare(b.due));

  const manage = can('receivables.manage');
  const [sending, setSending] = useState<Invoice | null>(null);
  const [shaping, setShaping] = useState<Invoice | null>(null);
  const openPay = (invoice: Invoice) => {
    setSelectedInv(invoice);
    setPayForm({ requestId: generateId(), paymentDate: today, amountIdr: '', method: 'TRANSFER_BANK', cashAccountId: '', notes: '' });
    setError('');
  };
  const pdf = async (invoice: Invoice) => {
    try {
      await printInvoice({ invoice, customer: custById.get(invoice.customerId), orders: await db.salesOrders.toArray(), event: invoice.trainingEventId ? await db.trainingEvents.get(invoice.trainingEventId) : undefined });
    } catch (e) { notify(e instanceof Error ? e.message : 'Gagal membuat PDF.', 'error'); }
  };
  const remind = (invoice: Invoice, outstanding: number, due: string) => {
    const customer = custById.get(invoice.customerId);
    const link = whatsAppLink(customer?.phone, [
      `Halo ${customer?.contactPerson || customer?.name || ''}, kami dari Pagi Farm.`,
      `Invoice ${invoice.invoiceNumber} masih memiliki sisa tagihan ${formatCurrency(outstanding)}, ${due < today ? 'jatuh tempo sejak' : 'jatuh tempo'} ${formatDateShort(due)}.`,
      'Pembayaran bisa ditransfer ke:', ...invoicePaymentLines(settings?.invoiceProfile ?? INVOICE_PAYMENT), 'Terima kasih.',
    ].join('\n'));
    if (!link) { notify('Nomor WhatsApp pelanggan belum diisi atau tidak valid. Lengkapi di menu Pelanggan.', 'error'); return; }
    window.open(link, '_blank', 'noopener,noreferrer');
  };
  type OpenRow = (typeof openInvoices)[number];
  const [period, setPeriod] = useState<DateRange>(ALL_DATES);
  const [lateOnly, setLateOnly] = useState(false);
  const isLate = (x: OpenRow) => x.aging !== 'BELUM_JATUH_TEMPO';
  const dated = openInvoices.filter((x) => inDateRange(x.due, period));
  const billTools = useRowTools<OpenRow>({
    name: 'Tagihan', period: { value: period, onChange: setPeriod }, future: true, rows: lateOnly ? dated.filter(isLate) : dated, id: (x) => x.invoice.id, label: (x) => x.invoice.invoiceNumber, editable: () => false,
    actions: (x) => [
      ...(manage ? [{ label: 'Catat pembayaran', icon: <Wallet size={16} />, run: () => openPay(x.invoice) }] : []),
      { label: 'Unduh invoice (PDF)', icon: <FileDown size={16} />, run: () => void pdf(x.invoice) },
      { label: 'Atur isi invoice, unduh Word', icon: <Pencil size={16} />, run: () => setShaping(x.invoice) },
      { label: 'Kirim invoice ke WhatsApp', icon: <Send size={16} />, run: () => setSending(x.invoice) },
      ...(manage ? [{ label: 'Ingatkan lewat WhatsApp', icon: <MessageCircle size={16} />, run: () => remind(x.invoice, x.outstanding, x.due) }] : []),
    ],
    remove: manage ? {
      verb: 'Batalkan',
      note: 'Tagihan dibatalkan beserta pesanannya. Untuk invoice gabungan, invoice asalnya aktif kembali. Riwayat tetap tersimpan.',
      blocked: ({ invoice: i }) => i.paidAmountIdr || i.creditAmountIdr ? 'Sudah ada pembayaran. Batalkan pembayarannya di Riwayat Pembayaran dahulu.'
        : i.trainingEventId ? 'Tagihan pelatihan dibatalkan lewat booking di menu Pelatihan.'
        : !can('sales.manage') ? 'Perlu akses pengelolaan penjualan.' : undefined,
      run: async ({ invoice: i }, reason) => {
        if (i.salesOrderIds?.length) return splitInvoiceGroupTx({ id: i.id, expectedUpdatedAt: i.updatedAt, reason }, currentUser);
        const order = await db.salesOrders.get(i.salesOrderId);
        if (!order) throw Error('Pesanan sumber tidak ditemukan.');
        return cancelSaleDraftTx({ id: order.id, expectedUpdatedAt: order.updatedAt, reason }, currentUser);
      },
    } : undefined,
  });
  const paymentRows = (payments ?? []).slice().sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  const paymentTools = useRowTools<Payment>({
    name: 'Riwayat pembayaran', date:p=>p.paymentDate, rows: paymentRows, id: (p) => p.id, label: (p) => p.paymentCode,
    remove: manage && can('finance.manage') ? {
      verb: 'Batalkan', note: 'Sisa piutang bertambah kembali dan kas dikoreksi dengan transaksi pembalik. Catatan aslinya tetap tersimpan.',
      blocked: (p) => p.reversedAt ? 'Sudah dibatalkan.' : undefined,
      run: (p, reason) => reverseCustomerPaymentTx(p.id, reason, currentUser),
    } : undefined,
  });

  const [params, setParams] = useSearchParams();
  // Hasil pencarian invoice bisa berupa invoice lunas, jadi dibuka di daftar yang memuat semuanya.
  const tab = (['tagihan', 'invoice', 'pembayaran'] as const).find((k) => k === params.get('bagian')) ?? (params.get('cari') ? 'invoice' : 'tagihan');
  const openTab = (k: 'tagihan' | 'invoice' | 'pembayaran') => setParams({ bagian: k }, { replace: true });
  const payId = params.get('bayar');
  const toPay = payId && manage ? invoices?.find((i) => i.id === payId) : undefined;
  useEffect(() => {
    if (!payId || !invoices) return;
    if (toPay && calculateOutstandingReceivable(toPay) > 0) openPay(toPay);
    const next = new URLSearchParams(params); next.delete('bayar'); setParams(next, { replace: true });
  }, [payId, invoices]); // eslint-disable-line react-hooks/exhaustive-deps -- tautan bayar dipakai sekali

  if (!can('receivables.view')) return <AccessDenied moduleName="Piutang" />;
  if (!invoices || !customers || !accounts || !payments) return <LoadingState />;

  const totalOutstanding = dated.reduce((s, x) => s + x.outstanding, 0);
  const totalOverdue = dated.filter(isLate).reduce((s, x) => s + x.outstanding, 0);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInv||busy) return;
    setBusy(true);setError('');
    try {
      await recordCustomerPaymentTx(
        {
          invoiceId: selectedInv.id,
          paymentDate: payForm.paymentDate,
          amountIdr: Number(payForm.amountIdr),
          method: payForm.method,
          cashAccountId: "",
          notes: payForm.notes,idempotencyKey:payForm.requestId,
        },
        currentUser
      );
      notify('Pembayaran tersimpan. Sisa piutang dan kas sudah diperbarui.');
      setSelectedInv(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }finally{setBusy(false);}
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Piutang & Penagihan"
        subtitle="Klik kanan, atau tekan titik tiga di HP, untuk mencatat pembayaran serta mengunduh atau mengirim invoice."
      />

      <div className="grid grid-cols-2 gap-3">
        <KpiCard label="Belum dibayar" value={formatCurrency(totalOutstanding)} sublabel={dated.length + ' faktur'} tone={totalOutstanding > 0 ? 'warning' : 'success'} />
        <KpiCard label="Lewat jatuh tempo" value={formatCurrency(totalOverdue)} sublabel={dated.filter(isLate).length + ' faktur'} tone={totalOverdue > 0 ? 'danger' : 'success'} active={lateOnly} onClick={() => setLateOnly(!lateOnly)} />
      </div>

      <Tabs label="Bagian piutang" value={tab} onChange={openTab} options={[{ k: 'tagihan', l: 'Belum lunas' }, { k: 'invoice', l: 'Semua invoice' }, { k: 'pembayaran', l: 'Riwayat pembayaran' }]} />

      {tab === 'tagihan' && <Card padding="none" className="overflow-x-auto">
        {billTools.bar}{billTools.cards(({ invoice: i, outstanding, aging, due }) => ({ title: custById.get(i.customerId)?.name ?? i.invoiceNumber, amount: formatCurrency(outstanding), detail: `${i.invoiceNumber} · jatuh tempo ${formatDateShort(due)}`, badges: <Badge tone={aging === 'BELUM_JATUH_TEMPO' ? 'info' : 'danger'}>{AGING_BUCKET_LABELS[aging]}</Badge>, action: manage && <Button size="sm" variant="outline" onClick={() => openPay(i)}>Catat pembayaran</Button> }))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{billTools.head}
              <th className="text-left px-4 py-3 font-medium">No. Faktur</th>
              <th className="text-left px-4 py-3 font-medium">Pelanggan</th>
              <th className="text-left px-4 py-3 font-medium">Jatuh Tempo</th>
              <th className="text-right px-4 py-3 font-medium">Tagihan</th>
              <th className="text-right px-4 py-3 font-medium">Dibayar</th>
              <th className="text-right px-4 py-3 font-medium">Sisa Piutang</th>
              <th className="text-left px-4 py-3 font-medium">Umur Piutang</th>
              {billTools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {openInvoices.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-ink-muted">
                  Seluruh faktur telah lunas.
                </td>
              </tr>
            ) : (
              billTools.view.map((x) => { const { invoice, outstanding, aging, due } = x; return (
                <tr key={invoice.id} {...billTools.rowProps(x)}>{billTools.cell(x)}
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold">{invoice.invoiceNumber}</td>
                  <td className="px-4 py-2.5">{custById.get(invoice.customerId)?.name ?? '—'}</td>
                  <td className="px-4 py-2.5">{formatDateShort(due)}{invoice.dpDueDate===due&&invoice.paidAmountIdr<(invoice.dpRequiredIdr??0)&&<div className="text-xs">DP {formatCurrency((invoice.dpRequiredIdr??0)-invoice.paidAmountIdr)}</div>}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(invoice.originalAmountIdr)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(invoice.paidAmountIdr)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-status-danger">{formatCurrency(outstanding)}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={aging === 'BELUM_JATUH_TEMPO' ? 'info' : 'danger'}>
                      {AGING_BUCKET_LABELS[aging]}
                    </Badge>
                  </td>
                  {billTools.menuCell(x)}
                </tr>
              ); })
            )}
          </tbody>
        </table>
      </Card>}

      {tab === 'invoice' && <InvoiceTools/>}
      {tab === 'pembayaran' && <Card padding="none" className="overflow-x-auto">{paymentTools.bar}{paymentTools.cards(p=>{const i=invoices.find(x=>x.id===p.invoiceId);return {title:custById.get(i?.customerId??'')?.name??p.paymentCode,amount:formatCurrency(p.amountIdr),detail:(i?.invoiceNumber??'—')+' · '+formatDateShort(p.paymentDate),badges:p.reversedAt&&<Badge tone="warning">Dibatalkan</Badge>};})}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{paymentTools.head}{['Kode','Faktur','Tanggal','Nominal','Status'].map(x=><th key={x} className="px-4 py-3 text-left">{x}</th>)}{paymentTools.menuHead}</tr></thead><tbody className="divide-y divide-line">{paymentTools.view.map(p=><tr key={p.id} {...paymentTools.rowProps(p)}>{paymentTools.cell(p)}
      <td className="px-4 py-3">{p.paymentCode}</td><td className="px-4 py-3">{invoices.find(i=>i.id===p.invoiceId)?.invoiceNumber??'—'}</td><td className="px-4 py-3">{formatDateShort(p.paymentDate)}</td><td className="px-4 py-3">{formatCurrency(p.amountIdr)}</td><td className="px-4 py-3"><Badge tone={p.reversedAt?'warning':'success'}>{p.reversedAt?'Dibatalkan':'Tercatat'}</Badge></td>{paymentTools.menuCell(p)}
      </tr>)}{!payments.length&&<tr><td colSpan={7} className="p-4 text-ink-secondary">Belum ada pembayaran.</td></tr>}</tbody></table></Card>}
      {billTools.overlay}{paymentTools.overlay}
      {shaping && <InvoiceEditorDialog invoice={shaping} customer={custById.get(shaping.customerId)} onClose={() => setShaping(null)} />}
      {sending && <SendInvoiceDialog invoice={sending} customer={custById.get(sending.customerId)} onClose={() => setSending(null)} />}
      <Modal open={Boolean(selectedInv)} onClose={() => {if(!busy)setSelectedInv(null);}} title={`Catat Pembayaran ${selectedInv?.invoiceNumber ?? ''}`}>
        {selectedInv && (
          <form onSubmit={handlePay} className="space-y-4">
            {error && <ErrorBanner message={error} />}
            <div className="p-3 rounded-input bg-canvas border border-line text-sm">
              Sisa piutang saat ini:{' '}
              <strong className="text-ink tabular-nums">
                {formatCurrency(calculateOutstandingReceivable(selectedInv))}
              </strong>
            </div>
            <div className="grid pf-pair grid-cols-2 gap-3">
              <Input label="Tanggal Bayar" type="date" max={today} min={selectedInv.invoiceDate} value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} required />
              <div><Input label="Nominal (Rp)" type="number" min="1" value={payForm.amountIdr} onChange={(e) => setPayForm({ ...payForm, amountIdr: e.target.value })} required /><button type="button" className="mt-1 min-h-[32px] text-xs font-medium text-forest underline" onClick={() => setPayForm({ ...payForm, amountIdr: String(calculateOutstandingReceivable(selectedInv)) })}>Isi sebesar sisa tagihan</button></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Metode Bayar"
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value as Payment['method'] })}
                options={[
                  { value: 'TRANSFER_BANK', label: 'Transfer Bank' },
                  { value: 'TUNAI', label: 'Tunai' },
                  { value: 'QRIS', label: 'QRIS' },
                  { value: 'EWALLET', label: 'E-Wallet' },
                ]}
              />
              <div className="p-2 text-sm bg-canvas rounded-input">Akun penerima otomatis: <strong>{resolveAccount(accounts,settings?.paymentMapping,payForm.method)?.name??'Belum diatur'}</strong></div>
            </div>
            <Input label="Catatan" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
            <div className="flex justify-end gap-2">
              <CancelButton onClick={() => setSelectedInv(null)}>Batal</CancelButton>
              <Button type="submit" disabled={busy||!resolveAccount(accounts,settings?.paymentMapping,payForm.method)}>Simpan Pembayaran</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ReceivablesPage;
