import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createSalesOrderTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '@/domain/constants';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { AccessDenied, Badge, Button, Card, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const SalesPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const orders = useLiveQuery(() => db.salesOrders.toArray(), []);
  const customers = useLiveQuery(() => db.customers.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    customerId: '',
    cropVarietyId: '',
    orderDate: getJakartaToday(),
    deliveryDate: getJakartaToday(),
    quantityKg: '5',
    unitPriceIdr: '35000',
    deliveryFeeIdr: '0',
    discountIdr: '0',
  });

  if (!can('sales.view')) return <AccessDenied moduleName="Penjualan" />;
  if (!orders || !customers || !crops) return <LoadingState />;

  const custById = new Map(customers.map((c) => [c.id, c]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cust = custById.get(form.customerId);
    const crop = crops.find((c) => c.id === form.cropVarietyId);
    if (!cust || !crop) return;
    const qty = Number(form.quantityKg);
    const price = Number(form.unitPriceIdr);
    const { order, invoice } = await createSalesOrderTx(
      {
        customerId: cust.id,
        orderDate: form.orderDate,
        deliveryDate: form.deliveryDate,
        items: [
          {
            cropVarietyId: crop.id,
            productName: crop.varietyName,
            quantityKg: qty,
            unitPriceIdr: price,
            subtotalIdr: Math.round(qty * price),
          },
        ],
        discountIdr: Number(form.discountIdr),
        deliveryFeeIdr: Number(form.deliveryFeeIdr),
        paymentTermsDays: cust.paymentTermsDays,
      },
      currentUser
    );
    notify(`Pesanan ${order.orderCode} & faktur ${invoice.invoiceNumber} dibuat. Belum masuk kas sampai dibayar.`);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Penjualan"
        subtitle="Pesanan penjualan menerbitkan faktur piutang otomatis. Kas masuk baru dicatat saat pembayaran diterima."
        actions={
          can('sales.manage') && (
            <Button
              onClick={() => {
                setForm({
                  customerId: customers[0]?.id ?? '',
                  cropVarietyId: crops[0]?.id ?? '',
                  orderDate: getJakartaToday(),
                  deliveryDate: getJakartaToday(),
                  quantityKg: '5',
                  unitPriceIdr: '35000',
                  deliveryFeeIdr: '0',
                  discountIdr: '0',
                });
                setModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4" /> Buat Pesanan
            </Button>
          )
        }
      />

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Pelanggan</th>
              <th className="text-left px-4 py-3 font-medium">Produk</th>
              <th className="text-right px-4 py-3 font-medium">Total</th>
              <th className="text-left px-4 py-3 font-medium">Status Pesanan</th>
              <th className="text-left px-4 py-3 font-medium">Status Bayar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {orders
              .slice()
              .sort((a, b) => b.orderDate.localeCompare(a.orderDate))
              .map((o) => (
                <tr key={o.id} className="hover:bg-canvas/70">
                  <td className="px-4 py-2.5 font-semibold">{o.orderCode}</td>
                  <td className="px-4 py-2.5">{formatDateShort(o.orderDate)}</td>
                  <td className="px-4 py-2.5">{custById.get(o.customerId)?.name ?? '—'}</td>
                  <td className="px-4 py-2.5 text-xs">{o.items.map((it) => `${it.productName} (${it.quantityKg} kg)`).join(', ')}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatCurrency(o.totalIdr)}</td>
                  <td className="px-4 py-2.5"><Badge tone="info">{ORDER_STATUS_LABELS[o.orderStatus]}</Badge></td>
                  <td className="px-4 py-2.5">
                    <Badge tone={o.paymentStatus === 'LUNAS' ? 'success' : o.paymentStatus === 'JATUH_TEMPO' ? 'danger' : 'warning'}>
                      {PAYMENT_STATUS_LABELS[o.paymentStatus]}
                    </Badge>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Pesanan Penjualan">
        <form onSubmit={handleSave} className="space-y-4">
          <Select label="Pelanggan" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} options={customers.map((c) => ({ value: c.id, label: c.name }))} />
          <Select label="Produk" value={form.cropVarietyId} onChange={(e) => setForm({ ...form, cropVarietyId: e.target.value })} options={crops.map((c) => ({ value: c.id, label: c.varietyName }))} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal Pesan" type="date" value={form.orderDate} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} required />
            <Input label="Tanggal Kirim" type="date" value={form.deliveryDate} onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Qty (kg)" type="number" step="0.1" min="0.1" value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: e.target.value })} required />
            <Input label="Harga/kg (Rp)" type="number" min="0" value={form.unitPriceIdr} onChange={(e) => setForm({ ...form, unitPriceIdr: e.target.value })} required />
            <Input label="Diskon (Rp)" type="number" min="0" value={form.discountIdr} onChange={(e) => setForm({ ...form, discountIdr: e.target.value })} />
            <Input label="Ongkir (Rp)" type="number" min="0" value={form.deliveryFeeIdr} onChange={(e) => setForm({ ...form, deliveryFeeIdr: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Pesanan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default SalesPage;
