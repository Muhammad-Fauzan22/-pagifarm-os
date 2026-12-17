import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { recordCustomerPaymentTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import {
  AGING_BUCKET_LABELS,
  calculateOutstandingReceivable,
  classifyReceivableAging,
} from '@/domain/calculations';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import type { Invoice, Payment } from '@/types/entities';
import { AccessDenied, Badge, Button, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const ReceivablesPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const today = getJakartaToday();
  const invoices = useLiveQuery(() => db.invoices.toArray(), []);
  const customers = useLiveQuery(() => db.customers.toArray(), []);
  const accounts = useLiveQuery(() => db.financialAccounts.toArray(), []);

  const [selectedInv, setSelectedInv] = useState<Invoice | null>(null);
  const [error, setError] = useState('');
  const [payForm, setPayForm] = useState({
    paymentDate: today,
    amountIdr: '',
    method: 'TRANSFER_BANK' as Payment['method'],
    cashAccountId: 'acc-bank',
    notes: '',
  });

  if (!can('receivables.view')) return <AccessDenied moduleName="Piutang" />;
  if (!invoices || !customers || !accounts) return <LoadingState />;

  const custById = new Map(customers.map((c) => [c.id, c]));
  const openInvoices = invoices
    .map((inv) => ({
      invoice: inv,
      outstanding: calculateOutstandingReceivable(inv),
      aging: classifyReceivableAging(inv.dueDate, today),
    }))
    .filter((x) => x.outstanding > 0)
    .sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate));

  const totalOutstanding = openInvoices.reduce((s, x) => s + x.outstanding, 0);
  const totalOverdue = openInvoices
    .filter((x) => x.aging !== 'BELUM_JATUH_TEMPO')
    .reduce((s, x) => s + x.outstanding, 0);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInv) return;
    setError('');
    try {
      await recordCustomerPaymentTx(
        {
          invoiceId: selectedInv.id,
          paymentDate: payForm.paymentDate,
          amountIdr: Number(payForm.amountIdr),
          method: payForm.method,
          cashAccountId: payForm.cashAccountId,
          notes: payForm.notes,
        },
        currentUser
      );
      notify('Pembayaran tercatat. Sisa piutang dan buku kas diperbarui satu kali.');
      setSelectedInv(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    }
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
              openInvoices.map(({ invoice, outstanding, aging }) => (
                <tr key={invoice.id} className="hover:bg-canvas/70">
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold">{invoice.invoiceNumber}</td>
                  <td className="px-4 py-2.5">{custById.get(invoice.customerId)?.name ?? '—'}</td>
                  <td className="px-4 py-2.5">{formatDateShort(invoice.dueDate)}</td>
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
                            paymentDate: today,
                            amountIdr: String(outstanding),
                            method: 'TRANSFER_BANK',
                            cashAccountId: accounts[1]?.id ?? accounts[0]?.id ?? 'acc-bank',
                            notes: '',
                          });
                          setError('');
                        }}
                      >
                        Catat Bayar
                      </Button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>

      <Modal open={Boolean(selectedInv)} onClose={() => setSelectedInv(null)} title={`Catat Pembayaran ${selectedInv?.invoiceNumber ?? ''}`}>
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
              <Input label="Tanggal Bayar" type="date" value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} required />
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
              <Select
                label="Akun Kas Tujuan"
                value={payForm.cashAccountId}
                onChange={(e) => setPayForm({ ...payForm, cashAccountId: e.target.value })}
                options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              />
            </div>
            <Input label="Catatan" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSelectedInv(null)}>Batal</Button>
              <Button type="submit">Simpan Pembayaran</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ReceivablesPage;
