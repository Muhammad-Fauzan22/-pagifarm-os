import {Trash2} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import {InvoiceTools} from './InvoiceTools';
import {resolveAccount} from '@/domain/commercialWorkflow';
import { selectableRow } from '@/components/ui/selectableRow';
import React, { useState } from 'react';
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
import { AccessDenied, Badge, Button, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const ReceivablesPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const today = getJakartaToday();
  const navigate=useNavigate();
  const invoices = useLiveQuery(() => db.invoices.toArray(), []);
  const payments=useLiveQuery(()=>db.payments.toArray(),[]);
  const [busy,setBusy]=useState(false);
  const [reverse,setReverse]=useState<Payment|null>(null),[reason,setReason]=useState('');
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

  if (!can('receivables.view')) return <AccessDenied moduleName="Piutang" />;
  if (!invoices || !customers || !accounts || !payments) return <LoadingState />;

  const custById = new Map(customers.map((c) => [c.id, c]));
  const openInvoices = invoices
    .map((inv) => ({
      invoice: inv,
      outstanding: calculateOutstandingReceivable(inv),
      due:inv.dpDueDate&&inv.paidAmountIdr<(inv.dpRequiredIdr??0)?inv.dpDueDate:inv.dueDate,
      aging: classifyReceivableAging(inv.dpDueDate&&inv.paidAmountIdr<(inv.dpRequiredIdr??0)?inv.dpDueDate:inv.dueDate, today),
    }))
    .filter((x) => x.outstanding > 0)
    .sort((a, b) => a.due.localeCompare(b.due));

  const totalOutstanding = openInvoices.reduce((s, x) => s + x.outstanding, 0);
  const totalOverdue = openInvoices
    .filter((x) => x.aging !== 'BELUM_JATUH_TEMPO')
    .reduce((s, x) => s + x.outstanding, 0);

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
      notify('Pembayaran tercatat. Sisa piutang dan buku kas diperbarui satu kali.');
      setSelectedInv(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }finally{setBusy(false);}
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Piutang & Penagihan"
        subtitle="Pantau umur piutang dan catat pembayaran sebagian atau penuh tanpa risiko duplikasi."
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <KpiCard label="Total Piutang Belum Tertagih" value={formatCurrency(totalOutstanding)} tone={totalOutstanding > 0 ? 'warning' : 'success'} />
        <KpiCard label="Total Jatuh Tempo" value={formatCurrency(totalOverdue)} tone={totalOverdue > 0 ? 'danger' : 'success'} />
        <KpiCard label="Jumlah Faktur Aktif" value={`${openInvoices.length} faktur`} />
      </div>

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">No. Faktur</th>
              <th className="text-left px-4 py-3 font-medium">Pelanggan</th>
              <th className="text-left px-4 py-3 font-medium">Jatuh Tempo</th>
              <th className="text-right px-4 py-3 font-medium">Tagihan</th>
              <th className="text-right px-4 py-3 font-medium">Dibayar</th>
              <th className="text-right px-4 py-3 font-medium">Sisa Piutang</th>
              <th className="text-left px-4 py-3 font-medium">Umur Piutang</th>
              {can('receivables.manage') && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {openInvoices.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-ink-muted">
                  Seluruh faktur telah lunas.
                </td>
              </tr>
            ) : (
              openInvoices.map(({ invoice, outstanding, aging,due }) => (
                <tr key={invoice.id} {...selectableRow("Catat bayar "+invoice.invoiceNumber,()=>{setSelectedInv(invoice);setPayForm({requestId:generateId(),paymentDate:"",amountIdr:"",method:"TRANSFER_BANK",cashAccountId:"",notes:""});setError('');},can("receivables.manage"))}>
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
                  {can('receivables.manage') && (
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedInv(invoice);
                          setPayForm({
                            requestId:generateId(),paymentDate: "",
                            amountIdr: "",
                            method: 'TRANSFER_BANK',
                            cashAccountId: '',
                            notes: '',
                          });
                          setError('');
                        }}
                      >
                        Catat Bayar
                      </Button><Button variant="ghost" size="sm" onClick={async()=>{if(invoice.paidAmountIdr||invoice.creditAmountIdr){notify("Balikkan pembayaran atau kredit tercatat dahulu.","error");return;}if(invoice.trainingEventId){if(can("training.manage"))navigate("/pelatihan");else notify("Pembatalan dilakukan oleh pengelola booking.","error");return;}if(!can("sales.manage")){notify("Akses pengelolaan penjualan diperlukan.","error");return;}const reason=window.prompt("Alasan pembatalan tagihan (minimal 5 karakter):");if(!reason||!window.confirm(invoice.salesOrderIds?.length?"Pisahkan faktur gabungan dan aktifkan kembali faktur asal?":"Batalkan tagihan beserta pesanan sumber?"))return;try{if(invoice.salesOrderIds?.length)await splitInvoiceGroupTx({id:invoice.id,expectedUpdatedAt:invoice.updatedAt,reason},currentUser);else{const order=await db.salesOrders.get(invoice.salesOrderId);if(!order)throw Error("Pesanan sumber tidak ditemukan.");await cancelSaleDraftTx({id:order.id,expectedUpdatedAt:order.updatedAt,reason},currentUser);}notify("Tagihan dibatalkan.");}catch(e){notify((e as Error).message,"error");}}}><Trash2 size={16}/> Hapus / batal</Button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <InvoiceTools/>
      <Card padding="none" className="overflow-x-auto"><div className="p-4 font-semibold">Riwayat Pembayaran Aktual</div><table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{['Kode','Faktur','Tanggal','Nominal','Status','Aksi'].map(x=><th key={x} className="px-4 py-3 text-left">{x}</th>)}</tr></thead><tbody className="divide-y divide-line">{payments.slice().sort((a,b)=>b.paymentDate.localeCompare(a.paymentDate)).map(p=><tr key={p.id}>
      <td className="px-4 py-3">{p.paymentCode}</td><td className="px-4 py-3">{invoices.find(i=>i.id===p.invoiceId)?.invoiceNumber??'—'}</td><td className="px-4 py-3">{formatDateShort(p.paymentDate)}</td><td className="px-4 py-3">{formatCurrency(p.amountIdr)}</td><td className="px-4 py-3"><Badge tone={p.reversedAt?'warning':'success'}>{p.reversedAt?'Dibalikkan':'Tercatat'}</Badge></td><td className="px-4 py-3">{!p.reversedAt&&can('finance.manage')&&can('receivables.manage')&&<Button variant="outline" onClick={()=>{setReverse(p);setReason('');setError('');}}><Trash2 size={16}/> Hapus / balikkan</Button>}</td>
      </tr>)}{!payments.length&&<tr><td colSpan={6} className="p-4 text-ink-secondary">Belum ada pembayaran.</td></tr>}</tbody></table></Card>
      <Modal open={!!reverse} onClose={()=>{if(!busy)setReverse(null);}} title="Balikkan Pembayaran Pelanggan">{reverse&&<form className="space-y-4" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{await reverseCustomerPaymentTx(reverse.id,reason,currentUser);notify('Pembayaran dibalikkan; piutang dipulihkan dan kas dikoreksi.');setReverse(null);}catch(err){setError(err instanceof Error?err.message:'Gagal membalikkan pembayaran.');}finally{setBusy(false);}}}>
      {error&&<ErrorBanner message={error}/>}<p className="text-sm">Pembalikan {reverse.paymentCode} sebesar {formatCurrency(reverse.amountIdr)} akan menambah kembali sisa piutang, dengan jurnal pembalik kas. Transaksi asli tetap tersimpan.</p><Input label="Alasan" minLength={5} maxLength={500} required disabled={busy} value={reason} onChange={e=>setReason(e.target.value)}/><Button variant="danger" type="submit" disabled={busy}>Konfirmasi Pembalikan</Button>
      </form>}</Modal>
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
            <div className="grid grid-cols-2 gap-3">
              <Input label="Tanggal Bayar Aktual" type="date" max={today} min={selectedInv.invoiceDate} value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} required />
              <Input label="Nominal (Rp)" type="number" min="1" value={payForm.amountIdr} onChange={(e) => setPayForm({ ...payForm, amountIdr: e.target.value })} required />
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
              <Button variant="outline" onClick={() => setSelectedInv(null)}>Batal</Button>
              <Button type="submit" disabled={busy||!resolveAccount(accounts,settings?.paymentMapping,payForm.method)}>Simpan Pembayaran</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ReceivablesPage;
