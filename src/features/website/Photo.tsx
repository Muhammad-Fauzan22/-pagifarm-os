import {useId,useState} from 'react';
import {ImagePlus,Upload} from 'lucide-react';
import {Button,ErrorBanner,Input,Modal} from '@/components/ui';
import {startMediaUpload} from './uploadState';
import {uploadPhoto} from './api';
import {messageOf,photoSrc,useSite} from './context';
import {usePhotos} from './usePhotos';

export function UploadPhoto({onDone,label='Unggah foto'}:{onDone:(url:string)=>void;label?:string}){
 const {addPreview}=useSite(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pick=async(file?:File)=>{
  if(!file||busy)return;let end:(()=>void)|undefined;setBusy(true);setError('');
  try{end=startMediaUpload();const r=await uploadPhoto(file);addPreview(r.url,r.preview);onDone(r.url);}catch(e){setError(messageOf(e));}finally{end?.();setBusy(false);}
 };
 return <div className="space-y-2">
  <label className={'inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-input bg-forest px-4 text-sm font-medium text-on-brand focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-forest '+(busy?'opacity-60':'')}><Upload className="h-4 w-4"/>{busy?'Mengunggah…':label}
   <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="sr-only" disabled={busy} onChange={e=>{void pick(e.target.files?.[0]);e.target.value='';}}/></label>
  <p className="text-xs text-ink-secondary">Pakai foto milik PagiFarm atau yang sudah diizinkan. Ukurannya diperkecil otomatis.</p>
  {error&&<ErrorBanner message={error}/>}</div>;
}
export function PhotoPicker({open,title='Pilih foto',onClose,onPick}:{open:boolean;title?:string;onClose:()=>void;onPick:(url:string,label:string)=>void|Promise<void>}){
 const {previews}=useSite(),photos=usePhotos(),[find,setFind]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pick=async(url:string,label:string)=>{if(busy)return;setBusy(true);setError('');try{await onPick(url,label);}catch(e){setError(messageOf(e));}finally{setBusy(false);}};
 const close=()=>{if(!busy){setError('');onClose();}};
 const rows=photos.filter(p=>(p.label+' '+p.used.join(' ')).toLowerCase().includes(find.trim().toLowerCase()));
 return <Modal open={open} onClose={close} title={title} maxWidth="xl"><div className="space-y-4">
  <UploadPhoto label="Unggah foto baru" onDone={url=>void pick(url,'')}/>
  {busy&&<p role="status" className="text-sm text-ink-secondary">Menyimpan…</p>}{error&&<ErrorBanner message={error}/>}
  <Input aria-label="Cari foto" placeholder="Cari foto, misalnya selada" value={find} onChange={e=>setFind(e.target.value)}/>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{rows.map(p=><button key={p.url} type="button" disabled={busy} onClick={()=>void pick(p.url,p.uploaded?'':p.label)} className="rounded-card border border-line p-2 text-left hover:border-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest">
   <img src={photoSrc(p.url,previews)} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-input bg-canvas object-cover"/><span className="mt-1.5 block truncate text-xs text-ink">{p.label}</span></button>)}</div>
 </div></Modal>;
}
/** Satu isian foto lengkap dengan keterangannya untuk pembaca layar dan Google. */
export function PhotoField({label='Foto',value,alt,optional,onChange}:{label?:string;value:string;alt?:string;optional?:boolean;onChange:(image:string,alt:string)=>void}){
 const uid=useId(),{previews}=useSite(),[open,setOpen]=useState(false),src=photoSrc(value,previews);
 return <div className="space-y-2"><span className="block text-[13px] font-medium text-ink">{label}</span>
  <div className="flex items-center gap-3">{src?<img src={src} alt="" referrerPolicy="no-referrer" className="h-20 w-28 shrink-0 rounded-input border border-line bg-canvas object-cover"/>:<span className="flex h-20 w-28 shrink-0 items-center justify-center rounded-input border border-dashed border-line text-ink-muted"><ImagePlus className="h-5 w-5"/></span>}
   <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>setOpen(true)}>{value?'Ganti foto':'Pilih foto'}</Button>{optional&&value&&<Button size="sm" variant="ghost" onClick={()=>onChange('','')}>Lepas foto</Button>}</div></div>
  {value&&alt!==undefined&&<Input id={uid} label="Keterangan foto" maxLength={140} value={alt} placeholder="Contoh: Selada yang baru dipanen" hint="Dibaca oleh Google dan pembaca layar." onChange={e=>onChange(value,e.target.value)}/>}
  <PhotoPicker open={open} onClose={()=>setOpen(false)} onPick={(url,name)=>{onChange(url,name||alt||'');setOpen(false);}}/></div>;
}
export function PhotosTab(){
 const photos=usePhotos(),{previews}=useSite();
 return <div className="space-y-5"><UploadPhoto onDone={()=>undefined}/>
  <p className="text-sm text-ink-secondary">Foto yang diunggah di sini bisa dipilih dari halaman, produk, program, panduan, dan video. Foto baru terlihat umum setelah dipakai dan diterbitkan.</p>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{photos.map(p=><figure key={p.url} className="min-w-0 rounded-card border border-line bg-surface p-2"><img src={photoSrc(p.url,previews)} alt={p.label} loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-input bg-canvas object-cover"/>
   <figcaption className="mt-2 text-xs"><strong className="block truncate font-medium text-ink">{p.label}</strong><span className="line-clamp-2 text-ink-secondary">{p.used.length?'Dipakai di '+p.used.join(', '):'Belum dipakai'}</span></figcaption></figure>)}</div></div>;
}
