import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createPurchaseTx, createSupplier } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { PAYMENT_STATUS_LABELS } from '@/domain/constants';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const PurchasingPage: React.FC = () => {
  const { currentUser, notify, can, dataMode } = useApp();
  const purchases = useLiveQuery(() => db.purchases.toArray(), []);
  const suppliers = useLiveQuery(() => db.suppliers.toArray(), []);
  const items = useLiveQuery(() => db.inventoryItems.toArray(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [supplier, setSupplier] = useState({name:'', contactPerson:'', phone:'', address:''});
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [form, setForm] = useState({
    supplierId: '',
    itemId: '',
    purchaseDate: getJakartaToday(),
    quantity: '5',
    unitPriceIdr: '50000',
  });

  if (!purchases || !suppliers || !items) return <LoadingState />;

  const supById = new Map(suppliers.map((s) => [s.id, s]));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = items.find((i) => i.id === form.itemId);
    if (!item) return;
    const qty = Number(form.quantity);
    const price = Number(form.unitPriceIdr);
    const total = Math.round(qty * price);
    try { await createPurchaseTx(
      {
        supplierId: form.supplierId,
        purchaseDate: form.purchaseDate,
        receivedDate: form.purchaseDate,
        items: [
          {
            inventoryItemId: item.id,
            itemName: item.name,
            quantity: qty,
            unit: item.unit,
            unitPriceIdr: price,
            subtotalIdr: total,
          },
        ],
        discountIdr: 0,
        additionalCostIdr: 0,
        totalIdr: total,
        paymentStatus: 'BELUM_DIBAYAR',
        paidAmountIdr: 0,
        inventoryReceived: true,
      },
      currentUser
    );
    notify('Pembelian tercatat. Stok diperbarui satu kali; belum dibayar tidak memotong kas.');
    setModalOpen(false); } catch (err) { notify(err instanceof Error ? err.message : 'Pembelian gagal disimpan.', 'error'); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembelian & Pemasok"
        subtitle="Penerimaan barang menambah stok secara idempoten. Pembelian belum dibayar tidak dicatat sebagai arus kas keluar."
        actions={
          can('purchasing.manage') && <div className="flex flex-wrap gap-2">
          {dataMode === 'supabase' && <Button variant="outline" onClick={() => setSupplierOpen(true)}><Plus className="w-4 h-4" /> Pemasok</Button>}
          <Button disabled={!suppliers.length || !items.length} onClick={() => { setForm({ supplierId: suppliers[0]?.id ?? '', itemId: items[0]?.id ?? '', purchaseDate: getJakartaToday(), quantity: '5', unitPriceIdr: String(items[0]?.purchasePriceIdr || 50000) }); setModalOpen(true); }}>
            <Plus className="w-4 h-4" /> Catat Pembelian
          </Button></div>
        }
      />

      {!suppliers.length && <Card>Belum ada pemasok. Tambahkan pemasok sebelum mencatat pembelian.</Card>}
      <Modal open={supplierOpen} onClose={() => setSupplierOpen(false)} title="Tambah Pemasok">
        <form className="space-y-4" onSubmit={async e=>{e.preventDefault();setSavingSupplier(true);try {await createSupplier(supplier);notify('Pemasok ditambahkan.');setSupplierOpen(false);setSupplier({name:'',contactPerson:'',phone:'',address:''});} catch(err){notify(err instanceof Error?err.message:'Gagal menambahkan pemasok.','error');}finally{setSavingSupplier(false);}}}>
          <Input label="Nama pemasok" required value={supplier.name} onChange={e=>setSupplier({...supplier,name:e.target.value})}/>
          <Input label="Kontak" value={supplier.contactPerson} onChange={e=>setSupplier({...supplier,contactPerson:e.target.value})}/>
          <Input label="Telepon" value={supplier.phone} onChange={e=>setSupplier({...supplier,phone:e.target.value})}/>
          <Input label="Alamat" value={supplier.address} onChange={e=>setSupplier({...supplier,address:e.target.value})}/>
          <Button type="submit" disabled={savingSupplier}>Simpan Pemasok</Button>
        </form>
      </Modal>
      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Pemasok</th>
              <th className="text-left px-4 py-3 font-medium">Barang</th>
              <th className="text-right px-4 py-3 font-medium">Total</th>
              <th className="text-left px-4 py-3 font-medium">Status Bayar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {purchases.map((p) => (
              <tr key={p.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5 font-semibold">{p.purchaseCode}</td>
                <td className="px-4 py-2.5">{formatDateShort(p.purchaseDate)}</td>
                <td className="px-4 py-2.5">{supById.get(p.supplierId)?.name ?? '—'}</td>
                <td className="px-4 py-2.5 text-xs">{p.items.map((it) => `${it.itemName} (${it.quantity} ${it.unit})`).join(', ')}</td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatCurrency(p.totalIdr)}</td>
                <td className="px-4 py-2.5">
                  <Badge tone={p.paymentStatus === 'LUNAS' ? 'success' : 'warning'}>{PAYMENT_STATUS_LABELS[p.paymentStatus]}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Pembelian Baru">
        <form onSubmit={handleSave} className="space-y-4">
          <Select label="Pemasok" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
          <Select label="Item Barang" value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })} options={items.map((i) => ({ value: i.id, label: `${i.name} (${i.unit})` }))} />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Tanggal" type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} required />
            <Input label="Jumlah" type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
            <Input label="Harga Satuan (Rp)" type="number" min="0" value={form.unitPriceIdr} onChange={(e) => setForm({ ...form, unitPriceIdr: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Pembelian</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PurchasingPage;
