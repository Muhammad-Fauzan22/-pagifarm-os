import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { useApp } from '@/app/providers/AppContext';
import { CUSTOMER_CATEGORY_LABELS } from '@/domain/constants';
import { customerSchema } from '@/domain/validation';
import { generateCode, generateId } from '@/utils/id';
import type { CustomerCategory } from '@/types/entities';
import { AccessDenied, Badge, Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

export const CustomersPage: React.FC = () => {
  const { can, notify } = useApp();
  const customers = useLiveQuery(() => db.customers.toArray(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    businessName: '',
    category: 'RESTORAN' as CustomerCategory,
    contactPerson: '',
    phone: '',
    address: '',
    paymentTermsDays: '14',
  });

  if (!can('customers.view')) return <AccessDenied moduleName="Pelanggan" />;
  if (!customers) return <LoadingState />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = customerSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    if (isCloud) { try { await cloudCommand('createCustomer', [parsed.data]); notify('Pelanggan tersimpan.'); setModalOpen(false); } catch (e) { setError((e as Error).message); } return; }
    const count = await db.customers.count();
    const nowIso = new Date().toISOString();
    await db.customers.add({
      id: generateId(),
      customerCode: generateCode('PLG', count + 1),
      ...parsed.data,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    notify('Data pelanggan baru berhasil ditambahkan.');
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Pelanggan"
        subtitle="Daftar mitra retail, restoran, kafe, distributor, dan reseller."
        actions={
          can('customers.manage') && (
            <Button onClick={() => { setError(''); setModalOpen(true); }}>
              <Plus className="w-4 h-4" /> Tambah Pelanggan
            </Button>
          )
        }
      />

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Nama Pelanggan</th>
              <th className="text-left px-4 py-3 font-medium">Kategori</th>
              <th className="text-left px-4 py-3 font-medium">Kontak</th>
              <th className="text-left px-4 py-3 font-medium">Alamat</th>
              <th className="text-right px-4 py-3 font-medium">Termin (hari)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-canvas/70">
                <td className="px-4 py-2.5 font-mono text-xs">{c.customerCode}</td>
                <td className="px-4 py-2.5 font-semibold">{c.name}</td>
                <td className="px-4 py-2.5"><Badge tone="forest">{CUSTOMER_CATEGORY_LABELS[c.category]}</Badge></td>
                <td className="px-4 py-2.5 text-xs">{c.contactPerson ?? '—'} {c.phone ? `· ${c.phone}` : ''}</td>
                <td className="px-4 py-2.5 text-xs text-ink-secondary">{c.address ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{c.paymentTermsDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Pelanggan">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Input label="Nama Pelanggan" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Kategori"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as CustomerCategory })}
              options={(Object.keys(CUSTOMER_CATEGORY_LABELS) as CustomerCategory[]).map((k) => ({
                value: k,
                label: CUSTOMER_CATEGORY_LABELS[k],
              }))}
            />
            <Input label="Termin Bayar (hari)" type="number" min="0" value={form.paymentTermsDays} onChange={(e) => setForm({ ...form, paymentTermsDays: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Narahubung" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
            <Input label="Telepon" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <Input label="Alamat" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CustomersPage;
