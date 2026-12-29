import { MissingData } from '@/components/ui/MissingData';
import { supplierProduceReady } from '@/app/serverReady';
import { receiptUsableGrams } from '@/domain/supplierReceipts';
import { SupplierReceipts, SupplierReceiptForm } from './SupplierReceipts';
import { packStock, type PackStock } from '@/domain/packStock';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import { editOperationalRowTx } from '@/repositories/local/store';
import { mayEditOperational } from '@/domain/operationalRows';
import { OperationalRowEditor } from '@/features/operational/OperationalRowEditor';
import type { OperationalRow } from '@/domain/operationalRows';
import type { PackingBatch, SupplierReceipt } from '@/types/entities';
import { useRowTools } from '@/components/ui/useRowTools';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PackagePlus, Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createPackingBatchTx, removeOperationalRowTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { PACKAGING_SIZES_GRAMS } from '@/domain/constants';
import { formatDateShort, formatKg, formatNumber, getJakartaToday } from '@/utils/format';
import { Badge, Button,CancelButton, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select} from '@/components/ui';

export const PackingPage: React.FC = () => {
  const { currentUser, notify, can } = useApp();
  const batches = useLiveQuery(() => db.packingBatches.toArray(), []);
  const harvests = useLiveQuery(() => db.harvestRecords.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);

  const receipts = useLiveQuery(() => db.supplierReceipts.toArray(), []);
  const suppliers = useLiveQuery(() => db.suppliers.toArray(), []);
  const orders = useLiveQuery(() => db.salesOrders.toArray(), []);

  const [editing,setEditing]=useState<OperationalRow|null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    origin: 'panen' as 'panen' | 'pemasok',
    harvestRecordId: '',
    supplierReceiptId: '',
    packingDate: getJakartaToday(),
    packSizeGrams: '250',
    packCount: '20',
    lossWeightGrams: '0',
  });

  const rows = (batches ?? []).slice().sort((a, b) => b.packingDate.localeCompare(a.packingDate) || b.createdAt.localeCompare(a.createdAt));
  const saveCell = async (b: PackingBatch, patch: Partial<{ packSizeGrams: number; packCount: number; lossWeightGrams: number }>) => {
    await editOperationalRowTx({ kind: 'packing', id: b.id, expectedUpdatedAt: b.updatedAt ?? b.createdAt, reason: CELL_EDIT_REASON, fields: { notes: b.notes ?? '', responsibleId: b.responsibleId, quantity: { packSizeGrams: b.packSizeGrams, packCount: b.packCount, lossWeightGrams: b.lossWeightGrams, ...patch } } }, currentUser);
  };
  const saveNotes = async (b: PackingBatch, notes: string) => { await editOperationalRowTx({ kind: 'packing', id: b.id, expectedUpdatedAt: b.updatedAt ?? b.createdAt, reason: CELL_EDIT_REASON, fields: { notes, responsibleId: b.responsibleId, quantity: null } }, currentUser); };
  // Panen yang masih bersisa, terbaru di atas, dengan berat yang belum dikemas.
  const leftOf = (h: { id: string; saleableWeightGrams: number }) => h.saleableWeightGrams - (batches ?? []).filter((b) => b.harvestRecordId === h.id).reduce((n, b) => n + b.packedWeightGrams + b.lossWeightGrams, 0);
  const sources = (harvests ?? []).map((h) => ({ harvest: h, left: leftOf(h) })).filter((x) => x.left > 0).sort((a, b) => b.harvest.harvestDate.localeCompare(a.harvest.harvestDate) || b.harvest.createdAt.localeCompare(a.harvest.createdAt));
  // Kiriman pemasok yang masih bersisa, dihitung dengan cara yang sama.
  const receiptLeft = (r: SupplierReceipt) => receiptUsableGrams(r) - (batches ?? []).filter((b) => b.supplierReceiptId === r.id).reduce((n, b) => n + b.packedWeightGrams + b.lossWeightGrams, 0);
  const deliveries = (receipts ?? []).map((r) => ({ receipt: r, left: receiptLeft(r) })).filter((x) => x.left > 0).sort((a, b) => b.receipt.receivedDate.localeCompare(a.receipt.receivedDate) || b.receipt.createdAt.localeCompare(a.receipt.createdAt));
  const supplierName = (id: string) => suppliers?.find((s) => s.id === id)?.name ?? 'Pemasok';
  const openNew = (receiptId?: string) => {
    setForm({
      origin: receiptId || (!sources.length && deliveries.length) ? 'pemasok' : 'panen',
      harvestRecordId: sources[0]?.harvest.id ?? '',
      supplierReceiptId: receiptId ?? deliveries[0]?.receipt.id ?? '',
      packingDate: getJakartaToday(),
      packSizeGrams: '250',
      packCount: '10',
      lossWeightGrams: '0',
    });
    setError('');
    setModalOpen(true);
  };
  const tools = useRowTools<PackingBatch>({name:'Pengemasan', date:b=>b.packingDate,create:can('packing.manage')?()=>openNew():undefined,
    rows, id: (b) => b.id, label: (b) => b.packingCode,
    open: (row) => setEditing({ kind: 'packing', row }),
    locked: (_, c) => ['Dikemas','Sisa'].includes(c) ? 'Kolom “' + c + '” dihitung otomatis dari ukuran dan jumlah pack.' : ['Asal','Komoditas','Tanggal','Kode'].includes(c) ? 'Kolom “' + c + '” mengikuti panen atau kiriman yang dikemas. Bila salah, hapus batch ini lalu catat ulang.' : undefined,
    editable: (row) => mayEditOperational(currentUser, { kind: 'packing', row }),
    remove: {
      note: 'Untuk panen atau kiriman yang sama, hanya batch kemas terbaru yang bisa dihapus lebih dahulu. Riwayat asli tersimpan di audit.',
      blocked: (row) => mayEditOperational(currentUser, { kind: 'packing', row }) ? undefined : 'Akun ini tidak berhak menghapus batch ini.',
      order: (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
      run: (row, reason) => removeOperationalRowTx({ kind: 'packing', id: row.id, expectedUpdatedAt: row.updatedAt ?? row.createdAt, reason }, currentUser),
    },
  });

  const stock = [...packStock(batches ?? [], orders ?? []).values()].filter((x) => x.ready > 0 || x.reserved > 0);
  const cropName = (id: string) => crops?.find((c) => c.id === id)?.varietyName ?? '—';
  const stockTools = useRowTools<PackStock>({ name: 'Stok siap jual', rows: stock, id: (x) => x.key, label: (x) => cropName(x.cropVarietyId) + ' ' + x.packSizeGrams + ' g', locked: () => 'Angka ini dihitung otomatis dari hasil kemas dan pengiriman.' });

  if (!batches || !harvests || !crops || !receipts || !suppliers) return <LoadingState />;

  const harvestById = new Map(harvests.map((h) => [h.id, h]));
  const cropById = new Map(crops.map((c) => [c.id, c]));
  const receiptById = new Map(receipts.map((r) => [r.id, r]));
  const originText = (b: PackingBatch) => {
    if (!b.supplierReceiptId) return harvestById.get(b.harvestRecordId ?? '')?.harvestCode ?? '—';
    const r = receiptById.get(b.supplierReceiptId);
    return r ? supplierName(r.supplierId) + ' · ' + r.receiptCode : 'Pemasok';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const fromSupplier = form.origin === 'pemasok';
    const hrv = fromSupplier ? undefined : harvestById.get(form.harvestRecordId);
    const delivery = fromSupplier ? receiptById.get(form.supplierReceiptId) : undefined;
    const source = hrv ?? delivery;
    if (!source) { setError(fromSupplier ? 'Pilih kiriman pemasok yang akan dikemas.' : 'Pilih panen yang akan dikemas.'); return; }
    const packSize = Number(form.packSizeGrams);
    const packCount = Number(form.packCount);
    const packedWeight = packSize * packCount;
    const loss = Number(form.lossWeightGrams);
    const available = hrv ? leftOf(hrv) : receiptLeft(delivery!);
    const remaining = available - packedWeight - loss;
    if (remaining < 0) {
      setError(`Kemasan dan susut melebihi sisa ${fromSupplier ? 'kiriman' : 'panen'} ini, yaitu ${formatKg(available / 1000)}.`);
      return;
    }
    try {
      await createPackingBatchTx(
        {
          ...(hrv ? { harvestRecordId: hrv.id } : { supplierReceiptId: source.id }),
          cropVarietyId: source.cropVarietyId,
          packingDate: form.packingDate,
          availableInputGrams: available,
          packSizeGrams: packSize,
          packCount,
          packedWeightGrams: packedWeight,
          remainingWeightGrams: remaining,
          lossWeightGrams: loss,
          responsibleId: currentUser.id,
        },
        currentUser
      );
      notify('Batch sortasi & pengemasan berhasil dicatat.');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengemasan.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sortasi & Pengemasan"
        subtitle={supplierProduceReady ? 'Kemas hasil panen atau kiriman pemasok menjadi pak siap kirim. Sisanya dihitung otomatis.' : 'Kemas hasil panen menjadi pak siap kirim. Sisa tiap panen dihitung otomatis.'}
        actions={<>
          {supplierProduceReady && <Button variant="outline" onClick={() => setReceiving(true)}><PackagePlus className="w-4 h-4" /> Terima dari Pemasok</Button>}
          <Button onClick={() => openNew()}>
            <Plus className="w-4 h-4" /> Tambah Batch Kemas
          </Button>
        </>}
      />

      <Card padding="none" className="overflow-x-auto">
        {tools.bar}{tools.cards((b) => ({ title: `${cropById.get(b.cropVarietyId)?.varietyName ?? '—'} ${formatNumber(b.packSizeGrams)} g`, amount: formatNumber(b.packCount) + ' pack', detail: `${b.packingCode} · ${formatDateShort(b.packingDate)} · ${formatKg(b.packedWeightGrams / 1000)} dikemas`, badges: b.supplierReceiptId && <Badge tone="info">Dari {originText(b)}</Badge> }))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Tanggal</th>
              <th className="text-left px-4 py-3 font-medium">Asal</th>
              <th className="text-left px-4 py-3 font-medium">Komoditas</th>
              <th className="text-right px-4 py-3 font-medium">Ukuran</th>
              <th className="text-right px-4 py-3 font-medium">Jumlah Pack</th>
              <th className="text-right px-4 py-3 font-medium">Dikemas</th>
              <th className="text-right px-4 py-3 font-medium">Sisa</th>
              <th className="text-right px-4 py-3 font-medium">Susut</th><th className="text-left px-4 py-3 font-medium">Catatan</th>{tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!rows.length && <tr><td colSpan={12} className="p-5 text-ink-secondary">Belum ada batch pengemasan.</td></tr>}
            {tools.view.map((b) => (
              <tr key={b.id} {...tools.rowProps(b)}>{tools.cell(b)}
                <td className="px-4 py-2.5 font-semibold">{b.packingCode}</td>
                <td className="px-4 py-2.5">{formatDateShort(b.packingDate)}</td>
                <td className="px-4 py-2.5">{b.supplierReceiptId ? <Badge tone="info">{originText(b)}</Badge> : originText(b)}</td>
                <td className="px-4 py-2.5">{cropById.get(b.cropVarietyId)?.varietyName ?? '—'}</td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={'Ukuran kemasan (g) '+b.packingCode} kind="number" min={1} step={1} value={b.packSizeGrams} editable={mayEditOperational(currentUser, { kind: 'packing', row: b })} onSave={v => saveCell(b, { packSizeGrams: Number(v) })}>{b.packSizeGrams} g</InlineEditableCell></td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={'Jumlah kemasan '+b.packingCode} kind="number" min={1} step={1} value={b.packCount} editable={mayEditOperational(currentUser, { kind: 'packing', row: b })} onSave={v => saveCell(b, { packCount: Number(v) })}>{formatNumber(b.packCount)}</InlineEditableCell></td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{formatKg(b.packedWeightGrams / 1000)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{formatKg(b.remainingWeightGrams / 1000)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={'Susut (g) '+b.packingCode} kind="number" min={0} step={1} value={b.lossWeightGrams} editable={mayEditOperational(currentUser, { kind: 'packing', row: b })} onSave={v => saveCell(b, { lossWeightGrams: Number(v) })}>{formatKg(b.lossWeightGrams / 1000)}</InlineEditableCell></td><td className="px-4 py-2.5"><InlineEditableCell label={'Catatan '+b.packingCode} required={false} value={b.notes??''} editable={mayEditOperational(currentUser,{kind:'packing',row:b})} onSave={v=>saveNotes(b,v)}/></td>{tools.menuCell(b)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {supplierProduceReady && receipts.length > 0 && <SupplierReceipts receipts={receipts} leftOf={receiptLeft} supplierName={supplierName} cropName={cropName} onPack={(r) => openNew(r.id)} />}

      {can('sales.view') && stock.length > 0 && <Card padding="none" className="overflow-x-auto">
        <div className="p-4 pb-0"><h2 className="font-semibold">Stok siap jual</h2><p className="text-sm text-ink-secondary">Hasil kemas dikurangi yang sudah dikirim.</p></div>
        {stockTools.bar}{stockTools.cards((x) => ({ title: cropName(x.cropVarietyId) + ' ' + x.packSizeGrams + ' g', amount: x.ready + ' pack', detail: <>{x.reserved} dipesan · {x.free < 0 ? 'kurang ' + -x.free : x.free + ' bebas'}</> }))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{stockTools.head}<th className="text-left px-4 py-3 font-medium">Komoditas</th><th className="text-right px-4 py-3 font-medium">Ukuran (g)</th><th className="text-right px-4 py-3 font-medium">Siap jual</th><th className="text-right px-4 py-3 font-medium">Sudah dipesan</th><th className="text-right px-4 py-3 font-medium">Masih bebas</th>{stockTools.menuHead}</tr></thead>
          <tbody className="divide-y divide-line">{stockTools.view.map((x) => <tr key={x.key} {...stockTools.rowProps(x)}>{stockTools.cell(x)}<td className="px-4 py-2.5 font-medium">{cropName(x.cropVarietyId)}</td><td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(x.packSizeGrams)}</td><td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(x.ready)}</td><td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(x.reserved)}</td><td className={'px-4 py-2.5 text-right tabular-nums font-semibold ' + (x.free < 0 ? 'text-status-danger' : '')}>{formatNumber(x.free)}</td>{stockTools.menuCell(x)}</tr>)}</tbody>
        </table>{stockTools.overlay}
      </Card>}

      {tools.overlay}
      {editing&&<OperationalRowEditor key={editing.row.id} selected={editing} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi berhasil disimpan.')}/>}
      {receiving && <SupplierReceiptForm crops={crops} suppliers={suppliers} onClose={() => setReceiving(false)} onSaved={(r) => { setReceiving(false); if (receiptUsableGrams(r) > 0) openNew(r.id); }} />}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Batch Pengemasan">
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          {supplierProduceReady && <Select
            label="Asal Sayur"
            value={form.origin}
            onChange={(e) => setForm({ ...form, origin: e.target.value as typeof form.origin })}
            options={[{ value: 'panen', label: 'Panen sendiri' }, { value: 'pemasok', label: 'Kiriman pemasok' }]}
          />}
          {form.origin === 'pemasok' ? <>
            {!deliveries.length && <MissingData text={receipts.length ? 'Semua kiriman pemasok sudah dikemas.' : 'Belum ada kiriman pemasok yang dicatat.'} onClick={() => { setModalOpen(false); setReceiving(true); }} label="Terima dari Pemasok" />}
            <Select
              label="Kiriman Pemasok"
              value={form.supplierReceiptId}
              onChange={(e) => setForm({ ...form, supplierReceiptId: e.target.value })}
              options={[{ value: '', label: deliveries.length ? 'Pilih kiriman' : 'Belum ada kiriman untuk dikemas' }, ...deliveries.map(({ receipt: r, left }) => ({ value: r.id, label: `${supplierName(r.supplierId)} · ${cropName(r.cropVarietyId)} · ${formatDateShort(r.receivedDate)} · sisa ${formatKg(left / 1000)}` }))]}
            />
          </> : <>
          {!sources.length && <MissingData text={harvests.length ? 'Semua panen sudah dikemas.' : 'Belum ada hasil panen untuk dikemas.'} to={can('harvest.record') ? '/realisasi-panen?action=new' : undefined} label="Catat panen" />}
          <Select
            label="Sumber Hasil Panen"
            value={form.harvestRecordId}
            onChange={(e) => setForm({ ...form, harvestRecordId: e.target.value })}
            options={[{ value: '', label: sources.length ? 'Pilih panen' : harvests.length ? 'Semua panen sudah dikemas' : 'Belum ada hasil panen' }, ...sources.map(({ harvest: h, left }) => ({ value: h.id, label: `${h.harvestCode} · ${formatDateShort(h.harvestDate)} · sisa ${formatKg(left / 1000)}` }))]}
          />
          </>}
          <div className="grid grid-cols-2 gap-3">
            <Input label="Tanggal Kemas" type="date" value={form.packingDate} onChange={(e) => setForm({ ...form, packingDate: e.target.value })} required />
            <Select
              label="Ukuran Kemasan"
              value={form.packSizeGrams}
              onChange={(e) => setForm({ ...form, packSizeGrams: e.target.value })}
              options={PACKAGING_SIZES_GRAMS.map((g) => ({ value: String(g), label: `${g} gram` }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Jumlah Kemasan" type="number" min="1" value={form.packCount} onChange={(e) => setForm({ ...form, packCount: e.target.value })} required />
            <Input label="Susut Kemas (gram)" type="number" min="0" value={form.lossWeightGrams} onChange={(e) => setForm({ ...form, lossWeightGrams: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2">
            <CancelButton onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PackingPage;
