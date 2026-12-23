import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {editOperationalRowTx} from '@/repositories/local/store';
import {mayEditOperational,operationalCode,type OperationalRow,type OperationalEditInput} from '@/domain/operationalRows';
import {ReasonField} from '@/components/ui/ReasonField';
import type {StaffProfile} from '@/types/entities';
import {Button,Modal,Select,Input,Textarea,ErrorBanner} from '@/components/ui';
export function OperationalRowEditor({selected,actor,onClose,onSaved}:{selected:OperationalRow;actor:StaffProfile;onClose:()=>void;onSaved:()=>void}){
 const {kind,row}=selected;
 const staff=useLiveQuery(()=>db.staff.toArray(),[]);
 const [notes,setNotes]=useState(row.notes??''),[pic,setPic]=useState(row.responsibleId);
 const [lot,setLot]=useState(selected.kind==='nursery'?selected.row.seedLot??'':'');
 const [trays,setTrays]=useState(selected.kind==='nursery'?selected.row.trayCount?.toString()??'':'');
 const [size,setSize]=useState(selected.kind==='packing'?String(selected.row.packSizeGrams):''),[count,setCount]=useState(selected.kind==='packing'?String(selected.row.packCount):''),[loss,setLoss]=useState(selected.kind==='packing'?String(selected.row.lossWeightGrams):'');
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const can=mayEditOperational(actor,selected),locked=!can||busy;
 const save=async(e:FormEvent)=>{e.preventDefault();if(!can||busy)return;setBusy(true);setError('');try{
  const base={id:row.id,expectedUpdatedAt:row.updatedAt??row.createdAt,reason};const fields={notes,responsibleId:pic};
  let payload:OperationalEditInput;
  if(kind==='nursery')payload={...base,kind,fields:{...fields,seedLot:lot,trayCount:trays.trim()?Number(trays):null}};
  else if(kind==='packing')payload={...base,kind,fields:{...fields,quantity:{packSizeGrams:Number(size),packCount:Number(count),lossWeightGrams:Number(loss)}}};
  else payload={...base,kind,fields};
  await editOperationalRowTx(payload,actor);onSaved();onClose();
 }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan perubahan.');}finally{setBusy(false);}};
 return <Modal open onClose={()=>{if(!busy)onClose();}} title={(can?'Koreksi ':'Detail ')+operationalCode(selected)}>
 <form onSubmit={save} className="space-y-4">{error&&<ErrorBanner message={error}/>}
 <p className="text-sm text-ink-secondary">Koreksi catatan dan penanggung jawab dicatat pada audit. Data terkait stok, alokasi bibit, siklus, dan estimasi asli tidak diubah otomatis.</p>
 {kind==='nursery'&&<><Input label="Lot benih" value={lot} onChange={e=>setLot(e.target.value)} disabled={locked}/><Input label="Jumlah baki aktual" type="number" min="1" step="1" value={trays} onChange={e=>setTrays(e.target.value)} disabled={locked}/><p className="text-xs text-ink-secondary">Jumlah bibit diperbaiki melalui menu Penanaman, bagian Hitung bibit.</p></>}
 {kind==='planting'&&<p className="text-sm">Tanaman: {selected.row.varietyNameSnapshot} · Lubang terisi: {selected.row.occupiedHoles}. Perubahan alokasi membutuhkan rekonsiliasi terpisah.</p>}
 {kind==='harvest'&&<p className="text-sm">Bruto {selected.row.grossWeightGrams} g · Layak jual {selected.row.saleableWeightGrams} g. Koreksi berat/stok memerlukan transaksi kompensasi.</p>}
 {kind==='packing'&&<><Input label="Ukuran kemasan (g)" value={size} onChange={e=>setSize(e.target.value)} type="number" min="1" step="1" required disabled={locked}/><Input label="Jumlah kemasan" type="number" min="1" step="1" required value={count} onChange={e=>setCount(e.target.value)} disabled={locked}/><Input label="Susut (g)" type="number" min="0" step="1" required value={loss} onChange={e=>setLoss(e.target.value)} disabled={locked}/><p className="text-xs text-ink-secondary">Kuantitas dapat dikoreksi untuk batch pengemasan terakhir dari panen ini; batch lebih lama memerlukan rekonsiliasi.</p></>}
 <Select label="Penanggung jawab" value={pic} disabled={locked||!['OWNER','MANAGER'].includes(actor.role)} onChange={e=>setPic(e.target.value)} options={[...((staff??[]).some(s=>s.id===row.responsibleId)?[]:[{value:row.responsibleId,label:'PIC tercatat'}]),...(staff??[]).filter(s=>s.isActive||s.id===row.responsibleId).map(s=>({value:s.id,label:s.fullName}))]}/>
 <Textarea label="Catatan" value={notes} onChange={e=>setNotes(e.target.value)} disabled={locked} maxLength={500}/>
 {can&&<ReasonField label="Alasan koreksi" value={reason} onChange={setReason} disabled={busy}/>}
 <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>{can?'Batal':'Tutup'}</Button>{can&&<Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan Koreksi'}</Button>}</div>
 </form></Modal>;
}
