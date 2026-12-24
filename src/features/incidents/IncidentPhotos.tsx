import {askConfirm} from '@/components/ui/confirm';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Camera,Loader2,X} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {addPhotos,listPhotos,MAX_PHOTOS,removePhoto,type IncidentPhoto} from './photos';

const tile='h-24 w-24 rounded-input border border-line object-cover';
function PickButton({disabled,onPick}:{disabled?:boolean;onPick:(files:File[])=>void}){
 return <label className={'flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-input border border-dashed border-line-strong text-center text-xs text-ink-secondary focus-within:ring-2 focus-within:ring-brand-primary '+(disabled?'opacity-60':'cursor-pointer hover:bg-canvas')}>
  {disabled?<Loader2 className="h-5 w-5 animate-spin" aria-hidden/>:<Camera className="h-5 w-5" aria-hidden/>}{disabled?'Mengunggah':'Tambah foto'}
  <input type="file" accept="image/*" multiple className="sr-only" disabled={disabled} onChange={e=>{onPick([...(e.target.files??[])]);e.target.value='';}}/></label>;
}
const RemoveX=({label,onClick}:{label:string;onClick:()=>void})=><button type="button" aria-label={label} onClick={onClick} className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-sm"><X size={16}/></button>;

/** Foto yang dipilih di formulir laporan, diunggah setelah temuannya tersimpan. */
export function PhotoPicker({files,onChange,disabled}:{files:File[];onChange:(files:File[])=>void;disabled?:boolean}){
 const shown=useMemo(()=>files.map(f=>URL.createObjectURL(f)),[files]);
 useEffect(()=>()=>shown.forEach(u=>URL.revokeObjectURL(u)),[shown]);
 return <fieldset><legend className="mb-2 text-sm font-medium text-ink">Foto (opsional, paling banyak {MAX_PHOTOS})</legend><div className="flex flex-wrap gap-3">
  {shown.map((u,i)=><div key={u} className="relative"><img src={u} alt={'Foto '+(i+1)} className={tile}/>{!disabled&&<RemoveX label={'Buang foto '+(i+1)} onClick={()=>onChange(files.filter((_,n)=>n!==i))}/>}</div>)}
  {(disabled||files.length<MAX_PHOTOS)&&<PickButton disabled={disabled} onPick={more=>onChange([...files,...more].slice(0,MAX_PHOTOS))}/>}
 </div></fieldset>;
}
export function IncidentPhotos({incidentId,canAdd}:{incidentId:string;canAdd:boolean}){
 const {notify}=useApp(),[photos,setPhotos]=useState<IncidentPhoto[]|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{setPhotos(await listPhotos(incidentId));setError('');}catch(e){setPhotos([]);setError((e as Error).message);}},[incidentId]);
 useEffect(()=>{void load();},[load]);
 const add=async(files:File[])=>{if(!files.length||!photos)return;const free=MAX_PHOTOS-photos.length;setBusy(true);const failed=await addPhotos(incidentId,files.slice(0,free));await load();setBusy(false);
  if(failed)notify(failed+' foto gagal diunggah. Periksa koneksi, lalu coba lagi.','error');else notify(files.length>free?`Foto tersimpan. Paling banyak ${MAX_PHOTOS} foto per temuan.`:'Foto tersimpan.');};
 const remove=async(path:string)=>{if(!await askConfirm('Hapus foto ini? Foto tidak bisa dikembalikan.','Hapus foto',true))return;try{await removePhoto(path);await load();}catch(e){notify((e as Error).message,'error');}};
 if(photos&&!photos.length&&!canAdd&&!error)return null;
 return <section aria-label="Foto temuan"><h3 className="mb-2 text-sm font-semibold text-ink">Foto</h3>
  {error&&<p role="alert" className="mb-2 text-sm text-status-danger">{error} <button type="button" className="underline" onClick={()=>void load()}>Muat ulang</button></p>}
  {!photos?<p className="text-sm text-ink-secondary">Memuat foto…</p>:<div className="flex flex-wrap gap-3">
   {photos.map((p,i)=><div key={p.path} className="relative"><a href={p.url} target="_blank" rel="noreferrer" aria-label={'Buka foto '+(i+1)}><img src={p.url} alt={'Foto temuan '+(i+1)} loading="lazy" className={tile}/></a>{canAdd&&<RemoveX label={'Hapus foto '+(i+1)} onClick={()=>void remove(p.path)}/>}</div>)}
   {canAdd&&!error&&(busy||photos.length<MAX_PHOTOS)&&<PickButton disabled={busy} onPick={files=>void add(files)}/>}
  </div>}</section>;
}
