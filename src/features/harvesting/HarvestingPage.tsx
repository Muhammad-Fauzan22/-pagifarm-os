import { MissingData } from '@/components/ui/MissingData';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import { mayEditOperational } from '@/domain/operationalRows';
import { OperationalRowEditor } from '@/features/operational/OperationalRowEditor';
import type { OperationalRow } from '@/domain/operationalRows';
import { useRowTools } from '@/components/ui/useRowTools';
import { ReasonField } from '@/components/ui/ReasonField';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { removeHarvestTx, recordHarvestV2Tx, postPendingHarvestStockTx, editHarvestTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { gradeDisposition, calculateGradeMass, gramsFromKg, harvestGrades, gradeLabels, type GradeWeights, type HarvestGrade } from '@/domain/productionV2';
import { formatDateShort, formatKg, formatNumber, formatPercent, getJakartaToday } from '@/utils/format';
import { Badge, Button,CancelButton, Card, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select, Textarea} from '@/components/ui';
import type { HarvestRecord } from '@/types/entities';
import { generateId } from '@/utils/id';

const newForm=()=>({requestId:generateId(),plantingCycleId:'',harvestDate:getJakartaToday(),weights:{A:'',B:'',OFF:'',ROMPESAN:''} as Record<HarvestGrade,string>,inventoryItemId:'',closeCycle:false,notes:''});
const kg=(g:number|null|undefined)=>g==null?'—':formatKg(g/1000,3);
/** Bagian grade A dan B dari berat bruto. */
const gradeText=(w:GradeWeights|null|undefined)=>{const all=w?harvestGrades.reduce((s,k)=>s+w[k],0):0;return w&&all?'Grade A '+formatPercent(w.A/all*100)+' · Grade B '+formatPercent(w.B/all*100):undefined;};
const bucketLabels={saleable:'Layak jual',reject:'Tidak layak',loss:'Rompesan dan susut'};
export const HarvestingPage: React.FC=()=>{
  const {currentUser,can,notify}=useApp();
  const [editing,setEditing]=useState<OperationalRow|null>(null);
  const [params,setParams]=useSearchParams();
  const harvests=useLiveQuery(()=>db.harvestRecords.toArray(),[]);
  const cycles=useLiveQuery(()=>db.plantingCycles.toArray(),[]);
  const areas=useLiveQuery(()=>db.areas.toArray(),[]);
  const items=useLiveQuery(()=>db.inventoryItems.toArray(),[]);
  const settings=useLiveQuery(()=>db.settings.toArray(),[]);
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [form,setForm]=useState(newForm);
  const [target,setTarget]=useState<HarvestRecord|null>(null),[reason,setReason]=useState(''),[pic,setPic]=useState('');
  const staff=useLiveQuery(()=>db.staff.toArray(),[]);
  const [pending,setPending]=useState<HarvestRecord|null>(null),[stockId,setStockId]=useState('');
  useEffect(()=>{
    if(params.get('action')==='new'&&can('harvest.record')&&cycles){
      const area=params.get('area'),here=area?cycles.filter(c=>c.areaId===area&&!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL'):[];
      setTarget(null);setForm({...newForm(),plantingCycleId:here.length===1?here[0].id:''});setError('');setOpen(true);
      const next=new URLSearchParams(params);next.delete('action');next.delete('area');setParams(next,{replace:true});
    }
  },[params,setParams,can,cycles]);
  const rows=(harvests??[]).slice().sort((a,b)=>b.harvestDate.localeCompare(a.harvestDate));
  const openNew=()=>{setTarget(null);setForm(newForm());setError('');setOpen(true);};
  const tools=useRowTools<HarvestRecord>({name:'Panen', date:h=>h.harvestDate,create:can('harvest.record')?openNew:undefined,rows,id:h=>h.id,label:h=>h.harvestCode,open:edit,locked:(_,c)=>['Bruto','Layak Jual','Tidak Layak','Susut'].includes(c)?'Kolom “'+c+'” dihitung otomatis dari berat tiap grade.':['Batch / Area','Tanaman'].includes(c)?'Kolom “'+c+'” mengikuti catatan tanam yang dipanen.':undefined,editable:row=>mayEditOperational(currentUser,{kind:'harvest',row}),
    remove:{note:'Saldo stok dikoreksi jika panen sudah masuk stok. Panen yang sudah dikemas atau stoknya tidak cukup tidak ikut terhapus. Riwayat tindakan tetap tersimpan.',
      blocked:row=>!mayEditOperational(currentUser,{kind:'harvest',row})?'Akun ini tidak berhak menghapus panen ini.':row.recordingVersion!==2?'Catatan ini dibuat di versi aplikasi yang lama, jadi tidak bisa dihapus dari sini.':undefined,
      confirm:row=>row.cycleClosed?'Saya memastikan siklus tanam yang ditutup panen ini dibuka kembali sebagai Siap Panen.':undefined,
      order:(a,b)=>b.createdAt.localeCompare(a.createdAt),
      run:(row,reason)=>removeHarvestTx({id:row.id,expectedUpdatedAt:row.updatedAt??row.createdAt,reason,reopenCycle:!!row.cycleClosed},currentUser)}});
  if(!harvests||!cycles||!areas||!items||!settings)return <LoadingState/>;
  const active=cycles.filter(c=>!c.isArchived&&!['SELESAI','GAGAL'].includes(c.status));
  const areaById=new Map(areas.map(a=>[a.id,a]));
  const cycleById=new Map(cycles.map(c=>[c.id,c]));
  const eligibleItems=items.filter(i=>i.isActive&&i.category==='HASIL_PANEN'&&['gram','kg'].includes(i.unit));
  const disposition=gradeDisposition(target?.gradeDisposition??settings[0]?.harvestGradeDisposition);
  function edit(h:HarvestRecord){
    if(!mayEditOperational(currentUser,{kind:'harvest',row:h})||h.recordingVersion!==2||!h.gradeWeights||!h.gradeDisposition)return setEditing({kind:'harvest',row:h});
    setTarget(h);setReason('');setPic(h.responsibleId);setError('');
    setForm({requestId:h.id,plantingCycleId:h.plantingCycleId,harvestDate:h.harvestDate,weights:Object.fromEntries(harvestGrades.map(k=>[k,String(h.gradeWeights![k]/1000)])) as Record<HarvestGrade,string>,inventoryItemId:h.inventoryItemId??'',closeCycle:!!h.cycleClosed,notes:h.notes??''});
    setOpen(true);
  }
  const inline=(h:HarvestRecord)=>h.recordingVersion===2&&!!h.gradeWeights&&!!h.gradeDisposition&&mayEditOperational(currentUser,{kind:'harvest',row:h});
  const saveCell=async(h:HarvestRecord,patch:{notes?:string;harvestDate?:string;gradeWeights?:GradeWeights})=>{await editHarvestTx({id:h.id,expectedUpdatedAt:h.updatedAt??h.createdAt,reason:CELL_EDIT_REASON,harvestDate:h.harvestDate,gradeWeights:h.gradeWeights as GradeWeights,notes:h.notes??'',responsibleId:h.responsibleId,...patch},currentUser);};
  let gradeWeights:GradeWeights|undefined,totals:ReturnType<typeof calculateGradeMass>|undefined;
  try{gradeWeights=Object.fromEntries(harvestGrades.map(k=>[k,gramsFromKg(form.weights[k])])) as GradeWeights;totals=calculateGradeMass(gradeWeights,disposition);}catch{/* Invalid input must not become zero. */}
  const savePending=async(e:React.FormEvent)=>{e.preventDefault();if(!pending||busy)return;setBusy(true);setError('');try{await postPendingHarvestStockTx({harvestId:pending.id,inventoryItemId:stockId},currentUser);notify('Panen sudah masuk stok.');setPending(null);}catch(err){setError(err instanceof Error?err.message:'Gagal memasukkan ke stok.');}finally{setBusy(false);}};
  const totalGross=tools.dated.reduce((s,h)=>s+h.grossWeightGrams,0);
  const totalSaleable=tools.dated.reduce((s,h)=>s+h.saleableWeightGrams,0);
  const graded=tools.dated.filter(h=>h.gradeWeights),gradeTotals=Object.fromEntries(harvestGrades.map(k=>[k,graded.reduce((s,h)=>s+h.gradeWeights![k],0)])) as GradeWeights;
  const save=async(e:React.FormEvent)=>{
    e.preventDefault();if(busy)return;setError('');
    if(!gradeWeights||!totals||totals.grossWeightGrams<=0){setError('Isi berat valid lebih dari nol. Gunakan maksimal 3 desimal kg.');return;}
    setBusy(true);
    try{
      const record=target?await editHarvestTx({id:target.id,expectedUpdatedAt:target.updatedAt??target.createdAt,reason,harvestDate:form.harvestDate,gradeWeights,notes:form.notes,responsibleId:pic},currentUser):await recordHarvestV2Tx({requestId:form.requestId,plantingCycleId:form.plantingCycleId,harvestDate:form.harvestDate,gradeWeights,inventoryItemId:form.inventoryItemId||null,closeCycle:form.closeCycle,notes:form.notes},currentUser);
      notify(target?'Koreksi panen tersimpan.':record.inventoryPosted?'Panen tersimpan dan masuk stok.':'Panen tersimpan. Stok belum bertambah.');setOpen(false);
    }catch(err){setError(err instanceof Error?err.message:'Gagal mencatat panen.');}finally{setBusy(false);}
  };
  return <div className="space-y-5">
    <PageHeader title="Realisasi Panen" subtitle="Catat berat panen per grade, lalu masukkan yang layak jual ke stok." actions={can('harvest.record')&&<Button onClick={openNew}><Plus className="w-4 h-4"/> Catat Panen</Button>}/>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3"><KpiCard label="Total Panen Bruto" value={formatKg(totalGross/1000,1)}/><KpiCard label="Total Layak Jual" value={formatKg(totalSaleable/1000,1)} sublabel={gradeText(gradeTotals)} tone="success"/><KpiCard label="Bagian Tidak Layak" value={formatPercent(totalGross?tools.dated.reduce((s,h)=>s+h.rejectedWeightGrams,0)/totalGross*100:null)}/><KpiCard label="Rompesan dan Susut" value={formatPercent(totalGross?tools.dated.reduce((s,h)=>s+h.lossWeightGrams,0)/totalGross*100:null)}/></div>
    <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(h=>({title:(areaById.get(h.areaId)?.code??'—')+' · '+(cycleById.get(h.plantingCycleId)?.varietyNameSnapshot??h.harvestCode),amount:kg(h.saleableWeightGrams),detail:formatDateShort(h.harvestDate)+' · bruto '+kg(h.grossWeightGrams)+' · '+h.harvestCode,badges:<Badge tone={h.inventoryPosted?'success':'warning'}>{h.inventoryPosted?'Masuk stok':'Belum masuk stok'}</Badge>,action:h.recordingVersion===2&&!h.inventoryPosted&&h.saleableWeightGrams>0&&can('inventory.manage')&&<Button size="sm" variant="outline" onClick={()=>{setError('');setStockId('');setPending(h);}}>Masukkan ke stok</Button>}))}<table className="w-full text-sm whitespace-nowrap">
      <thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Kode','Tanggal','Batch / Area','Tanaman','Grade A','Grade B','Off Grade','Rompesan','Bruto','Layak Jual','Tidak Layak','Susut','Stok','Catatan'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
      <tbody className="divide-y divide-line">{tools.view.map(h=><tr key={h.id} {...tools.rowProps(h)}>{tools.cell(h)}
        <td className="px-4 py-3 font-semibold">{h.harvestCode}</td><td className="px-4 py-3"><InlineEditableCell label={'Tanggal panen '+h.harvestCode} kind="date" value={h.harvestDate} editable={inline(h)} onSave={v=>saveCell(h,{harvestDate:v})}>{formatDateShort(h.harvestDate)}</InlineEditableCell></td><td className="px-4 py-3">{cycleById.get(h.plantingCycleId)?.batchCode??'—'} · {areaById.get(h.areaId)?.code??'—'}</td><td className="px-4 py-3">{formatNumber(h.harvestedPlants)}</td>
        {harvestGrades.map(k=><td key={k} className="px-4 py-3"><InlineEditableCell label={'Grade '+k+' (kg) '+h.harvestCode} kind="number" min={0} step={0.001} value={h.gradeWeights?h.gradeWeights[k]/1000:''} editable={inline(h)} onSave={v=>saveCell(h,{gradeWeights:{...h.gradeWeights,[k]:gramsFromKg(v)} as GradeWeights})}>{kg(h.gradeWeights?.[k])}</InlineEditableCell></td>)}{[h.grossWeightGrams,h.saleableWeightGrams,h.rejectedWeightGrams,h.lossWeightGrams].map((g,i)=><td key={i} className="px-4 py-3">{kg(g)}</td>)}
        <td className="px-4 py-3"><Badge tone={h.inventoryPosted?'success':'warning'}>{h.recordingVersion===2?(h.inventoryPosted?'Sudah masuk stok':h.saleableWeightGrams===0?'Tidak ada layak jual':'Belum masuk stok'):(h.inventoryPosted?'Sudah masuk stok':'Belum masuk stok')}</Badge>{h.recordingVersion===2&&!h.inventoryPosted&&h.saleableWeightGrams>0&&can('inventory.manage')&&<div className="mt-2"><Button variant="outline" onClick={()=>{setError('');setStockId('');setPending(h);}}>Masukkan ke stok</Button></div>}</td>
        <td className="px-4 py-3"><InlineEditableCell label={'Catatan '+h.harvestCode} required={false} value={h.notes??''} editable={inline(h)} onSave={v=>saveCell(h,{notes:v})}/></td>
        {tools.menuCell(h)}
      </tr>)}{!harvests.length&&<tr><td colSpan={16} className="p-5 text-ink-secondary">Belum ada realisasi panen.</td></tr>}</tbody>
    </table></Card>
    {tools.overlay}
    {editing&&<OperationalRowEditor key={editing.row.id} selected={editing} actor={currentUser} onClose={()=>setEditing(null)} onSaved={()=>notify('Koreksi berhasil disimpan.')}/>}
      <Modal open={open} onClose={()=>{if(!busy)setOpen(false);}} title={target?"Edit "+target.harvestCode:"Catat Realisasi Panen"}>
      <form onSubmit={save} className="space-y-4">
        {error&&<ErrorBanner message={error}/>}
        {!target&&!active.length&&<MissingData text="Belum ada tanaman yang bisa dipanen. Catat pindah tanamnya dulu." to={can('planting.view')?'/penanaman':undefined} label="Buka Penanaman"/>}
        <Select label="Siklus Tanam" required disabled={busy||!!target} value={form.plantingCycleId} onChange={e=>setForm({...form,plantingCycleId:e.target.value})} options={[{value:'',label:'Pilih siklus'},...cycles.filter(c=>active.includes(c)||c.id===target?.plantingCycleId).map(c=>({value:c.id,label:c.batchCode+' — '+(areaById.get(c.areaId)?.code??'')+' ('+c.varietyNameSnapshot+')'}))]}/>
        <Input label="Tanggal Panen" type="date" max={getJakartaToday()} required disabled={busy} value={form.harvestDate} onChange={e=>setForm({...form,harvestDate:e.target.value})}/>
        <p className="text-xs text-ink-secondary">Masukkan kg aktual. Kosong berarti tidak ada berat pada grade tersebut. Jumlah tanaman tidak diperkirakan dari berat.</p>
        <div className="grid grid-cols-2 gap-3">{harvestGrades.map(k=><Input key={k} label={gradeLabels[k]+' (kg)'} inputMode="decimal" placeholder="0" disabled={busy} value={form.weights[k]} hint={bucketLabels[disposition[k]]} onChange={e=>setForm({...form,weights:{...form.weights,[k]:e.target.value}})}/>)}</div>
        <Card className="grid grid-cols-2 gap-2 text-sm">{[['Bruto',totals?.grossWeightGrams],['Layak jual',totals?.saleableWeightGrams],['Tidak layak',totals?.rejectedWeightGrams],['Rompesan dan susut',totals?.lossWeightGrams]].map(([label,g])=><div key={String(label)}>{label}: <strong>{kg(g as number|undefined)}</strong></div>)}{gradeText(gradeWeights)&&<div className="col-span-2 text-ink-secondary">{gradeText(gradeWeights)}</div>}</Card>
        {!target?<Select label="Stok tujuan (opsional)" disabled={busy} value={form.inventoryItemId} onChange={e=>setForm({...form,inventoryItemId:e.target.value})} options={[{value:'',label:'Simpan dulu, stok belum ditambah'},...eligibleItems.map(i=>({value:i.id,label:i.name+' · stok '+kg(i.currentStock*(i.unit==='kg'?1000:1))}))]} hint="Pilih hanya item hasil panen yang benar. Berat layak jual akan masuk stok item tersebut. Konversi ke satuan gudang otomatis."/>:<p className="text-sm">Stok tujuan: {items.find(i=>i.id===target.inventoryItemId)?.name??"Belum masuk stok"}. Koreksi berat layak jual mengubah saldo sebesar selisih aktual.</p>}
        <label className="flex gap-2 items-start text-sm"><input type="checkbox" disabled={busy||!!target} checked={form.closeCycle} onChange={e=>setForm({...form,closeCycle:e.target.checked})}/>Tutup siklus hanya jika seluruh tanaman di area siklus telah selesai.</label>
        <Textarea label="Catatan (opsional)" maxLength={500} disabled={busy} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
        {target&&<>
          <Select label="Penanggung Jawab" value={pic} disabled={busy||!["OWNER","MANAGER"].includes(currentUser.role)} onChange={e=>setPic(e.target.value)} options={(staff??[]).filter(s=>s.isActive||s.id===pic).map(s=>({value:s.id,label:s.fullName}))}/>
          <ReasonField label="Alasan koreksi" value={reason} onChange={setReason} disabled={busy}/>
        </>}
        <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setOpen(false)}>Batal</CancelButton><Button type="submit" disabled={busy||(!target&&!active.length)||(!!target&&reason.trim().length<5)}>{busy?'Menyimpan…':target?'Simpan Koreksi':'Simpan Panen'}</Button></div>
      </form>
    </Modal>
    <Modal open={!!pending} onClose={()=>{if(!busy)setPending(null);}} title="Masukkan panen ke stok">
      {pending&&<form className="space-y-4" onSubmit={savePending}>
        {error&&<ErrorBanner message={error}/>}
        <p className="text-sm">{pending.harvestCode}: {kg(pending.saleableWeightGrams)} berat layak jual. Mutasi dicatat pada hari ini, dengan keterangan tanggal panennya.</p>
        <Select label="Item Stok Tujuan" required disabled={busy} value={stockId} onChange={e=>setStockId(e.target.value)} options={[{value:'',label:'Pilih item yang benar'},...eligibleItems.map(i=>({value:i.id,label:i.name+' · stok '+kg(i.currentStock*(i.unit==='kg'?1000:1))}))]}/>
        <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setPending(null)}>Batal</CancelButton><Button type="submit" disabled={busy||!stockId}>{busy?'Menyimpan…':'Masukkan ke stok'}</Button></div>
      </form>}
    </Modal>
  </div>;
};
export default HarvestingPage;
