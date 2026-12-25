import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { useRowTools } from '@/components/ui/useRowTools';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, QrCode } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { removeManagedRowTx } from '@/repositories/local/store';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { useApp } from '@/app/providers/AppContext';
import { AREA_STATUS_LABELS, INSTALLATION_LABELS } from '@/domain/constants';
import { areaNeedsCheck, calculateAreaUtilization, calculateConfirmedCapacity } from '@/domain/calculations';
import { formatNumber, formatPercent } from '@/utils/format';
import { generateId } from '@/utils/id';
import type { GrowingArea, InstallationType, VerificationStatus } from '@/types/entities';
import { Badge, Button,CancelButton, Card, Input, KpiCard, LoadingState, Modal, PageHeader, Select, Textarea} from '@/components/ui';

export const GrowingAreasPage: React.FC = () => {
  const { can, notify, currentUser } = useApp();
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GrowingArea | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    zone: 'A',
    installationType: 'NFT' as InstallationType,
    capacityHoles: '',
    verificationStatus: 'unverified' as VerificationStatus,
    notes: '',
  });

  const [uncheckedOnly, setUncheckedOnly] = useState(false);
  const stats = calculateConfirmedCapacity(areas ?? []);
  const filtered = (areas ?? [])
    .filter((a) => !a.isArchived && (!uncheckedOnly || areaNeedsCheck(a)))
    .sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }));

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      zone: 'A',
      installationType: 'NFT',
      capacityHoles: '',
      verificationStatus: 'unverified',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (area: GrowingArea) => {
    setEditing(area);
    setForm({
      code: area.code,
      name: area.name,
      zone: area.zone,
      installationType: area.installationType,
      capacityHoles: area.capacityHoles !== null ? String(area.capacityHoles) : '',
      verificationStatus: area.verificationStatus,
      notes: area.notes ?? '',
    });
    setModalOpen(true);
  };

  const manage = can('areas.manage');
  const printLabels = async (list: GrowingArea[]) => {
    try {
      const { areaLabelsPdf } = await import('@/services/reporting/areaLabels');
      const url = URL.createObjectURL(await areaLabelsPdf(list)), a = document.createElement('a');
      a.href = url; a.download = 'label-qr-meja.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
      notify('Label QR untuk ' + list.length + ' meja diunduh. Cetak di kertas A4, lalu tempel di mejanya.');
    } catch { notify('Label QR gagal dibuat. Coba lagi.', 'error'); }
  };
  const tools = useRowTools<GrowingArea>({actions: a => [{ label: 'Cetak label QR', icon: <QrCode size={16} />, run: () => void printLabels([a]) }], bulk: list => list.length > 1 ? [{ label: 'Cetak label QR', icon: <QrCode size={16} />, run: () => void printLabels(list) }] : [],name:'Meja tanam',create:manage?openCreate:undefined,duplicate:manage?a=>{openEdit(a);setEditing(null);setForm(f=>({...f,code:''}));}:undefined,
    rows: filtered, id: (a) => a.id, label: (a) => a.code, open: manage ? openEdit : undefined,
    locked: (_, c) => ['Terisi','Terisi (%)','Status'].includes(c) ? 'Kolom “' + c + '” mengikuti catatan tanam di meja ini.' : undefined,
    remove: manage ? {
      note: 'Meja hilang dari daftar dan pilihan input. Riwayat produksi tetap tersimpan.',
      blocked: (a) => a.occupiedHoles ? {text:'Masih ada '+a.occupiedHoles+' lubang yang terisi tanaman di meja ini. Hapus atau selesaikan catatan tanamnya dulu.',to:'/penanaman?cari='+encodeURIComponent(a.code),toLabel:'Buka Penanaman'} : undefined,
      run: (a, reason) => removeManagedRowTx({ kind: 'area', id: a.id, expectedUpdatedAt: a.updatedAt ?? a.createdAt, reason }, currentUser),
    } : undefined,
  });
  if (!areas) return <LoadingState />;

  const saveCell=async(a:GrowingArea,key:string,raw:string)=>{
    const value=key==='capacityHoles'?(raw.trim()?Number(raw):null):raw.trim();
    if(key==='capacityHoles'&&value!==null&&(!Number.isInteger(value)||Number(value)<a.occupiedHoles))throw Error('Kapasitas harus bilangan bulat dan tidak lebih kecil dari lubang terisi.');
    const data={code:a.code,name:a.name,zone:a.zone,installationType:a.installationType,capacityHoles:a.capacityHoles,verificationStatus:a.verificationStatus,notes:a.notes??'',expectedUpdatedAt:a.updatedAt,[key]:value};
    if(isCloud)await cloudCommand('saveArea',[a.id,data]);else{const old=await db.areas.get(a.id);if(old?.updatedAt!==a.updatedAt)throw Error('Data telah berubah. Muat ulang.');await db.areas.update(a.id,{[key]:value,updatedAt:new Date().toISOString()});}notify('Sel area disimpan.');
  };
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = form.capacityHoles.trim() ? Number(form.capacityHoles) : null;
    if (cap !== null && (Number.isNaN(cap) || cap < 0)) {
      notify('Kapasitas lubang tidak valid.', 'error');
      return;
    }
    const nowIso = new Date().toISOString();
    if (isCloud) { try { await cloudCommand('saveArea', [editing?.id ?? null, {...form, capacityHoles: cap,expectedUpdatedAt:editing?.updatedAt}]); notify('Area tersimpan.'); setModalOpen(false); } catch (e) { notify((e as Error).message, 'error'); } return; }
    if (editing) {
      await db.areas.update(editing.id, {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        zone: form.zone,
        installationType: form.installationType,
        capacityHoles: cap,
        verificationStatus: form.verificationStatus,
        notes: form.notes.trim() || undefined,
        updatedAt: nowIso,
      });
      notify(`Area ${form.code} berhasil diperbarui.`);
    } else {
      await db.areas.add({
        id: generateId(),
        code: form.code.trim().toUpperCase(),
        name: form.name.trim() || `Meja ${form.code.toUpperCase()}`,
        zone: form.zone,
        installationType: form.installationType,
        areaFunction: form.installationType === 'NURSERY' ? 'nursery' : 'production',
        capacityHoles: cap,
        occupiedHoles: 0,
        verificationStatus: form.verificationStatus,
        operationalStatus: form.verificationStatus === 'verified' ? 'empty' : 'unverified',
        notes: form.notes.trim() || undefined,
        mapX: 80,
        mapY: 80,
        mapW: 54,
        mapH: 42,
        isArchived: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      notify(`Area baru ${form.code} ditambahkan.`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Area Tanam"
        subtitle="Kapasitas lubang dan jenis instalasi tiap meja. Label QR-nya bisa dicetak dari sini."
        actions={
          can('areas.manage') && (
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void printLabels(tools.selected.length ? tools.selected : tools.view)}>
              <QrCode className="w-4 h-4" /> Cetak label QR
            </Button>
            <Button onClick={openCreate}>
              <Plus className="w-4 h-4" /> Tambah Area
            </Button></div>
          )
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Semua meja" value={formatNumber(stats.totalAreasCount)} sublabel={`${stats.productionAreasCount} meja tanam, ${stats.nurseryAreasCount} meja semai, ${stats.verifiedAreasCount} terverifikasi`} tone="success" />
        <KpiCard label="Belum Terverifikasi" value={formatNumber(stats.unverifiedAreasCount)} tone="warning" active={uncheckedOnly} onClick={() => setUncheckedOnly(!uncheckedOnly)} />
        <KpiCard label="Kapasitas terverifikasi" value={`${formatNumber(stats.totalVerifiedCapacity)} lubang`} />
        <KpiCard label="Lubang terisi" value={formatPercent(stats.overallUtilizationPct)} tone="info" />
      </div>

      <Card padding="none">
        <div className="overflow-x-auto">
          {tools.bar}{tools.cards(a=>({title:a.code+' · '+a.name,amount:a.capacityHoles!==null?formatPercent(calculateAreaUtilization(a.occupiedHoles,a.capacityHoles)):undefined,detail:`${formatNumber(a.occupiedHoles)} dari ${a.capacityHoles!==null?formatNumber(a.capacityHoles):'—'} lubang terisi · ${INSTALLATION_LABELS[a.installationType]}`,badges:<><Badge tone="neutral">{AREA_STATUS_LABELS[a.operationalStatus]}</Badge>{a.verificationStatus!=='verified'&&<Badge tone="warning">Belum Verifikasi</Badge>}</>}))}<table className="w-full text-sm">
            <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
              <tr>{tools.head}
                <th className="text-left px-4 py-3 font-medium">Kode</th>
                <th className="text-left px-4 py-3 font-medium">Nama</th>
                <th className="text-left px-4 py-3 font-medium">Zona</th>
                <th className="text-left px-4 py-3 font-medium">Instalasi</th>
                <th className="text-right px-4 py-3 font-medium">Kapasitas</th>
                <th className="text-right px-4 py-3 font-medium">Terisi</th>
                <th className="text-right px-4 py-3 font-medium">Terisi (%)</th>
                <th className="text-left px-4 py-3 font-medium">Verifikasi</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                {tools.menuHead}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tools.view.map((a) => (
                <tr key={a.id} {...tools.rowProps(a)}>{tools.cell(a)}
                  <td className="px-4 py-2.5 font-semibold"><InlineEditableCell label={"Kode "+a.code} value={a.code??""} editable={can("areas.manage")} onSave={v=>saveCell(a,"code",v)}>{a.code}</InlineEditableCell></td>
                  <td className="px-4 py-2.5"><InlineEditableCell label={"Nama "+a.code} value={a.name??""} editable={can("areas.manage")} onSave={v=>saveCell(a,"name",v)}>{a.name}</InlineEditableCell></td>
                  <td className="px-4 py-2.5"><InlineEditableCell label={"Zona "+a.code} value={a.zone??""} editable={can("areas.manage")} onSave={v=>saveCell(a,"zone",v)}>Zona {a.zone}</InlineEditableCell></td>
                  <td className="px-4 py-2.5"><InlineEditableCell label={"Instalasi "+a.code} options={['NFT','DFT','FLOATING_RAFT','WICK','NURSERY','OTHER'].map(v=>({value:v,label:INSTALLATION_LABELS[v as InstallationType]}))} value={a.installationType} editable={can("areas.manage")} onSave={v=>saveCell(a,"installationType",v)}>{INSTALLATION_LABELS[a.installationType]}</InlineEditableCell></td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    <InlineEditableCell label={"Kapasitas "+a.code} value={a.capacityHoles??""} editable={can("areas.manage")} kind="number" min={a.occupiedHoles} step={1} required={false} onSave={v=>saveCell(a,"capacityHoles",v)}>{a.capacityHoles !== null ? formatNumber(a.capacityHoles) : '—'}</InlineEditableCell>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatNumber(a.occupiedHoles)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatPercent(calculateAreaUtilization(a.occupiedHoles, a.capacityHoles))}
                  </td>
                  <td className="px-4 py-2.5">
                    <InlineEditableCell label={"Verifikasi "+a.code} options={[...(a.verificationStatus==='provisional'?[{value:'provisional',label:'Cek posisi'}]:[]),{value:'verified',label:'Terverifikasi'},{value:'unverified',label:'Belum Verifikasi'}]} value={a.verificationStatus} editable={can("areas.manage")} onSave={v=>saveCell(a,"verificationStatus",v)}><Badge tone={a.verificationStatus === 'verified' ? 'success' : 'warning'}>
                      {a.verificationStatus === 'verified' ? 'Terverifikasi' : 'Belum Verifikasi'}
                    </Badge></InlineEditableCell>
                  </td>
                  <td className="px-4 py-2.5 text-xs">{AREA_STATUS_LABELS[a.operationalStatus]}</td>
                  {tools.menuCell(a)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {tools.overlay}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Area ${editing.code}` : 'Tambah Area Tanam'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Kode Area"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              required
            />
            <Input
              label="Nama Area"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Select
              label="Zona"
              value={form.zone}
              onChange={(e) => setForm({ ...form, zone: e.target.value })}
              options={['A', 'B', 'C', 'D', 'E', 'F'].map((z) => ({ value: z, label: `Zona ${z}` }))}
            />
            <Select
              label="Tipe Instalasi"
              value={form.installationType}
              onChange={(e) => setForm({ ...form, installationType: e.target.value as InstallationType })}
              options={[
                { value: 'NFT', label: 'NFT' },
                { value: 'DFT', label: 'DFT' },
                { value: 'FLOATING_RAFT', label: 'Rakit Apung' },
                { value: 'WICK', label: INSTALLATION_LABELS.WICK },
                { value: 'NURSERY', label: 'Persemaian' },
                { value: 'OTHER', label: 'Lainnya' },
              ]}
            />
            <Input
              label="Kapasitas Lubang"
              type="number"
              min="0"
              placeholder="Kosongkan jika belum tahu"
              value={form.capacityHoles}
              onChange={(e) => setForm({ ...form, capacityHoles: e.target.value })}
            />
          </div>
          <Select
            label="Status Verifikasi Fisik"
            value={form.verificationStatus}
            onChange={(e) => setForm({ ...form, verificationStatus: e.target.value as VerificationStatus })}
            options={[
              { value: 'verified', label: 'Terverifikasi' },
              { value: 'unverified', label: 'Belum Terverifikasi' },
              { value: 'provisional', label: 'Sementara' },
            ]}
          />
          <Textarea
            label="Catatan"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <CancelButton onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default GrowingAreasPage;
