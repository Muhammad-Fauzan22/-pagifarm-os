import {useState} from 'react';
import {Button,ErrorBanner,Modal} from '@/components/ui';
import {ReasonField} from './ReasonField';
import {REMOVE_REASONS} from './reasons';

export type RemoveVerb='Hapus'|'Arsipkan'|'Batalkan'|'Nonaktifkan';
export type RemoveItem={
 id:string;label:string;
 /** Alasan baris ini tidak boleh dihapus. Baris dilewati, tidak dipaksa. */
 blocked?:string;
 /** Pernyataan tambahan yang wajib dicentang sebelum baris ini diproses. */
 confirm?:string;
 run:(reason:string)=>Promise<unknown>;
};
const done:Record<RemoveVerb,string>={Hapus:'dihapus',Arsipkan:'diarsipkan',Batalkan:'dibatalkan',Nonaktifkan:'dinonaktifkan'};

/** Satu dialog untuk satu atau banyak baris. Tiap baris memakai perintah tervalidasi yang sama dengan hapus satuan. */
export function RemoveDialog({items,verb='Hapus',note,askReason=true,onClose,onDone}:{items:RemoveItem[];verb?:RemoveVerb;note:string;askReason?:boolean;onClose:()=>void;onDone:(message:string)=>void}){
 // Daftar dibekukan saat dialog dibuka agar tidak berubah ketika data hidup diperbarui.
 const [list]=useState(items);
 const [reason,setReason]=useState(REMOVE_REASONS[0]),[agreed,setAgreed]=useState(false);
 const [progress,setProgress]=useState<number|null>(null),[failed,setFailed]=useState<{label:string;message:string}[]|null>(null),[count,setCount]=useState(0);
 const ready=list.filter(i=>!i.blocked),skipped=list.filter(i=>i.blocked),extra=ready.find(i=>i.confirm)?.confirm;
 const busy=progress!==null;
 const subject=list.length===1?list[0].label:list.length+' baris';
 const run=async()=>{
  if(busy||!ready.length)return;
  const errors:{label:string;message:string}[]=[];let ok=0;
  for(const [i,item] of ready.entries()){
   setProgress(i+1);
   try{await item.run(reason.trim());ok++;}catch(e){errors.push({label:item.label,message:e instanceof Error?e.message:'Gagal diproses.'});}
  }
  setProgress(null);setCount(ok);
  if(ok)onDone(list.length===1?list[0].label+' '+done[verb]+'.':ok+' baris '+done[verb]+'.');
  if(errors.length)setFailed(errors);else onClose();
 };
 const problems=(rows:{label:string;message?:string}[])=><ul className="max-h-48 overflow-y-auto divide-y divide-line rounded-input border border-line text-sm">{rows.map((r,i)=><li key={i} className="px-3 py-2"><strong>{r.label}</strong><span className="block text-ink-secondary">{r.message}</span></li>)}</ul>;
 return <Modal open maxWidth="md" onClose={()=>{if(!busy)onClose();}} title={verb+' '+subject+'?'}>
  <div className="space-y-4 whitespace-normal text-left">
   {failed?<>
    <ErrorBanner message={(count?count+' baris '+done[verb]+'. ':'')+failed.length+' baris tidak bisa diproses dan tetap ada.'}/>
    {problems(failed)}
    <div className="flex justify-end"><Button onClick={onClose}>Tutup</Button></div>
   </>:<>
    {list.length>1&&ready.length>0&&<div className="max-h-32 overflow-y-auto rounded-input bg-canvas px-3 py-2 text-sm">{ready.map(i=>i.label).join(', ')}</div>}
    {ready.length>0&&<p className="text-sm text-ink-secondary">{note}</p>}
    {skipped.length>0&&<div className="space-y-2"><p className="text-sm font-medium">{ready.length?skipped.length+' baris dilewati:':'Belum bisa diproses:'}</p>{problems(skipped.map(i=>({label:i.label,message:i.blocked})))}</div>}
    {ready.length>0&&extra&&<label className="flex gap-2 items-start text-sm"><input type="checkbox" className="mt-1" checked={agreed} disabled={busy} onChange={e=>setAgreed(e.target.checked)}/>{extra}</label>}
    {ready.length>0&&askReason&&<ReasonField label="Alasan penghapusan" options={REMOVE_REASONS} value={reason} onChange={setReason} disabled={busy}/>}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>{ready.length?'Batal':'Tutup'}</Button>
     {ready.length>0&&<Button variant="danger" disabled={busy||(askReason&&reason.trim().length<5)||(!!extra&&!agreed)} onClick={()=>void run()}>{busy?'Memproses '+progress+' dari '+ready.length+'…':'Ya, '+verb.toLowerCase()+(ready.length>1?' '+ready.length+' baris':'')}</Button>}</div>
   </>}
  </div>
 </Modal>;
}
