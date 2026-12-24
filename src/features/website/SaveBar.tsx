import {askConfirm} from '@/components/ui/confirm';
import {Button,ErrorBanner} from '@/components/ui';
export function SaveBar({dirty,busy,error,onSave,onDiscard}:{dirty:boolean;busy:boolean;error:string;onSave:()=>void;onDiscard:()=>void}){
 if(!dirty&&!error)return null;
 return <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 space-y-2 rounded-card border border-line bg-surface p-3 shadow-card lg:bottom-3">
  {error&&<ErrorBanner message={error}/>}
  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-ink-secondary">Ada perubahan yang belum disimpan.</span><span className="flex gap-2"><Button variant="ghost" size="sm" disabled={busy} onClick={async()=>{if(await askConfirm('Buang perubahan yang belum disimpan?','Buang perubahan',true))onDiscard();}}>Buang</Button><Button size="sm" disabled={busy||!dirty} onClick={onSave}>{busy?'Menyimpan…':'Simpan draf'}</Button></span></div></div>;
}
