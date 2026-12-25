import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, RotateCcw } from 'lucide-react';
import { useRowTools } from '@/components/ui/useRowTools';
import { updateCustomerMasterTx,archiveCustomerTx } from '@/repositories/local/store';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { useApp } from '@/app/providers/AppContext';
import {type CustomerTariff} from '@/domain/commercialWorkflow';
import {formatCurrency} from '@/utils/format';
import { CUSTOMER_CATEGORY_LABELS } from '@/domain/constants';
import { customerSchema } from '@/domain/validation';
import { generateCode, generateId } from '@/utils/id';
import type { Customer, CustomerCategory } from '@/types/entities';
import { AccessDenied, Badge, Button,CancelButton, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select} from '@/components/ui';

export const CustomersPage: React.FC = () => {
  const { can, notify, currentUser } = useApp();
  const customers = useLiveQuery(() => db.customers.toArray(), []);
  const crops=useLiveQuery(()=>db.crops.toArray(),[]);
  const [tariffs,setTariffs]=useState<CustomerTariff[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing,setEditing]=useState<Customer|null>(null);
  const [saving,setSaving]=useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    businessName: '',
    category: 'RESTORAN' as CustomerCategory,
    contactPerson: '',
    phone: '',
    address: '',
    paymentTermsDays: '14', notes:'',
  });

  const openEdit=(c:Customer)=>{setEditing(c);setTariffs(c.tariffs??[]);setError('');setForm({name:c.name,businessName:c.businessName??'',category:c.category,contactPerson:c.contactPerson??'',phone:c.phone??'',address:c.address??'',paymentTermsDays:String(c.paymentTermsDays),notes:c.notes??''});setModalOpen(true);};
  const openNew=()=>{setEditing(null);setTariffs([]);setError('');setForm({name:'',businessName:'',category:'RESTORAN',contactPerson:'',phone:'',address:'',paymentTermsDays:'14',notes:''});setModalOpen(true);};
  const manage = can('customers.manage');
  const [showArchived, setShowArchived] = useState(false);
  const rows = (customers ?? []).filter((c) => showArchived || c.isActive);
  const tools = useRowTools<Customer>({name:'Pelanggan',create:manage?openNew:undefined,duplicate:manage?c=>{openEdit(c);setEditing(null);}:undefined,
    rows, id: (c) => c.id, label: (c) => c.name, open: manage ? openEdit : undefined,
    actions: (c) => manage && !c.isActive ? [{ label: 'Aktifkan kembali', icon: <RotateCcw size={16} />, run: () => { void archiveCustomerTx({ id: c.id, expectedUpdatedAt: c.updatedAt, active: true }, currentUser).then(() => notify(c.name + ' aktif kembali.')).catch((e: Error) => notify(e.message, 'error')); } }] : [],
    locked: (_, c) => c === 'Tarif khusus' ? 'Tarif khusus bisa berisi beberapa komoditas. Klik kanan, lalu Edit semua isian untuk mengaturnya.' : c === 'Kode' ? 'Kode dibuat otomatis dan tidak bisa diubah.' : undefined,
    remove: manage ? {
      note: 'Pelanggan hilang dari daftar dan pilihan pesanan. Pesanan, faktur, dan pembayaran lama tetap utuh, dan pelanggan bisa diaktifkan kembali kapan saja.',
      askReason: false,
      blocked: (c) => c.isActive ? undefined : 'Sudah diarsipkan.',
      run: (c) => archiveCustomerTx({ id: c.id, expectedUpdatedAt: c.updatedAt, active: false }, currentUser),
    } : undefined,
  });

  if (!can('customers.view')) return <AccessDenied moduleName="Pelanggan" />;
  if (!customers) return <LoadingState />;

  const saveCell=async(c:Customer,key:string,value:string)=>{
    const fields=customerSchema.parse({name:c.name,businessName:c.businessName??'',category:c.category,contactPerson:c.contactPerson??'',phone:c.phone??'',address:c.address??'',paymentTermsDays:String(c.paymentTermsDays),notes:c.notes??'', [key]:value});
    await updateCustomerMasterTx({id:c.id,expectedUpdatedAt:c.updatedAt,fields},currentUser);notify('Sel pelanggan disimpan.');
  };
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if(saving)return;setError('');
    const parsed = customerSchema.safeParse({...form,tariffs});
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validasi gagal.');
      return;
    }
    if(editing){setSaving(true);try{await updateCustomerMasterTx({id:editing.id,expectedUpdatedAt:editing.updatedAt,fields:parsed.data},currentUser);notify('Perubahan pelanggan tersimpan.');setModalOpen(false);}catch(err){setError((err as Error).message);}finally{setSaving(false);}return;}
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

  const archived = customers.filter((c) => !c.isActive).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Pelanggan"
        subtitle="Klik dua kali pada sel untuk mengubah isinya. Klik kanan pada baris untuk edit, salin, atau hapus."
        actions={
          can('customers.manage') && (
            <Button onClick={openNew}>
              <Plus className="w-4 h-4" /> Tambah Pelanggan
            </Button>
          )
        }
      />

      {archived > 0 && <label className="inline-flex items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Tampilkan {archived} pelanggan yang diarsipkan</label>}
      <Card padding="none" className="overflow-x-auto">
        {tools.bar}{tools.cards(c=>({title:c.name,detail:[c.contactPerson,c.phone,c.address].filter(Boolean).join(' · ')||'Kontak belum diisi',badges:<><Badge tone="neutral">{CUSTOMER_CATEGORY_LABELS[c.category]}</Badge>{!c.isActive&&<Badge tone="warning">Arsip</Badge>}</>}))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Kode</th>
              <th className="text-left px-4 py-3 font-medium">Nama Pelanggan</th>
              <th className="text-left px-4 py-3 font-medium">Kategori</th>
              <th className="text-left px-4 py-3 font-medium">Kontak</th>
              <th className="text-left px-4 py-3 font-medium">Alamat</th>
              <th className="text-right px-4 py-3 font-medium">Termin (hari)</th><th className="px-4 py-3">Tarif khusus</th>{tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!rows.length&&<tr><td colSpan={9} className="p-5 text-center text-ink-secondary">Belum ada pelanggan. Tambahkan pelanggan baru.</td></tr>}
            {tools.view.map((c) => (
              <tr key={c.id} {...tools.rowProps(c)}>{tools.cell(c)}
                <td className="px-4 py-2.5 font-mono text-xs">{c.customerCode}{!c.isActive&&<div><Badge tone="warning">Arsip</Badge></div>}</td>
                <td className="px-4 py-2.5 font-semibold"><InlineEditableCell label={"Nama "+c.customerCode} value={c.name} editable={can("customers.manage")} onSave={v=>saveCell(c,"name",v)}/></td>
                <td className="px-4 py-2.5"><InlineEditableCell label={"Kategori "+c.customerCode} value={c.category} editable={can("customers.manage")} options={Object.entries(CUSTOMER_CATEGORY_LABELS).map(([value,label])=>({value,label}))} onSave={v=>saveCell(c,"category",v)}><Badge tone="forest">{CUSTOMER_CATEGORY_LABELS[c.category]}</Badge></InlineEditableCell></td>
                <td className="px-4 py-2.5 text-xs"><InlineEditableCell label={'Kontak '+c.customerCode} value={c.contactPerson??''} editable={can('customers.manage')} required={false} onSave={v=>saveCell(c,'contactPerson',v)}/><InlineEditableCell label={'Telepon '+c.customerCode} value={c.phone??''} editable={can('customers.manage')} required={false} onSave={v=>saveCell(c,'phone',v)}/></td>
                <td className="px-4 py-2.5 text-xs text-ink-secondary"><InlineEditableCell label={'Alamat '+c.customerCode} value={c.address??''} editable={can('customers.manage')} required={false} onSave={v=>saveCell(c,'address',v)}/></td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={"Termin "+c.customerCode} value={c.paymentTermsDays} editable={can("customers.manage")} kind="number" min={0} step={1} onSave={v=>saveCell(c,"paymentTermsDays",v)}/></td>
                <td className="px-4 py-2.5 text-xs">{c.tariffs?.map((t,i)=><div key={i}>{crops?.find(x=>x.id===t.cropVarietyId)?.varietyName??"Default"}: {formatCurrency(t.unitPriceIdr)}/{t.basis}{t.packWeightGrams?' · '+t.packWeightGrams+' g':''}</div>)??'—'}</td>
                {tools.menuCell(c)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {tools.overlay}
      <Modal open={modalOpen} onClose={() => {if(!saving)setModalOpen(false);}} title={editing?"Edit Pelanggan":"Tambah Pelanggan"}>
        <form onSubmit={handleSave} className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <Input label="Nama Pelanggan" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input label="Nama usaha" value={form.businessName} onChange={e=>setForm({...form,businessName:e.target.value})}/>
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
          <Input label="Catatan" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
          <Card className="space-y-3" padding="sm"><h3 className="font-semibold">Tarif penjualan pelanggan</h3><p className="text-xs">Tarif per komoditas didahulukan, kemudian tarif default. Harga manual tetap dapat digunakan saat memesan.</p>
          {tariffs.map((t,i)=><div key={i} className="grid grid-cols-2 gap-2 border-b border-line pb-3">
            <Select label="Komoditas tarif" value={t.cropVarietyId??''} options={[{value:'',label:'Semua komoditas (default)'},...(crops??[]).filter(c=>c.isActive||c.id===t.cropVarietyId).map(c=>({value:c.id,label:c.varietyName}))]} onChange={e=>setTariffs(a=>a.map((r,j)=>i===j?{...r,cropVarietyId:e.target.value||null}:r))}/>
            <Select label="Satuan" value={t.basis} options={[{value:'kg',label:'kg'},{value:'pack',label:'pack'}]} onChange={e=>setTariffs(a=>a.map((r,j)=>i===j?{...r,basis:e.target.value as 'kg'|'pack',packWeightGrams:null}:r))}/>
            {t.basis==='pack'&&<Input label="Gram per pack" type="number" min="1" step="1" required value={t.packWeightGrams??''} onChange={e=>setTariffs(a=>a.map((r,j)=>i===j?{...r,packWeightGrams:Number(e.target.value)||null}:r))}/>}
            <Input label="Harga (Rp) per satuan" type="number" required min="1" step="1" value={t.unitPriceIdr||''} onChange={e=>setTariffs(a=>a.map((r,j)=>i===j?{...r,unitPriceIdr:Number(e.target.value)}:r))}/>
            <Button variant="outline" onClick={()=>setTariffs(a=>a.filter((_,j)=>i!==j))}>Hapus tarif</Button>
          </div>)}
          <Button variant="outline" onClick={()=>setTariffs(a=>[...a,{cropVarietyId:null,basis:'kg',packWeightGrams:null,unitPriceIdr:0}])}>Tambah tarif</Button></Card>
          <div className="flex justify-end gap-2">
            <CancelButton onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit" disabled={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CustomersPage;
