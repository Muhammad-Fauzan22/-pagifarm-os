import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeftRight, Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { recordInventoryMovementTx, createInventoryItem } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { INVENTORY_CATEGORY_LABELS } from '@/domain/constants';
import { formatNumber, getJakartaToday } from '@/utils/format';
import { Badge, Button, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const InventoryPage: React.FC = () => {
  const { currentUser, can, notify, dataMode } = useApp();
  const items = useLiveQuery(() => db.inventoryItems.toArray(), []);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [itemOpen, setItemOpen] = useState(false);
  const [newItem, setNewItem] = useState({sku:'',name:'',category:'BENIH',unit:'pcs',minStock:'0',storageLocation:''});
  const [savingItem, setSavingItem] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    itemId: '',
    movementDate: getJakartaToday(),
    direction: 'OUT' as 'IN' | 'OUT',
    quantity: '1',
    notes: '',
  });

  if (!items) return <LoadingState />;

  const filtered = items.filter((i) =>
    `${i.sku} ${i.name} ${i.category}`.toLowerCase().includes(search.toLowerCase())
  );
  const lowStockCount = items.filter((i) => i.isActive && i.currentStock <= i.minStock).length;

  const handleMove = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await recordInventoryMovementTx(
        {
          itemId: form.itemId,
          movementDate: form.movementDate,
          direction: form.direction,
          type: form.direction === 'IN' ? 'STOCK_ADJUSTMENT' : 'OPERATIONAL_USE',
          quantity: Number(form.quantity),
          notes: form.notes,
        },
        currentUser
      );
      notify('Pergerakan stok berhasil dicatat.');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat pergerakan stok.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Persediaan & Gudang"
        subtitle="Buku besar stok masuk/keluar dengan pencegahan saldo negatif dan peringatan stok minimum."
        actions={
          can('inventory.manage') && (<div className="flex flex-wrap gap-2">
            {dataMode === 'supabase' && <Button variant="outline" onClick={() => setItemOpen(true)}><Plus className="w-4 h-4" /> Barang</Button>}
            <Button onClick={() => { setForm({ itemId: items[0]?.id ?? '', movementDate: getJakartaToday(), direction: 'OUT', quantity: '1', notes: '' }); setError(''); setModalOpen(true); }}>
              <ArrowLeftRight className="w-4 h-4" /> Catat Mutasi Stok
            </Button></div>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <KpiCard label="Total SKU Aktif" value={formatNumber(items.filter((i) => i.isActive).length)} />
        <KpiCard label="Stok Di Bawah Minimum" value={formatNumber(lowStockCount)} tone={lowStockCount > 0 ? 'warning' : 'success'} />
        <KpiCard label="Satuan Beragam" value="Tidak diagregasi" sublabel="Saldo dipantau per item & satuan" />
      </div>

      <Card padding="none">
        <div className="p-4 border-b border-line">
          <div className="max-w-xs">
            <Input placeholder="Cari SKU atau nama barang..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
              <tr>
                <th className="text-left px-4 py-3 font-medium">SKU</th>
                <th className="text-left px-4 py-3 font-medium">Nama Item</th>
                <th className="text-left px-4 py-3 font-medium">Kategori</th>
                <th className="text-right px-4 py-3 font-medium">Saldo Saat Ini</th>
                <th className="text-right px-4 py-3 font-medium">Minimum</th>
                <th className="text-left px-4 py-3 font-medium">Lokasi</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((item) => {
                const isLow = item.currentStock <= item.minStock;
                return (
                  <tr key={item.id} className="hover:bg-canvas/70">
                    <td className="px-4 py-2.5 font-mono text-xs">{item.sku}</td>
                    <td className="px-4 py-2.5 font-medium">{item.name}</td>
                    <td className="px-4 py-2.5 text-xs text-ink-secondary">{INVENTORY_CATEGORY_LABELS[item.category]}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                      {formatNumber(item.currentStock, item.unit === 'kg' ? 1 : 0)} {item.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">
                      {formatNumber(item.minStock)} {item.unit}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{item.storageLocation}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={isLow ? 'warning' : 'success'}>{isLow ? 'Stok Rendah' : 'Aman'}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={itemOpen} onClose={() => setItemOpen(false)} title="Tambah Barang">
        <form className="space-y-4" onSubmit={async e=>{e.preventDefault();setSavingItem(true);try {await createInventoryItem({...newItem,minStock:Number(newItem.minStock)});notify('Barang ditambahkan.');setItemOpen(false);setNewItem({sku:'',name:'',category:'BENIH',unit:'pcs',minStock:'0',storageLocation:''});}catch(err){notify(err instanceof Error?err.message:'Gagal menambahkan barang.','error');}finally{setSavingItem(false);}}}>
          <Input label="SKU" required value={newItem.sku} onChange={e=>setNewItem({...newItem,sku:e.target.value})}/>
          <Input label="Nama barang" required value={newItem.name} onChange={e=>setNewItem({...newItem,name:e.target.value})}/>
          <Select label="Kategori" value={newItem.category} onChange={e=>setNewItem({...newItem,category:e.target.value})} options={Object.entries(INVENTORY_CATEGORY_LABELS).map(([value,label])=>({value,label}))}/>
          <Select label="Satuan" value={newItem.unit} onChange={e=>setNewItem({...newItem,unit:e.target.value})} options={['gram','kg','ml','liter','pcs','pack','lembar','botol'].map(value=>({value,label:value}))}/>
          <Input type="number" min="0" step="any" label="Stok minimum" required value={newItem.minStock} onChange={e=>setNewItem({...newItem,minStock:e.target.value})}/>
          <Input label="Lokasi penyimpanan" value={newItem.storageLocation} onChange={e=>setNewItem({...newItem,storageLocation:e.target.value})}/>
          <Button type="submit" disabled={savingItem}>Simpan Barang</Button>
        </form>
      </Modal>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Mutasi Stok">
        <form onSubmit={handleMove} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Select
            label="Pilih Item"
            value={form.itemId}
            onChange={(e) => setForm({ ...form, itemId: e.target.value })}
            options={items.map((i) => ({ value: i.id, label: `${i.name} (saldo ${i.currentStock} ${i.unit})` }))}
          />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Tanggal" type="date" value={form.movementDate} onChange={(e) => setForm({ ...form, movementDate: e.target.value })} required />
            <Select
              label="Arah"
              value={form.direction}
              onChange={(e) => setForm({ ...form, direction: e.target.value as 'IN' | 'OUT' })}
              options={[
                { value: 'OUT', label: 'Keluar (Pakai)' },
                { value: 'IN', label: 'Masuk (Tambah)' },
              ]}
            />
            <Input label="Jumlah" type="number" step="0.1" min="0.1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
          </div>
          <Input label="Catatan" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Mutasi</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default InventoryPage;
