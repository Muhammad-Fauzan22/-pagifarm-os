import { mayEditOperational } from '@/domain/operationalRows';
import { OperationalRowEditor } from '@/features/operational/OperationalRowEditor';
import type { OperationalRow } from '@/domain/operationalRows';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import type { Blocked } from '@/components/ui/RemoveDialog';
import { useRowTools } from '@/components/ui/useRowTools';
import { ReasonField } from '@/components/ui/ReasonField';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { createNurseryBatchV2Tx, editNurseryTx, removeProductionTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { calculateGerminationRate, calculateRemainingSeedlings } from '@/domain/calculations';
import { formatDateShort, formatNumber, formatPercent, getJakartaToday } from '@/utils/format';
import { Button,CancelButton, Card, ErrorBanner, Input, LoadingState, Modal, PageHeader, Select, Textarea} from '@/components/ui';
import type { NurseryBatch } from '@/types/entities';
import { NoCrops } from '@/components/ui/NoCrops';
import { generateId } from '@/utils/id';

const newForm = () => ({requestId:generateId(),sowingDate:'',cropVarietyId:'',nurseryAreaId:'',trayCount:'',seedLot:'',notes:''});
export const NurseryPage: React.FC = () => {
  const { currentUser, can, notify } = useApp(), navigate = useNavigate();
  const batches = useLiveQuery(() => db.nurseryBatches.toArray(), []);
  const crops = useLiveQuery(() => db.crops.toArray(), []);
  const cycles = useLiveQuery(() => db.plantingCycles.toArray(), []);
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
  const rows=(batches??[]).slice().sort((a,b)=>b.sowingDate.localeCompare(a.sowingDate));
  const openNew=()=>{setTarget(null);setForm(newForm());setError('');setOpen(true);};
  const blockedByPlanting=(row:NurseryBatch):Blocked|undefined=>{
    const linked=(cycles??[]).filter(c=>c.nurseryBatchId===row.id);if(!linked.length&&!row.transplantedSeedlings&&!row.actualTransplantDate)return undefined;
    const names=linked.map(c=>c.batchCode+' (meja '+(areas?.find(a=>a.id===c.areaId)?.code??'?')+')').join(', ');
    const free=linked.length>0&&linked.every(c=>c.recordingVersion===2&&c.status==='PINDAH_TANAM'&&mayEditOperational(currentUser,{kind:'planting',row:c}));
    return {text:'Bibitnya sudah dipindah ke meja tanam'+(names?': '+names:'')+'. '+(free?'Centang pilihan di bawah untuk menghapus keduanya.':'Hapus catatan di Penanaman itu dulu, baru semai ini.'),
      to:'/penanaman'+(linked.length===1?'?cari='+encodeURIComponent(linked[0].batchCode):''),toLabel:'Buka Penanaman',
      cascade:free?{label:names,run:async reason=>{
        for(const c of linked){const now=await db.plantingCycles.get(c.id);if(now)await removeProductionTx({kind:'planting',id:now.id,expectedUpdatedAt:now.updatedAt,reason},currentUser);}
        const fresh=await db.nurseryBatches.get(row.id);if(fresh)await removeProductionTx({kind:'nursery',id:fresh.id,expectedUpdatedAt:fresh.updatedAt,reason},currentUser);
      }}:undefined};
  };
  const tools=useRowTools<NurseryBatch>({name:'Persemaian', date:b=>b.sowingDate,create:can('nursery.manage')?openNew:undefined,rows,id:b=>b.id,label:b=>b.batchCode,open:edit,locked:(_,c)=>['Benih','Berhasil','Daya Kecambah','Dipindah','Sisa Bibit','Est. Pindah'].includes(c)?'Kolom “'+c+'” dihitung otomatis dari baki dan catatan pindah tanam.':c==='Kode'?'Kode dibuat otomatis dan tidak bisa diubah.':undefined,editable:row=>mayEditOperational(currentUser,{kind:'nursery',row}),
    remove:{note:'Batch dihapus dari daftar. Batch yang sudah dipakai pindah tanam tidak ikut terhapus. Riwayat tindakan tetap tersimpan.',
      blocked:row=>!mayEditOperational(currentUser,{kind:'nursery',row})?'Akun ini tidak berhak menghapus batch ini.':blockedByPlanting(row),
      run:(row,reason)=>removeProductionTx({kind:'nursery',id:row.id,expectedUpdatedAt:row.updatedAt,reason},currentUser)}});
  if(!batches||!crops||!areas)return <LoadingState/>;
  const cropById=new Map(crops.map(c=>[c.id,c]));
  const areaById=new Map(areas.map(a=>[a.id,a]));
  const nurseryAreas=areas.filter(a=>a.areaFunction==='nursery'&&!a.isArchived&&a.verificationStatus!=='provisional');
  const inline=(b:NurseryBatch)=>b.recordingVersion===2&&mayEditOperational(currentUser,{kind:'nursery',row:b});
  const saveCell=async(b:NurseryBatch,patch:Partial<{sowingDate:string;cropVarietyId:string;nurseryAreaId:string;trayCount:number;seedLot:string;notes:string}>)=>{
    await editNurseryTx({fields:{requestId:b.id,sowingDate:b.sowingDate,cropVarietyId:b.cropVarietyId,nurseryAreaId:b.nurseryAreaId,trayCount:b.trayCount??0,seedLot:b.seedLot??'',notes:b.notes??'',...patch},responsibleId:b.responsibleId,expectedUpdatedAt:b.updatedAt,reason:CELL_EDIT_REASON},currentUser);
  };
  const cropOptions=crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName})),areaOptions=nurseryAreas.map(a=>({value:a.id,label:a.code}));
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
    <PageHeader title="Persemaian & Pembibitan" subtitle="Catat jumlah baki semai aktual. Angka bibit yang belum diukur tetap kosong." actions={<>{can('planting.view')&&<Button variant="outline" onClick={()=>navigate('/penanaman?tampilan=alur')}>Alur sampai panen</Button>}{can('nursery.manage')&&<Button onClick={openNew}><Plus className="w-4 h-4"/> Tambah Semai</Button>}</>}/>
    <Card padding="none" className="overflow-x-auto">
      {tools.bar}{tools.cards(b=>({title:(cropById.get(b.cropVarietyId)?.varietyName??'—')+' · '+(areaById.get(b.nurseryAreaId)?.code??'—'),amount:formatNumber(calculateRemainingSeedlings(b.successfulSeedlings,b.transplantedSeedlings,b.rejectedSeedlings))+' bibit',detail:<>{b.batchCode} · disemai {formatDateShort(b.sowingDate)}<br/>Rencana pindah {formatDateShort(b.expectedTransplantDate)} · {formatNumber(b.trayCount)} baki</>}))}<table className="w-full text-sm whitespace-nowrap">
        <thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Kode','Tanggal Semai','Komoditas','Meja Semai','Baki','Benih','Berhasil','Daya Kecambah','Dipindah','Sisa Bibit','Est. Pindah','Lot Benih','Catatan'].map(h=><th key={h} className="text-left px-4 py-3 font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
        <tbody className="divide-y divide-line">{tools.view.map(b=><tr key={b.id} {...tools.rowProps(b)}>{tools.cell(b)}
          <td className="px-4 py-3 font-semibold">{b.batchCode}</td><td className="px-4 py-3"><InlineEditableCell label={'Tanggal semai '+b.batchCode} kind="date" value={b.sowingDate} editable={inline(b)} onSave={v=>saveCell(b,{sowingDate:v})}>{formatDateShort(b.sowingDate)}</InlineEditableCell></td>
          <td className="px-4 py-3"><InlineEditableCell label={'Komoditas '+b.batchCode} value={b.cropVarietyId} options={cropOptions} editable={inline(b)} onSave={v=>saveCell(b,{cropVarietyId:v})}>{cropById.get(b.cropVarietyId)?.varietyName??'—'}</InlineEditableCell></td>
          <td className="px-4 py-3"><InlineEditableCell label={'Meja semai '+b.batchCode} value={b.nurseryAreaId} options={areaOptions} editable={inline(b)} onSave={v=>saveCell(b,{nurseryAreaId:v})}>{areaById.get(b.nurseryAreaId)?.code??'—'}</InlineEditableCell></td>
          <td className="px-4 py-3 tabular-nums"><InlineEditableCell label={'Jumlah baki '+b.batchCode} kind="number" min={1} max={100000} step={1} value={b.trayCount??''} editable={inline(b)} onSave={v=>saveCell(b,{trayCount:Number(v)})}>{formatNumber(b.trayCount)}</InlineEditableCell></td>
          {[formatNumber(b.seedsSown),formatNumber(b.successfulSeedlings),formatPercent(calculateGerminationRate(b.successfulSeedlings,b.seedsSown)),formatNumber(b.transplantedSeedlings),formatNumber(calculateRemainingSeedlings(b.successfulSeedlings,b.transplantedSeedlings,b.rejectedSeedlings)),formatDateShort(b.expectedTransplantDate)].map((v,i)=><td key={i} className="px-4 py-3 tabular-nums">{v}</td>)}
          <td className="px-4 py-3"><InlineEditableCell label={'Lot benih '+b.batchCode} required={false} value={b.seedLot??''} editable={inline(b)} onSave={v=>saveCell(b,{seedLot:v})}/></td><td className="px-4 py-3"><InlineEditableCell label={'Catatan '+b.batchCode} required={false} value={b.notes??''} editable={inline(b)} onSave={v=>saveCell(b,{notes:v})}/></td>
        {tools.menuCell(b)}
        </tr>)}{!batches.length&&<tr><td colSpan={15} className="p-5 text-ink-secondary">Belum ada batch semai.</td></tr>}</tbody>
      </table>
    </Card>
    {tools.overlay}
    {editing&&<OperationalRowEditor key={editing.row.id} selected={editing} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi berhasil disimpan.')}/>}
      <Modal open={open} onClose={()=>{if(!busy)setOpen(false);}} title={target?'Edit '+target.batchCode:'Catat Batch Persemaian'}>
      <form onSubmit={save} className="space-y-4">
        {error&&<ErrorBanner message={error}/>}
        <div><Input label="Tanggal Semai" type="date" max={getJakartaToday()} value={form.sowingDate} onChange={e=>setForm({...form,sowingDate:e.target.value})} required disabled={busy}/>{!form.sowingDate&&<button type="button" disabled={busy} className="mt-1 min-h-[32px] text-sm text-forest underline" onClick={()=>setForm({...form,sowingDate:getJakartaToday()})}>Isi hari ini</button>}</div>
        {!cropOptions.length&&<NoCrops/>}
        <Select label="Komoditas" value={form.cropVarietyId} onChange={e=>setForm({...form,cropVarietyId:e.target.value})} options={[{value:'',label:'Pilih komoditas'},...crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName}))]} required disabled={busy}/>
        <Select label="Meja Semai" value={form.nurseryAreaId} onChange={e=>setForm({...form,nurseryAreaId:e.target.value})} options={[{value:'',label:'Pilih meja semai'},...nurseryAreas.map(a=>({value:a.id,label:a.code+' — '+a.name}))]} required disabled={busy}/>
        <Input label="Jumlah Baki" type="number" min="1" max="100000" step="1" value={form.trayCount} onChange={e=>setForm({...form,trayCount:e.target.value})} required disabled={busy} placeholder="Jumlah aktual"/>
        <Input label="Lot Benih (opsional)" maxLength={120} value={form.seedLot} onChange={e=>setForm({...form,seedLot:e.target.value})} disabled={busy}/>
        <Textarea label="Catatan (opsional)" maxLength={500} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} disabled={busy}/>
        {target&&<Select label="Penanggung Jawab" required value={pic} options={(staff??[]).filter(x=>x.isActive).map(x=>({value:x.id,label:x.fullName}))} onChange={e=>setPic(e.target.value)}/>}
        {target&&<ReasonField label="Alasan perubahan" value={reason} onChange={setReason} disabled={busy}/>}
        {!nurseryAreas.length&&<ErrorBanner message="Meja semai valid belum tersedia. Tambahkan dulu di menu Data Kebun."/>}
        <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setOpen(false)}>Batal</CancelButton><Button type="submit" disabled={busy||!nurseryAreas.length}>{busy?'Menyimpan…':'Simpan Semai'}</Button></div>
      </form>
    </Modal>
  </div>;
};
export default NurseryPage;
