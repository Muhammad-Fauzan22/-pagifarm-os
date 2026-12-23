import { mayEditOperational } from '@/domain/operationalRows';
import { ProductionActions } from '@/features/operational/ProductionActions';
import { OperationalRowEditor } from '@/features/operational/OperationalRowEditor';
import type { OperationalRow } from '@/domain/operationalRows';
import { selectableRow } from '@/components/ui/selectableRow';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createNurseryBatchV2Tx, editNurseryTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { calculateGerminationRate, calculateRemainingSeedlings } from '@/domain/calculations';
import { formatDateShort, formatNumber, formatPercent, getJakartaToday } from '@/utils/format';
import { Button, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select, Textarea } from '@/components/ui';
import type { NurseryBatch } from '@/types/entities';
import { generateId } from '@/utils/id';

const newForm = () => ({requestId:generateId(),sowingDate:'',cropVarietyId:'',nurseryAreaId:'',trayCount:'',seedLot:'',notes:''});
export const NurseryPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const batches = useLiveQuery(() => db.nurseryBatches.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const areas = useLiveQuery(() => db.areas.toArray(), []);
  const [editing,setEditing]=useState<OperationalRow|null>(null);
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [form,setForm]=useState(newForm);
  const staff=useLiveQuery(()=>db.staff.toArray(),[]);
  const [target,setTarget]=useState<NurseryBatch|null>(null);
  const [reason,setReason]=useState(''),[pic,setPic]=useState('');
  function edit(row:NurseryBatch){
    if(!mayEditOperational(currentUser,{kind:'nursery',row})||row.recordingVersion!==2)return setEditing({kind:'nursery',row});
    setTarget(row);setReason('');setPic(row.responsibleId);setError('');
    setForm({requestId:row.id,sowingDate:row.sowingDate,cropVarietyId:row.cropVarietyId,nurseryAreaId:row.nurseryAreaId,trayCount:String(row.trayCount??''),seedLot:row.seedLot??'',notes:row.notes??''});
    setOpen(true);
  }
  if(!batches||!crops||!areas)return <LoadingState/>;
  const cropById=new Map(crops.map(c=>[c.id,c]));
  const areaById=new Map(areas.map(a=>[a.id,a]));
  const nurseryAreas=areas.filter(a=>a.areaFunction==='nursery'&&!a.isArchived&&a.verificationStatus!=='provisional');
  const save=async(e:React.FormEvent)=>{
    e.preventDefault(); if(busy)return;setError('');setBusy(true);
    try{
      const fields={...form,trayCount:Number(form.trayCount)};
      if(target) await editNurseryTx({fields,responsibleId:pic,expectedUpdatedAt:target.updatedAt,reason},currentUser);
      else await createNurseryBatchV2Tx(fields,currentUser);
      notify('Batch semai berhasil dicatat.');setOpen(false);
    }catch(err){setError(err instanceof Error?err.message:'Gagal mencatat semai.');}
    finally{setBusy(false);}
  };
  return <div className="space-y-5">
    <PageHeader title="Persemaian & Pembibitan" subtitle="Catat jumlah baki semai aktual. Angka bibit yang belum diukur tetap kosong." actions={can('nursery.manage')&&<Button onClick={()=>{setTarget(null);setForm(newForm());setError('');setOpen(true);}}><Plus className="w-4 h-4"/> Tambah Semai</Button>}/>
    <Card padding="none" className="overflow-x-auto">
      <table className="w-full text-sm whitespace-nowrap">
        <thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{['Kode','Tanggal Semai','Komoditas','Meja Semai','Baki','Benih','Berhasil','Daya Kecambah','Dipindah','Sisa Bibit','Est. Pindah','Aksi'].map(h=><th key={h} className={"text-left px-4 py-3 font-medium "+(h==="Aksi"?"sticky right-0 bg-canvas z-10":"")}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{batches.slice().sort((a,b)=>b.sowingDate.localeCompare(a.sowingDate)).map(b=><tr key={b.id} {...selectableRow('Buka '+ b.batchCode,()=>edit(b),true)}>
          <td className="px-4 py-3 font-semibold">{b.batchCode}</td><td className="px-4 py-3">{formatDateShort(b.sowingDate)}</td><td className="px-4 py-3">{cropById.get(b.cropVarietyId)?.varietyName??'—'}</td><td className="px-4 py-3">{areaById.get(b.nurseryAreaId)?.code??'—'}</td>
          {[formatNumber(b.trayCount),formatNumber(b.seedsSown),formatNumber(b.successfulSeedlings),formatPercent(calculateGerminationRate(b.successfulSeedlings,b.seedsSown)),formatNumber(b.transplantedSeedlings),formatNumber(calculateRemainingSeedlings(b.successfulSeedlings,b.transplantedSeedlings,b.rejectedSeedlings)),formatDateShort(b.expectedTransplantDate)].map((v,i)=><td key={i} className="px-4 py-3 tabular-nums">{v}</td>)}
        <ProductionActions item={{kind:'nursery',row:b}} onEdit={()=>edit(b)}/>
        </tr>)}{!batches.length&&<tr><td colSpan={12} className="p-5 text-ink-secondary">Belum ada batch semai.</td></tr>}</tbody>
      </table>
    </Card>
    {editing&&<OperationalRowEditor key={editing.row.id} selected={editing} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi berhasil disimpan.')}/>}
      <Modal open={open} onClose={()=>{if(!busy)setOpen(false);}} title={target?'Edit '+target.batchCode:'Catat Batch Persemaian'}>
      <form onSubmit={save} className="space-y-4">
        {error&&<ErrorBanner message={error}/>}
        <Input label="Tanggal Semai" type="date" max={getJakartaToday()} value={form.sowingDate} onChange={e=>setForm({...form,sowingDate:e.target.value})} required disabled={busy}/>
        <Select label="Komoditas" value={form.cropVarietyId} onChange={e=>setForm({...form,cropVarietyId:e.target.value})} options={[{value:'',label:'Pilih komoditas'},...crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName}))]} required disabled={busy}/>
        <Select label="Meja Semai" value={form.nurseryAreaId} onChange={e=>setForm({...form,nurseryAreaId:e.target.value})} options={[{value:'',label:'Pilih meja semai'},...nurseryAreas.map(a=>({value:a.id,label:a.code+' — '+a.name}))]} required disabled={busy}/>
        <Input label="Jumlah Baki" type="number" min="1" max="100000" step="1" value={form.trayCount} onChange={e=>setForm({...form,trayCount:e.target.value})} required disabled={busy} placeholder="Jumlah aktual"/>
        <Input label="Lot Benih (opsional)" maxLength={120} value={form.seedLot} onChange={e=>setForm({...form,seedLot:e.target.value})} disabled={busy}/>
        <Textarea label="Catatan (opsional)" maxLength={500} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} disabled={busy}/>
        {target&&<Select label="Penanggung Jawab" required value={pic} options={(staff??[]).filter(x=>x.isActive).map(x=>({value:x.id,label:x.fullName}))} onChange={e=>setPic(e.target.value)}/>}
        {target&&<Textarea label="Alasan perubahan (minimal 5 karakter)" required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>}
        {!nurseryAreas.length&&<ErrorBanner message="Meja semai valid belum tersedia. Cek master area sebelum mencatat."/>}
        <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Batal</Button><Button type="submit" disabled={busy||!nurseryAreas.length}>{busy?'Menyimpan…':'Simpan Semai'}</Button></div>
      </form>
    </Modal>
  </div>;
};
export default NurseryPage;
