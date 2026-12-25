import { NoCrops } from '@/components/ui/NoCrops';
import { MoreFields } from '@/components/ui/MoreFields';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import {forecastRemaining} from '@/domain/trainingProduce';
import { mayEditOperational } from '@/domain/operationalRows';
import { OperationalRowEditor } from '@/features/operational/OperationalRowEditor';
import type { OperationalRow } from '@/domain/operationalRows';
import { useRowTools } from '@/components/ui/useRowTools';
import { ReasonField } from '@/components/ui/ReasonField';
import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import type {NurseryBatch,PlantingCycle} from '@/types/entities';
import {calculateRemainingSeedlings} from '@/domain/calculations';
import { removeProductionTx,editPlantingTx,updateNurseryCensusTx,createPlantingV2Tx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { PLANTING_STATUS_LABELS } from '@/domain/constants';
import { plantingV2Schema } from '@/domain/productionV2';
import { generateId } from '@/utils/id';
import { formatDateShort, formatKg, formatNumber, getJakartaToday } from '@/utils/format';
import type { PlantingStatus } from '@/types/entities';
import { Badge, Button,CancelButton, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select, Textarea} from '@/components/ui';

import {cropFlows} from '@/domain/cropFlow';
import {CropFlowBoard} from './CropFlow';
export const PlantingPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const [editing,setEditing]=useState<OperationalRow|null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const forecastHarvests=useLiveQuery(()=>db.harvestRecords.toArray(),[]);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const nursery = useLiveQuery(() => db.nurseryBatches.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);

  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [view,setView]=useState<'tabel'|'alur'>(()=>searchParams.get('tampilan')==='alur'?'alur':'tabel');
  const [target,setTarget]=useState<PlantingCycle|null>(null);
  const [reason,setReason]=useState('');
  const [error,setError]=useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy,setBusy]=useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    requestId:generateId(),nurseryBatchId:'',sourceUpdatedAt:'',
    cropVarietyId: '',
    areaId: '',
    sowingDate: '',
    transplantDate: '',
    occupiedHoles: '',
    transplantedPlants: '',
    responsibleId: currentUser.id,
    notes: '',
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new' && crops && areas && staff && nursery && can('planting.manage')) {
      const batch=nursery.find(b=>b.id===searchParams.get('semai'));
      setForm({
        requestId:generateId(),nurseryBatchId:batch?.id??'',sourceUpdatedAt:batch?.updatedAt??'',cropVarietyId:batch?.cropVarietyId??'',
        areaId: searchParams.get('area') ?? '',
        sowingDate: batch?.sowingDate??'',transplantDate:'',occupiedHoles:'',transplantedPlants:'',
        responsibleId: currentUser.id,
        notes: '',
      });
      setTarget(null);setFormError('');setModalOpen(true);
      searchParams.delete('action');searchParams.delete('semai');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, crops, areas, staff, nursery, currentUser.id, can]);

  const filtered = useMemo(() => {
  if (!cycles) return [];
    return cycles
      .filter((c) => !c.isArchived)
      .filter((c) => {
        if (statusFilter === 'ACTIVE') return c.status !== 'SELESAI' && c.status !== 'GAGAL';
        if (statusFilter === 'ALL') return true;
        return c.status === statusFilter;
      })
      .sort((a, b) => (b.transplantDate??b.sowingDate??'').localeCompare(a.transplantDate??a.sowingDate??''));
  }, [cycles, statusFilter]);

  const [census,setCensus]=useState<{batch: NurseryBatch; seedsSown:string;successfulSeedlings:string;failedSeedlings:string;transplantedSeedlings:string;rejectedSeedlings:string}|null>(null);
  const openCensus=(batch:NurseryBatch)=>{setError('');setCensus({batch,seedsSown:batch.seedsSown==null?'':String(batch.seedsSown),successfulSeedlings:batch.successfulSeedlings==null?'':String(batch.successfulSeedlings),failedSeedlings:batch.failedSeedlings==null?'':String(batch.failedSeedlings),transplantedSeedlings:batch.transplantedSeedlings==null?'':String(batch.transplantedSeedlings),rejectedSeedlings:batch.rejectedSeedlings==null?'':String(batch.rejectedSeedlings)});};
  const saveCensus=async(e:React.FormEvent)=>{e.preventDefault();if(!census||busy)return;setBusy(true);setError('');try{if([census.successfulSeedlings,census.transplantedSeedlings,census.rejectedSeedlings].some(v=>!v.trim()))throw new Error('Isi ketiga jumlah aktual, termasuk 0 jika benar-benar tidak ada.');await updateNurseryCensusTx({batchId:census.batch.id,expectedUpdatedAt:census.batch.updatedAt,seedsSown:census.seedsSown.trim()?Number(census.seedsSown):null,successfulSeedlings:Number(census.successfulSeedlings),failedSeedlings:census.failedSeedlings.trim()?Number(census.failedSeedlings):null,transplantedSeedlings:Number(census.transplantedSeedlings),rejectedSeedlings:Number(census.rejectedSeedlings)},currentUser);notify('Sensus bibit berhasil dicatat.');setCensus(null);}catch(err){setError(err instanceof Error?err.message:'Gagal mencatat sensus.');}finally{setBusy(false);}};
  const openNew=()=>{
                setForm({
                  requestId:generateId(),nurseryBatchId:'',sourceUpdatedAt:'',cropVarietyId:'',areaId:'',
                  sowingDate:'',transplantDate:'',occupiedHoles:'',transplantedPlants:'',
                  responsibleId: currentUser.id,
                  notes: '',
                });
                setFormError('');
                setTarget(null);setFormError('');setModalOpen(true);
  };
  const tools=useRowTools<PlantingCycle>({name:'Penanaman', date:c=>c.transplantDate,create:can('planting.manage')?openNew:undefined,rows:filtered,id:c=>c.id,label:c=>c.batchCode,open:edit,locked:(_,c)=>['Est. Panen','Sisa Est. Neto','Status'].includes(c)?'Kolom “'+c+'” dihitung otomatis dari tanggal tanam, komoditas, dan catatan panen.':c==='Komoditas'?'Komoditas mengikuti batch semai asalnya.':undefined,editable:row=>mayEditOperational(currentUser,{kind:'planting',row}),
    remove:{note:'Lubang tanam dan alokasi bibit dikembalikan. Siklus yang sudah panen atau terkait tugas dan temuan tidak ikut terhapus. Riwayat tindakan tetap tersimpan.',
      blocked:row=>!mayEditOperational(currentUser,{kind:'planting',row})?'Akun ini tidak berhak menghapus siklus ini.':row.recordingVersion!==2?'Catatan ini dibuat di versi aplikasi yang lama, jadi tidak bisa dihapus dari sini.':row.status!=='PINDAH_TANAM'?{text:'Tanaman ini sudah masuk masa panen atau selesai. Hapus catatan panennya dulu, baru catatan tanam ini.',to:'/realisasi-panen?cari='+encodeURIComponent(row.batchCode),toLabel:'Buka Realisasi Panen'}:undefined,
      run:(row,reason)=>removeProductionTx({kind:'planting',id:row.id,expectedUpdatedAt:row.updatedAt,reason},currentUser)}});
  const listed = new Set(filtered.map((c) => c.id)), needle = tools.query.trim().toLowerCase();
  const elsewhere = needle ? (cycles ?? []).filter((c) => !c.isArchived && !listed.has(c.id) && `${c.batchCode} ${c.varietyNameSnapshot}`.toLowerCase().includes(needle)).length : 0;
  if (!cycles || !areas || !crops || !staff || !nursery) return <LoadingState />;

  const areaById = new Map(areas.map((a) => [a.id, a]));
  const staffById = new Map(staff.map((s) => [s.id, s]));

  function edit(row:PlantingCycle){
    if(!mayEditOperational(currentUser,{kind:'planting',row})||row.recordingVersion!==2||row.status!=='PINDAH_TANAM')return setEditing({kind:'planting',row});
    setTarget(row);setReason('');setFormError('');
    setForm({requestId:row.id,nurseryBatchId:row.nurseryBatchId??'',sourceUpdatedAt:nursery?.find(x=>x.id===row.nurseryBatchId)?.updatedAt??'',cropVarietyId:row.cropVarietyId,areaId:row.areaId,sowingDate:row.sowingDate??'',transplantDate:row.transplantDate??'',occupiedHoles:String(row.occupiedHoles),transplantedPlants:String(row.transplantedPlants??''),responsibleId:row.responsibleId,notes:row.notes??''});
    setModalOpen(true);
  }
  const inline=(c:PlantingCycle)=>c.recordingVersion===2&&c.status==='PINDAH_TANAM'&&mayEditOperational(currentUser,{kind:'planting',row:c});
  const saveCell=async(c:PlantingCycle,patch:Partial<{areaId:string;transplantDate:string;occupiedHoles:number;transplantedPlants:number;responsibleId:string;notes:string}>)=>{
    const fields=plantingV2Schema.parse({requestId:c.id,nurseryBatchId:c.nurseryBatchId??null,sourceUpdatedAt:nursery.find(x=>x.id===c.nurseryBatchId)?.updatedAt,cropVarietyId:c.cropVarietyId,areaId:c.areaId,sowingDate:c.sowingDate??null,transplantDate:c.transplantDate??'',occupiedHoles:c.occupiedHoles,transplantedPlants:c.transplantedPlants??null,responsibleId:c.responsibleId,notes:c.notes??'',...patch});
    await editPlantingTx({fields,expectedUpdatedAt:c.updatedAt,reason:CELL_EDIT_REASON},currentUser);
  };
  const sources=nursery.map(batch=>{
    const left=calculateRemainingSeedlings(batch.successfulSeedlings,batch.transplantedSeedlings,batch.rejectedSeedlings);
    const available=left==null?null:left+(modalOpen&&target?.nurseryBatchId===batch.id?target.transplantedPlants??0:0);
    return {value:batch.id,available,label:[batch.batchCode,crops.find(c=>c.id===batch.cropVarietyId)?.varietyName,areaById.get(batch.nurseryAreaId)?.code,formatDateShort(batch.sowingDate),available==null?'Belum dihitung':available+' bibit tersedia'].join(' · ')};
  });
  const chosen=areas.find(a=>a.id===form.areaId),free=chosen&&chosen.capacityHoles!==null?chosen.capacityHoles-chosen.occupiedHoles+(chosen.id===target?.areaId?target.occupiedHoles:0):null;
  const overCapacity=free!==null&&Number(form.occupiedHoles)>free?`Meja ${chosen!.code} hanya tersisa ${formatNumber(free)} lubang.`:undefined;
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if(busy)return;
    setFormError('');
    const parsed=plantingV2Schema.safeParse({...form,sourceUpdatedAt:form.sourceUpdatedAt||undefined,sowingDate:form.sowingDate||null,nurseryBatchId:form.nurseryBatchId||null,occupiedHoles:Number(form.occupiedHoles),transplantedPlants:form.transplantedPlants.trim()===''?null:Number(form.transplantedPlants)});
    if(!parsed.success){setFormError(parsed.error.issues[0]?.message??'Validasi gagal.');return;}
    setBusy(true);
    try {
      const cycle=target?await editPlantingTx({fields:parsed.data,expectedUpdatedAt:target.updatedAt,reason},currentUser):await createPlantingV2Tx(parsed.data,currentUser);
      notify(cycle.forecastComplete?'Pindah tanam dan estimasi tercatat.':'Pindah tanam tercatat. Estimasi belum lengkap.');
      setModalOpen(false);
    } catch (err) { setFormError(err instanceof Error?err.message:'Gagal menyimpan siklus tanam.'); }
    finally{setBusy(false);}

  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Penanaman"
        subtitle="Daftar tanaman di setiap meja, dari pindah tanam sampai perkiraan panen."
        actions={
          can('planting.manage') && (
            <Button
              onClick={openNew}
            >
              <Plus className="w-4 h-4" /> Tambah Penanaman
            </Button>
          )
        }
      />

    <Modal open={!!census} onClose={()=>{if(!busy)setCensus(null);}} title="Sensus Bibit Aktual">
      {census&&<form onSubmit={saveCensus} className="space-y-4">
        {error&&<ErrorBanner message={error}/>}
        <p className="text-sm text-ink-secondary">{census.batch.batchCode} — catat jumlah kumulatif hasil hitungan. Jumlah yang sudah dipindah melalui menu Penanaman tidak boleh dikurangi. Isikan 0 hanya jika telah dipastikan.</p>
        {([['seedsSown','Benih disemai (opsional)',false],['successfulSeedlings','Bibit berhasil (kumulatif)',true],['failedSeedlings','Bibit gagal (opsional)',false],['transplantedSeedlings','Sudah dipindah (kumulatif)',true],['rejectedSeedlings','Bibit ditolak (kumulatif)',true]] as const).map(([key,label,required])=><Input key={key} label={label} type="number" step="1" min="0" max="10000000" required={required} disabled={busy} value={census[key]} onChange={e=>setCensus({...census,[key]:e.target.value})}/>)}
        <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setCensus(null)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan Sensus'}</Button></div>
      </form>}
    </Modal>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Tampilan penanaman">{([['tabel','Tabel'],['alur','Alur semai sampai panen']] as const).map(([key,text])=><Button key={key} variant={view===key?'primary':'outline'} aria-pressed={view===key} onClick={()=>setView(key)}>{text}</Button>)}</div>
      {view==='alur'&&<CropFlowBoard flows={cropFlows(nursery,cycles,forecastHarvests??[],getJakartaToday())} cropName={id=>crops.find(c=>c.id===id)?.varietyName??'Tanaman'} areaCode={id=>areaById.get(id)?.code??'—'} mayPlant={can('planting.manage')} mayHarvest={can('harvest.record')}/>}
      {view==='tabel'&&<>
      {can('nursery.manage')&&nursery.length>0&&<Select label="Hitung bibit per batch (opsional)" value="" onChange={e=>{const batch=nursery.find(x=>x.id===e.target.value);if(batch)openCensus(batch);}} options={[{value:'',label:'Pilih batch untuk mencatat hasil penghitungan'},...sources]}/>}
      <Card padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            aria-label="Filter status siklus"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'ACTIVE', label: 'Siklus Aktif' },
              { value: 'ALL', label: 'Semua Status' },
              ...(Object.keys(PLANTING_STATUS_LABELS) as PlantingStatus[]).map((s) => ({
                value: s,
                label: PLANTING_STATUS_LABELS[s],
              })),
            ]}
          />
          <div className="flex items-center justify-end text-xs text-ink-muted">
            {elsewhere > 0 ? <button type="button" className="text-forest underline min-h-[40px]" onClick={() => setStatusFilter('ALL')}>{elsewhere} hasil “{tools.query}” ada di status lain. Tampilkan semua status</button> : <>Menampilkan {filtered.length} siklus tanam</>}
          </div>
        </div>
      </Card>

      <Card padding="none" className="overflow-x-auto">
        {tools.bar}{tools.cards((c) => ({ title: `${areas.find((a) => a.id === c.areaId)?.code ?? '—'} · ${c.varietyNameSnapshot}`, amount: formatNumber(c.transplantedPlants) + ' tanaman', detail: <>{c.batchCode} · tanam {formatDateShort(c.transplantDate)}<br />Perkiraan panen {formatDateShort(c.originalEstimatedHarvestDate)}</>, badges: <Badge tone={c.status === 'GAGAL' ? 'danger' : c.status === 'SELESAI' ? 'neutral' : 'forest'}>{PLANTING_STATUS_LABELS[c.status]}</Badge> }))}<table className="w-full text-sm">
          <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
            <tr>{tools.head}
              <th className="text-left px-4 py-3 font-medium">Batch</th>
              <th className="text-right px-4 py-3 font-medium">Lubang</th>
              <th className="text-left px-4 py-3 font-medium">Area</th>
              <th className="text-left px-4 py-3 font-medium">Komoditas</th>
              <th className="text-left px-4 py-3 font-medium">Pindah Tanam</th>
              <th className="text-right px-4 py-3 font-medium">Tanaman Pindah</th>
              <th className="text-left px-4 py-3 font-medium">Est. Panen</th>
              <th className="text-right px-4 py-3 font-medium">Sisa Est. Neto</th>
              <th className="text-left px-4 py-3 font-medium">PIC</th>
              <th className="text-left px-4 py-3 font-medium">Status</th>
              <th className="text-left px-4 py-3 font-medium">Catatan</th>{tools.menuHead}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {tools.view.map((c) => (
              <tr key={c.id} {...tools.rowProps(c)}>{tools.cell(c)}
                <td className="px-4 py-2.5 font-semibold">{c.batchCode}<div className="text-xs font-normal">{nursery.find(b=>b.id===c.nurseryBatchId)?.batchCode}</div></td>
                <td className="px-4 py-2.5 text-right tabular-nums"><InlineEditableCell label={'Lubang terisi '+c.batchCode} kind="number" min={1} step={1} value={c.occupiedHoles} editable={inline(c)} onSave={v=>saveCell(c,{occupiedHoles:Number(v)})}>{formatNumber(c.occupiedHoles)}</InlineEditableCell></td>
                <td className="px-4 py-2.5"><InlineEditableCell label={'Area '+c.batchCode} value={c.areaId} options={areas.filter(a=>a.id===c.areaId||(!a.isArchived&&a.areaFunction!=='nursery'&&a.verificationStatus!=='provisional')).map(a=>({value:a.id,label:a.code}))} editable={inline(c)} onSave={v=>saveCell(c,{areaId:v})}>{areaById.get(c.areaId)?.code ?? '—'}</InlineEditableCell></td>
                <td className="px-4 py-2.5">{c.varietyNameSnapshot}</td>
                <td className="px-4 py-2.5"><InlineEditableCell label={'Tanggal pindah tanam '+c.batchCode} kind="date" value={c.transplantDate??''} editable={inline(c)} onSave={v=>saveCell(c,{transplantDate:v})}>{formatDateShort(c.transplantDate)}</InlineEditableCell></td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  <InlineEditableCell label={'Jumlah bibit '+c.batchCode} kind="number" min={1} step={1} value={c.transplantedPlants??''} editable={inline(c)} onSave={v=>saveCell(c,{transplantedPlants:Number(v)})}>{formatNumber(c.transplantedPlants)}</InlineEditableCell>
                </td>
                <td className="px-4 py-2.5">{formatDateShort(c.originalEstimatedHarvestDate)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">
                  {c.forecastComplete && c.originalEstimatedNetGrams !== null
                    ? formatKg((forecastRemaining(c,forecastHarvests??[])??0) / 1000)
                    : <Badge tone="warning">Belum lengkap</Badge>}
                </td>
                <td className="px-4 py-2.5 text-xs text-ink-secondary">
                  <InlineEditableCell label={'PIC '+c.batchCode} value={c.responsibleId} options={staff.filter(s=>s.isActive||s.id===c.responsibleId).map(s=>({value:s.id,label:s.fullName}))} editable={inline(c)&&['OWNER','MANAGER'].includes(currentUser.role)} onSave={v=>saveCell(c,{responsibleId:v})}>{staffById.get(c.responsibleId)?.fullName ?? '—'}</InlineEditableCell>
                </td>
                <td className="px-4 py-2.5">
                  <Badge
                    tone={
                      c.status === 'GAGAL'
                        ? 'danger'
                        : c.status === 'SELESAI'
                        ? 'neutral'
                        : c.status === 'SIAP_PANEN'
                        ? 'forest'
                        : c.status === 'MENDEKATI_PANEN'
                        ? 'warning'
                        : 'success'
                    }
                  >
                    {PLANTING_STATUS_LABELS[c.status]}
                  </Badge>
                </td>
                <td className="px-4 py-2.5"><InlineEditableCell label={'Catatan '+c.batchCode} required={false} value={c.notes??''} editable={inline(c)} onSave={v=>saveCell(c,{notes:v})}/></td>
                {tools.menuCell(c)}
              </tr>
            ))}{!filtered.length&&<tr><td colSpan={13} className="p-5 text-ink-secondary">Tidak ada siklus tanam untuk filter ini.</td></tr>}
          </tbody>
        </table>
      </Card>

      {tools.overlay}</>}
      {editing&&<OperationalRowEditor key={editing.row.id} selected={editing} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi berhasil disimpan.')}/>}
      <Modal open={modalOpen} onClose={() => {if(!busy)setModalOpen(false);}} title={target?'Edit '+target.batchCode:'Catat Pindah Tanam'} maxWidth="md">
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          {can('nursery.manage')&&<Select label="Asal Batch Semai (opsional)" value={form.nurseryBatchId} disabled={busy} onChange={e=>{
            const batch=nursery.find(x=>x.id===e.target.value);
            setForm({...form,nurseryBatchId:e.target.value,sourceUpdatedAt:batch?.updatedAt??'',cropVarietyId:batch?.cropVarietyId??'',sowingDate:batch?.sowingDate??''});
          }} options={[{value:'',label:'Tanpa batch semai'},...sources.filter(s=>s.available==null||s.available>0)]} hint="Pilih batch untuk mengisi komoditas dan tanggal semai otomatis. Batch yang belum dihitung tetap bisa dipakai."/>}
          {!crops.some(c=>c.isActive)&&<NoCrops/>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Komoditas / Varietas"
              value={form.cropVarietyId}
              onChange={(e) => setForm({ ...form, cropVarietyId: e.target.value,nurseryBatchId:"",sowingDate:"" })}
              options={[{value:'',label:'Pilih komoditas'},...crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName}))]} required disabled={busy||!!form.nurseryBatchId}
            />
            <Select
              label="Area Tanam"
              value={form.areaId}
              onChange={(e) => setForm({ ...form, areaId: e.target.value })}
              options={[{value:'',label:'Pilih meja produksi'},...areas
                .filter((a) => !a.isArchived && a.areaFunction === 'production' && a.verificationStatus==='verified' && a.capacityHoles!==null && (a.capacityHoles>a.occupiedHoles||a.id===target?.areaId))
                .map((a) => ({
                  value: a.id,
                  label: `${a.code} — tersisa ${a.capacityHoles !== null ? a.capacityHoles - a.occupiedHoles + (a.id===target?.areaId?target.occupiedHoles:0) : '?'} lubang`,
                }))]} required disabled={busy}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Lubang Tanam Terisi"
              hint="Jumlah lubang yang dipakai (bukan berat)."
              placeholder="Contoh: 800"
              type="number"
              min="1"
              max={free ?? undefined}
              error={overCapacity}
              value={form.occupiedHoles}
              onChange={(e) => setForm({ ...form, occupiedHoles: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Input label="Tanggal Pindah Tanam" type="date" max={getJakartaToday()} required disabled={busy} value={form.transplantDate} onChange={e=>setForm({...form,transplantDate:e.target.value})}/>{!form.transplantDate&&<button type="button" disabled={busy} className="mt-1 min-h-[32px] text-sm text-forest underline" onClick={()=>setForm({...form,transplantDate:getJakartaToday()})}>Isi hari ini</button>}</div>
            <Input label={form.nurseryBatchId?'Jumlah Bibit Dipindah':'Jumlah Tanaman Aktual (opsional)'} type="number" min="1" step="1" disabled={busy} required={!!form.nurseryBatchId} value={form.transplantedPlants} onChange={e=>setForm({...form,transplantedPlants:e.target.value})} hint={form.nurseryBatchId?'Wajib diisi sesuai jumlah yang dipindah kali ini.':'Kosongkan jika belum dihitung.'}/>
          </div>
          <MoreFields key={form.requestId} summary={`Penanggung jawab ${staff.find(x=>x.id===form.responsibleId)?.fullName??'belum dipilih'}${form.sowingDate?', semai '+formatDateShort(form.sowingDate):''}`}>
            <Input
              label="Tanggal Semai (opsional)"
              hint="Kosong jika tidak diketahui; batch semai akan mengisi tanggal."
              type="date"
              value={form.sowingDate}
              onChange={(e) => setForm({ ...form, sowingDate: e.target.value })}
              max={getJakartaToday()} disabled={busy||!!form.nurseryBatchId}
            />
          <Select
            label="Penanggung Jawab"
            value={form.responsibleId}
            onChange={(e) => setForm({ ...form, responsibleId: e.target.value })}
            options={staff.filter((s) => s.isActive).map((s) => ({ value: s.id, label: s.fullName }))}
          />
          <Textarea
            label="Catatan"
            placeholder="Contoh: penanaman sebagian meja atau kondisi khusus."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          </MoreFields>
          {target&&<ReasonField label="Alasan perubahan" value={reason} onChange={setReason} disabled={busy}/>}
          <div className="flex justify-end gap-2">
            <CancelButton disabled={busy} onClick={() => setModalOpen(false)}>Batal</CancelButton>
            <Button type="submit" disabled={busy}>{busy?"Menyimpan…":"Simpan Pindah Tanam"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default PlantingPage;
