import {createPortal} from 'react-dom';
import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {Button, Modal, Textarea, ErrorBanner} from '@/components/ui';
import {RowActionButton} from '@/components/ui/RowActionButton';
import {mayEditOperational,operationalCode,type OperationalRow} from '@/domain/operationalRows';
import {removeProductionTx,removeHarvestTx} from '@/repositories/local/store';

type Entry=Extract<OperationalRow,{kind:'nursery'|'planting'|'harvest'}>;
export function ProductionActions({item,onEdit}:{item:Entry;onEdit:()=>void}){
 const {currentUser,notify}=useApp();
 const [selected,select]=useState<Entry|null>(null);
 const [reason,setReason]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const editable=mayEditOperational(currentUser,item);
 const [reopen,setReopen]=useState(false);
 const deletable=editable&&(item.kind!=='harvest'||item.row.recordingVersion===2);
 async function remove(){
  if(!selected||busy)return;
  setBusy(true);
  try{
   if(selected.kind==='harvest')await removeHarvestTx({id:selected.row.id,expectedUpdatedAt:selected.row.updatedAt??selected.row.createdAt,reason,reopenCycle:reopen},currentUser);
   else await removeProductionTx({kind:selected.kind,id:selected.row.id,expectedUpdatedAt:selected.row.updatedAt,reason},currentUser);
   notify(operationalCode(selected)+' dihapus.');select(null);
  }catch(e){setError(e instanceof Error?e.message:'Gagal menghapus catatan.');}
  finally{setBusy(false);}
 }
 return <td className="sticky right-0 bg-surface px-2 text-center" onClick={e=>e.stopPropagation()}>
  <div className="flex items-center justify-center gap-1">
   <RowActionButton label={operationalCode(item)} editable={editable} onClick={onEdit}/>
   {deletable&&<button type="button" className="inline-flex items-center justify-center h-11 w-11 text-red-600 rounded-input hover:bg-red-50" aria-label={'Hapus '+operationalCode(item)} title="Hapus" onClick={()=>{select(item);setReopen(false);setReason('');setError('');}}><Trash2 size={17}/></button>}
  </div>
  {selected&&createPortal(<Modal open onClose={()=>{if(!busy)select(null);}} title={'Hapus '+operationalCode(selected)+'?'}>
   <div className="space-y-4 whitespace-normal text-left">
    <p>{selected.kind==='planting'?'Lubang tanam dan alokasi bibit akan dikembalikan.':selected.kind==='harvest'?'Saldo stok akan dikoreksi jika sudah diposting. Panen terkait pengemasan atau stok yang tidak mencukupi tidak bisa dihapus.':'Batch yang sudah dipakai tidak dapat dihapus.'} Riwayat tindakan tetap tersimpan.</p>
    {selected.kind==='harvest'&&selected.row.cycleClosed&&<label className="flex gap-2 items-center"><input type="checkbox" checked={reopen} onChange={e=>setReopen(e.target.checked)} disabled={busy}/>Saya memastikan siklus tanam perlu dibuka kembali sebagai Siap Panen.</label>}
    <Textarea label="Alasan penghapusan (minimal 5 karakter)" required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>
    {error&&<ErrorBanner message={error}/>}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>select(null)}>Batal</Button><Button disabled={busy||reason.trim().length<5||(selected.kind==='harvest'&&!!selected.row.cycleClosed&&!reopen)} onClick={remove}>{busy?'Menghapus…':'Ya, hapus'}</Button></div>
   </div>
  </Modal>,document.body)}
 </td>;
}
