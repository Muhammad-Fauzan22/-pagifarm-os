import {askConfirm} from '@/components/ui/confirm';
import { useEffect,useRef,useState,useSyncExternalStore,type ReactNode } from 'react';
import { DownloadCloud,AlertTriangle } from 'lucide-react';
import { CURRENT_RELEASE } from '@/domain/appRelease';
import { pendingCriticalWork,subscribeCriticalWork } from './criticalWork';
import { activateUpdate,checkForUpdate,getUpdateState,postponeUpdate,subscribeUpdate } from './updateClient';
import { Button,Card } from '@/components/ui';

/** Conservative draft detection: never store field contents. Removed dialogs/forms no longer block. */
function useDraftSafety(root:React.RefObject<HTMLDivElement>){
 const dirty=useRef(new Set<Element>());
 const [draft,setDraft]=useState(false),[dialog,setDialog]=useState(false);
 useEffect(()=>{
  const el=root.current;if(!el)return;
  const scan=()=>{
   for(const node of dirty.current)if(!node.isConnected||!el.contains(node))dirty.current.delete(node);
   setDraft(dirty.current.size>0);setDialog(!!el.querySelector('[role="dialog"][aria-modal="true"]'));
  };
  const input=(e:Event)=>{
   const node=e.target;if(!(node instanceof Element)||!node.matches('input:not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]'))return;
   dirty.current.add(node.closest('[role="dialog"],form')??node);scan();
  };
  const reset=(e:Event)=>{if(e.target instanceof Element)dirty.current.delete(e.target);scan();};
  const observer=new MutationObserver(scan);
  observer.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-modal','role']});
  el.addEventListener('input',input,true);el.addEventListener('change',input,true);el.addEventListener('reset',reset,true);
  scan();return ()=>{observer.disconnect();el.removeEventListener('input',input,true);el.removeEventListener('change',input,true);el.removeEventListener('reset',reset,true);};
 },[root]);
 const acknowledge=async()=>{if(await askConfirm('Pastikan semua perubahan sudah disimpan atau memang ingin dibatalkan. Lanjutkan pembaruan?','Lanjutkan pembaruan')){dirty.current.clear();setDraft(false);}};
 return {draft,dialog,acknowledge};
}
export function UpdateShell({children}:{children:ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 const action=useRef<HTMLButtonElement>(null);
 const {draft,dialog,acknowledge}=useDraftSafety(root);
 const pending=useSyncExternalStore(subscribeCriticalWork,pendingCriticalWork,pendingCriticalWork);
 const s=useSyncExternalStore(subscribeUpdate,getUpdateState,getUpdateState);
 const visible=!!s.release&&(!s.deferred||s.required);
 const busy=pending>0||dialog;
 const blocked=busy||draft;
 const lock=visible&&(s.applying||(s.required&&!blocked));
 useEffect(()=>{
  const element=root.current;
  if(element)element.inert=lock;
  if(lock)action.current?.focus();
  return ()=>{if(element)element.inert=false;};
 },[lock]);
 const apply=()=>{
  // Recheck actual DOM in the event handler as well as rendered state.
  if(blocked||pendingCriticalWork()>0||root.current?.querySelector('[role="dialog"][aria-modal="true"]'))return;
  void activateUpdate();
 };
 return <>
  <div ref={root}>{children}</div>
  {visible&&s.release&&!dialog&&<div className={lock?'fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-3':'fixed top-2 left-2 right-2 sm:left-auto sm:w-[390px] z-[70]'} role={lock?'alertdialog':'status'} aria-modal={lock||undefined} aria-label={s.required?'Pembaruan wajib':'Pembaruan tersedia'}>
   <section className="bg-surface border border-line rounded-xl shadow-xl p-4 max-w-md w-full space-y-2 max-h-[85dvh] overflow-auto">
    <div className="flex items-center gap-2">
     {s.required?<AlertTriangle className="w-5 h-5 text-amber-700 shrink-0"/>:<DownloadCloud className="w-5 h-5 text-forest shrink-0"/>}
     <h2 className="font-semibold text-ink">{s.required?'Pembaruan wajib':'Pembaruan aplikasi tersedia'}</h2>
    </div>
    <p className="text-sm text-ink-secondary">Versi {CURRENT_RELEASE.version} → {s.release.version}</p>
    {(!busy||lock)&&s.release.notes.length>0&&<ul className="list-disc pl-5 text-xs text-ink-secondary space-y-1">{s.release.notes.map((n,i)=><li key={i}>{n}</li>)}</ul>}
    {busy?<p className="text-xs text-amber-800">Selesaikan penyimpanan dan tutup formulir terlebih dahulu. Aplikasi tidak akan dimuat ulang otomatis.</p>:draft?<p className="text-xs text-amber-800">Ada perubahan pada layar ini. Simpan atau batalkan perubahan sebelum memperbarui.</p>:<p className="text-xs text-ink-secondary">{s.required?'Versi ini harus diperbarui sebelum melanjutkan.':'Anda dapat memperbarui sekarang atau menunda selama 4 jam.'}</p>}
    <p className="text-xs text-ink-secondary" aria-live="polite">{s.status}</p>
    <div className="flex flex-wrap gap-2">
     {draft&&!busy&&<Button variant="outline" onClick={acknowledge}>Perubahan sudah diselesaikan</Button>}
     <button ref={action} type="button" disabled={blocked||s.applying} onClick={apply} className="rounded-input px-3 py-2 bg-forest text-on-brand text-sm font-semibold disabled:opacity-50" >{s.applying?'Memasang…':'Perbarui sekarang'}</button>
     {!s.required&&!s.applying&&<Button variant="outline" onClick={postponeUpdate}>Nanti</Button>}
    </div>
   </section>
  </div>}
 </>;
}
export function UpdateSettings(){
 const s=useSyncExternalStore(subscribeUpdate,getUpdateState,getUpdateState);
 return <Card className="space-y-2"><h2 className="text-base font-semibold text-ink">Pembaruan Aplikasi</h2>
  <p className="text-sm text-ink-secondary">Versi terpasang: <strong>{CURRENT_RELEASE.version}</strong></p>
  <p className="text-sm text-ink-secondary" aria-live="polite">{s.status}</p>
  <Button variant="outline" disabled={!s.available||s.checking||s.applying} onClick={()=>void checkForUpdate(true)}>{s.checking?'Memeriksa…':'Periksa Pembaruan'}</Button>
  <p className="text-xs text-ink-muted">Pemberitahuan muncul ketika aplikasi digunakan atau dibuka kembali. Pembaruan tidak menghapus data maupun akun.</p>
 </Card>;
}
