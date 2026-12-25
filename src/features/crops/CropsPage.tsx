import { serverReady } from '@/app/serverReady';
import { checkLimits, LIMITS, limitsOf, saveCropLimits, type LimitKey } from '@/repositories/cropLimits';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { useRowTools } from '@/components/ui/useRowTools';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { removeManagedRowTx } from '@/repositories/local/store';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { useApp } from '@/app/providers/AppContext';
import { generateId } from '@/utils/id';
import { formatNumber } from '@/utils/format';
import type { CropVariety, VerificationStatus } from '@/types/entities';
import { Badge, Button,CancelButton, Card, EmptyState, Input, LoadingState, Modal, PageHeader, Select} from '@/components/ui';

const noLimits={phMin:'',phMax:'',ppmMin:'',ppmMax:''};

export const CropsPage: React.FC = () => {
  const { can, notify, currentUser } = useApp();
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CropVariety | null>(null);
  const [form, setForm] = useState({
    cropName: '',
    varietyName: '',
    category: 'Sayuran Daun',
    nurseryDays: '',
    harvestDays: '',
    targetWeightGrams: '',
    expectedSurvivalPct: '',
    expectedLossPct: '',
    verificationStatus: 'unverified' as VerificationStatus,
    ...noLimits,
  });

  const openEdit = (c: CropVariety) => {
    setEditing(c);
    setForm({
      cropName: c.cropName,
      varietyName: c.varietyName,
      category: c.category,
      nurseryDays: String(c.nurseryDays ?? ''),
      harvestDays: String(c.harvestDays ?? ''),
      targetWeightGrams: String(c.targetWeightGrams ?? ''),
      expectedSurvivalPct: String(c.expectedSurvivalPct ?? ''),
      expectedLossPct: String(c.expectedLossPct ?? ''),
      verificationStatus: c.verificationStatus,
      phMin: String(c.phMin ?? ''), phMax: String(c.phMax ?? ''), ppmMin: String(c.ppmMin ?? ''), ppmMax: String(c.ppmMax ?? ''),
    });
    setModalOpen(true);
  };

  const manage = can('crops.manage');
  const rows = (crops ?? []).filter((c) => c.isActive);
  const tools = useRowTools<CropVariety>({name:'Komoditas',create:manage?()=>{setEditing(null);setModalOpen(true);}:undefined,duplicate:manage?c=>{openEdit(c);setEditing(null);}:undefined,
    rows, id: (c) => c.id, label: (c) => c.varietyName, open: manage ? openEdit : undefined,
    remove: manage ? {
      note: 'Komoditas hilang dari daftar pilihan. Komoditas yang masih dipakai semai, tanam, atau pesanan tidak ikut terhapus.',
      run: (c, reason) => removeManagedRowTx({ kind: 'crop', id: c.id, expectedUpdatedAt: c.updatedAt ?? c.createdAt, reason }, currentUser),
    } : undefined,
  });
  if (!crops) return <LoadingState />;

  const saveCell=async(c:CropVariety,key:string,raw:string)=>{
    const limit=LIMITS.some(l=>l[0]===key),numeric=limit||['nurseryDays','harvestDays','targetWeightGrams','expectedSurvivalPct','expectedLossPct'].includes(key);
    const value=numeric?(raw.trim()?Number(raw):null):raw.trim();
    if(limit){await saveCropLimits(c,{...limitsOf(c),[key]:value} as Record<LimitKey,number|null>);notify('Sel komoditas disimpan.');return;}
    const data={cropName:c.cropName,varietyName:c.varietyName,category:c.category,nurseryDays:c.nurseryDays,harvestDays:c.harvestDays,targetWeightGrams:c.targetWeightGrams,expectedSurvivalPct:c.expectedSurvivalPct,expectedLossPct:c.expectedLossPct,verificationStatus:c.verificationStatus,expectedUpdatedAt:c.updatedAt,[key]:value};
    if(isCloud)await cloudCommand('saveCrop',[c.id,data]);else{const old=await db.crops.get(c.id);if(old?.updatedAt!==c.updatedAt)throw Error('Data telah berubah. Muat ulang.');await db.crops.update(c.id,{[key]:value,updatedAt:new Date().toISOString()});}notify('Sel komoditas disimpan.');
  };
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString(), num = (s: string) => s.trim() ? Number(s) : null;
    let limits = limitsOf({} as CropVariety);
    if (serverReady) try { limits = checkLimits({ phMin: num(form.phMin), phMax: num(form.phMax), ppmMin: num(form.ppmMin), ppmMax: num(form.ppmMax) }); } catch (e) { notify((e as Error).message, 'error'); return; }
    const payload = {
      cropName: form.cropName.trim(),
      varietyName: form.varietyName.trim(),
      category: form.category.trim(),
      nurseryDays: form.nurseryDays ? Number(form.nurseryDays) : null,
      harvestDays: form.harvestDays ? Number(form.harvestDays) : null,
      targetWeightGrams: form.targetWeightGrams ? Number(form.targetWeightGrams) : null,
      expectedSurvivalPct: form.expectedSurvivalPct ? Number(form.expectedSurvivalPct) : null,
      expectedLossPct: form.expectedLossPct ? Number(form.expectedLossPct) : null,
      verificationStatus: form.verificationStatus,
      updatedAt: nowIso,
    };
    if (isCloud) { try { await cloudCommand('saveCrop', [editing?.id ?? null, {...payload,...(serverReady?{limits}:{}),expectedUpdatedAt:editing?.updatedAt}]); notify('Komoditas tersimpan.'); setModalOpen(false); } catch (e) { notify((e as Error).message, 'error'); } return; }
    if (editing) {
      await db.crops.update(editing.id, { ...payload, ...limits });
      notify(`Parameter ${payload.varietyName} diperbarui. Tanaman yang sudah berjalan tidak ikut berubah.`);
    } else {
      await db.crops.add({
        id: generateId(),
        ...payload,
        harvestAgeBasis: 'transplant',
        plantsPerHole: 1,
        ...limits,
        ecMin: null,
        ecMax: null,
        waterTempMin: null,
        waterTempMax: null,
        harvestMethod: 'single',
        isActive: true,
        createdAt: nowIso,
      });
      notify(`Komoditas ${payload.varietyName} ditambahkan.`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Komoditas & Varietas"
        subtitle="Umur panen, bobot, dan batas aman air tiap sayuran untuk menghitung perkiraan panen. Tanaman yang sudah berjalan tidak ikut berubah."
        actions={
          can('crops.manage') && (
            <Button onClick={() => { setEditing(null); setModalOpen(true); }}>
              <Plus className="w-4 h-4" /> Tambah Varietas
            </Button>
          )
        }
      />

      <Card padding="none" className="overflow-x-auto">
        {tools.bar}{tools.cards(c=>({title:c.varietyName,amount:c.targetWeightGrams!==null?c.targetWeightGrams+' g':undefined,detail:<>{c.category} · semai {c.nurseryDays??'—'} hari · panen {c.harvestDays??'—'} hari<br/>pH {c.phMin==null?'—':formatNumber(c.phMin,1)} sampai {c.phMax==null?'—':formatNumber(c.phMax,1)} · hidup {c.expectedSurvivalPct??'—'}%</>,badges:c.verificationStatus!=='verified'&&<Badge tone="warning">Belum Verifikasi</Badge>}))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Varietas</th>
              <th className="text-left px-4 py-3 font-medium">Kategori</th>
              <th className="text-right px-4 py-3 font-medium">Semai (hr)</th>
              <th className="text-right px-4 py-3 font-medium">Panen (hr)</th>
              <th className="text-right px-4 py-3 font-medium">Target Bobot</th>
              <th className="text-right px-4 py-3 font-medium">Daya Hidup</th>
              <th className="text-right px-4 py-3 font-medium">Susut</th>
              {serverReady && LIMITS.map(([k, l]) => <th key={k} className="text-right px-4 py-3 font-medium">{l}</th>)}
              <th className="text-left px-4 py-3 font-medium">Status Parameter</th>
              {tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!rows.length && <tr><td colSpan={14}><div className="sticky left-0 max-w-[880px] whitespace-normal"><EmptyState title="Belum ada komoditas" description="Sayuran di sini dipakai untuk memilih tanaman di Persemaian, Penanaman, Penjualan, dan Daftar Harga." action={manage && <Button onClick={() => { setEditing(null); setModalOpen(true); }}><Plus className="w-4 h-4" /> Tambah Varietas</Button>} /></div></td></tr>}
            {tools.view.map((c) => (
              <tr key={c.id} {...tools.rowProps(c)}>{tools.cell(c)}
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-ink"><InlineEditableCell label={"Varietas "+c.varietyName} value={c.varietyName??""} editable={can("crops.manage")} onSave={v=>saveCell(c,"varietyName",v)}>{c.varietyName}</InlineEditableCell></div>
                  <div className="text-xs text-ink-muted"><InlineEditableCell label={"Komoditas "+c.varietyName} value={c.cropName??""} editable={can("crops.manage")} onSave={v=>saveCell(c,"cropName",v)}>{c.cropName}</InlineEditableCell></div>
                </td>
                <td className="px-4 py-2.5"><InlineEditableCell label={"Kategori "+c.varietyName} value={c.category??""} editable={can("crops.manage")} onSave={v=>saveCell(c,"category",v)}>{c.category}</InlineEditableCell></td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={"Durasi semai "+c.varietyName} value={c.nurseryDays??""} editable={can("crops.manage")} kind="number" min={1} max={365} step={1} required={false} onSave={v=>saveCell(c,"nurseryDays",v)}>{c.nurseryDays ?? '—'}</InlineEditableCell></td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={"Durasi panen "+c.varietyName} value={c.harvestDays??""} editable={can("crops.manage")} kind="number" min={1} max={365} step={1} required={false} onSave={v=>saveCell(c,"harvestDays",v)}>{c.harvestDays ?? '—'}</InlineEditableCell></td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  <InlineEditableCell label={"Target berat "+c.varietyName} value={c.targetWeightGrams??""} editable={can("crops.manage")} kind="number" min={1} step={1} required={false} onSave={v=>saveCell(c,"targetWeightGrams",v)}>{c.targetWeightGrams !== null ? `${c.targetWeightGrams} g` : '—'}</InlineEditableCell>
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  <InlineEditableCell label={"Daya hidup "+c.varietyName} value={c.expectedSurvivalPct??""} editable={can("crops.manage")} kind="number" min={0} max={100} step={0.01} required={false} onSave={v=>saveCell(c,"expectedSurvivalPct",v)}>{c.expectedSurvivalPct !== null ? `${c.expectedSurvivalPct}%` : '—'}</InlineEditableCell>
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  <InlineEditableCell label={"Susut "+c.varietyName} value={c.expectedLossPct??""} editable={can("crops.manage")} kind="number" min={0} max={100} step={0.01} required={false} onSave={v=>saveCell(c,"expectedLossPct",v)}>{c.expectedLossPct !== null ? `${c.expectedLossPct}%` : '—'}</InlineEditableCell>
                </td>
                {serverReady && LIMITS.map(([k, l, max, step]) => <td key={k} className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={l + ' ' + c.varietyName} value={c[k] ?? ''} editable={manage} kind="number" min={0} max={max} step={step} required={false} onSave={v => saveCell(c, k, v)}>{c[k] == null ? '—' : formatNumber(c[k], k.startsWith('ph') ? 1 : 0)}</InlineEditableCell></td>)}
                <td className="px-4 py-2.5">
                  <InlineEditableCell label={"Status parameter "+c.varietyName} options={[{value:'verified',label:'Terverifikasi'},{value:'unverified',label:'Belum Verifikasi'}]} value={c.verificationStatus==="verified"?"verified":"unverified"} editable={can("crops.manage")} onSave={v=>saveCell(c,"verificationStatus",v)}><Badge tone={c.verificationStatus === 'verified' ? 'success' : 'warning'}>
                    {c.verificationStatus === 'verified' ? 'Terverifikasi' : 'Belum Verifikasi'}
                  </Badge></InlineEditableCell>
                </td>
                {tools.menuCell(c)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {tools.overlay}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit ${editing.varietyName}` : 'Tambah Komoditas'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Nama Komoditas" value={form.cropName} onChange={(e) => setForm({ ...form, cropName: e.target.value })} required />
            <Input label="Nama Varietas" value={form.varietyName} onChange={(e) => setForm({ ...form, varietyName: e.target.value })} required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Durasi Semai (hari)" type="number" min="1" max="365" value={form.nurseryDays} onChange={(e) => setForm({ ...form, nurseryDays: e.target.value })} />
            <Input label="Durasi Panen (hari)" type="number" min="1" max="365" value={form.harvestDays} onChange={(e) => setForm({ ...form, harvestDays: e.target.value })} />
            <Input label="Target Bobot (gram)" type="number" min="1" value={form.targetWeightGrams} onChange={(e) => setForm({ ...form, targetWeightGrams: e.target.value })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Daya Hidup (%)" type="number" min="0" max="100" step="0.01" value={form.expectedSurvivalPct} onChange={(e) => setForm({ ...form, expectedSurvivalPct: e.target.value })} />
            <Input label="Susut Panen (%)" type="number" min="0" max="100" step="0.01" value={form.expectedLossPct} onChange={(e) => setForm({ ...form, expectedLossPct: e.target.value })} />
            <Select
              label="Verifikasi"
              value={form.verificationStatus}
              onChange={(e) => setForm({ ...form, verificationStatus: e.target.value as VerificationStatus })}
              options={[
                { value: 'unverified', label: 'Belum Verifikasi' },
                { value: 'verified', label: 'Terverifikasi' },
              ]}
            />
          </div>
          {serverReady && <fieldset className="space-y-2"><legend className="text-sm font-medium text-ink">Batas aman air</legend><p className="text-xs text-ink-secondary">Meja yang keluar dari batas ini muncul di Beranda. Kosongkan bila belum yakin.</p><div className="grid pf-pair grid-cols-2 sm:grid-cols-4 gap-3">{LIMITS.map(([k, l, max, step]) => <Input key={k} label={l} type="number" min={0} max={max} step={step} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />)}</div></fieldset>}
          <div className="flex justify-end gap-2">
            <CancelButton onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CropsPage;
