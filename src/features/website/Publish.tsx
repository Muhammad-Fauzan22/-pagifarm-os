import {useEffect,useState} from 'react';
import {Button,CancelButton,ErrorBanner,LoadingState,Modal} from '@/components/ui';
import {describeChanges,sitePayload} from '@/domain/websiteDraft';
import {readLive} from './api';
import {messageOf,useSite} from './context';
import awal from './isi/awal.json';
/** Pemilik melihat apa saja yang akan berubah, lalu menerbitkan. */
export function PublishDialog({onClose,publish}:{onClose:()=>void;publish:()=>Promise<void>}){
 const {draft,busy}=useSite(),[changes,setChanges]=useState<string[]|null>(null),[error,setError]=useState('');
 useEffect(()=>{let on=true;readLive().then(live=>{if(on)setChanges(describeChanges(live,sitePayload(draft.groups),awal as never));}).catch(e=>{if(on)setError(messageOf(e));});return()=>{on=false;};},[draft]);
 return <Modal open onClose={()=>{if(!busy)onClose();}} title="Terbitkan ke website"><div className="space-y-4">{error&&<ErrorBanner message={error}/>}
  {!changes&&!error&&<LoadingState label="Membandingkan dengan yang sedang tayang…"/>}
  {changes&&(changes.length?<><p className="text-sm text-ink-secondary">Ini yang akan berubah untuk pengunjung:</p><ul className="max-h-[45dvh] list-disc space-y-1.5 overflow-y-auto pl-5 text-sm">{changes.map(c=><li key={c}>{c}</li>)}</ul></>:<p className="text-sm">Tidak ada yang berubah untuk pengunjung. Perubahan Anda hanya menyangkut hal yang belum ditampilkan.</p>)}
  <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={onClose}>Batal</CancelButton><Button disabled={busy||!changes} onClick={()=>void publish().then(onClose).catch(e=>setError(messageOf(e)))}>{busy?'Menerbitkan…':'Terbitkan sekarang'}</Button></div></div></Modal>;
}
