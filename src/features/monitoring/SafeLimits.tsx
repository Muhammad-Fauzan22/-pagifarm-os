import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {Button,Input} from '@/components/ui';
import {useApp} from '@/app/providers/AppContext';
import {serverReady} from '@/app/serverReady';
import {db} from '@/repositories/local/db';
import {cloudCommand,isCloud} from '@/repositories/cloud/client';
import {LIMITS,limitsOf,saveCropLimits,type CropLimits} from '@/repositories/cropLimits';
import {limitsText,sharedLimits} from '@/domain/waterLimits';
import {SCALE_KEY,readScale,scaleEntry,type CropWithLimits,type PpmScale} from '@/domain/researchLimits';
import {formatNumber} from '@/utils/format';

const isResearch=(c:CropWithLimits,k:keyof CropLimits)=>!!(k.startsWith('ph')?c.temporary?.ph:c.temporary?.ppm);
const show=(v:number|null)=>v===null?'':String(v).replace('.',',');
/** Angka riset hanya jadi contoh di kotaknya, supaya tidak ikut tersimpan sebagai angka kebun. */
const toText=(c:CropWithLimits)=>Object.fromEntries(LIMITS.map(([k])=>[k,isResearch(c,k)?'':show(limitsOf(c)[k])])) as Record<keyof CropLimits,string>;
function CropRow({crop,onSaved,onClose}:{crop:CropWithLimits;onSaved:()=>void;onClose:()=>void}){
 const {notify}=useApp(),[text,setText]=useState(()=>toText(crop)),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();setBusy(true);setError('');
  try{
   const next=Object.fromEntries(LIMITS.map(([k,label])=>{const s=text[k].trim();if(s&&!/^\d+(?:[.,]\d+)?$/.test(s))throw new Error(label+': isi dengan angka saja, tanpa titik ribuan.');return [k,s?Number(s.replace(',','.')):null];})) as CropLimits;
   await saveCropLimits(crop,next);notify('Batas aman '+crop.varietyName+' disimpan.');onSaved();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 return <form onSubmit={save} className="space-y-2 rounded-input border border-line bg-canvas p-3">
  <p className="text-sm font-medium text-ink">{crop.varietyName}</p>
  <div className="grid pf-pair grid-cols-2 lg:grid-cols-4 gap-2">{LIMITS.map(([k,label])=><Input key={k} id={'batas-'+crop.id+'-'+k} label={label} inputMode="decimal" placeholder={isResearch(crop,k)?show(limitsOf(crop)[k])+' (riset)':'Belum diisi'} value={text[k]} onChange={e=>setText({...text,[k]:e.target.value})}/>)}</div>
  {crop.temporary&&<p className="text-xs text-ink-secondary">Kotak kosong memakai angka sementara dari riset ({crop.temporary.source}). Isi bila angka kebun sudah ada.</p>}
  {error&&<p role="alert" className="text-xs text-status-danger">{error}</p>}
  <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy}>Simpan batas</Button><Button type="button" size="sm" variant="outline" onClick={onClose}>Tutup</Button></div>
 </form>;
}
/** Skala alat ukur: PPM tidak punya arti tanpa ini, jadi selalu tertulis bersama EC-nya. */
function Scale({ppm}:{ppm:{min:number|null;max:number|null}}){
 const {currentUser,notify}=useApp(),settings=useLiveQuery(()=>db.settings.toCollection().first(),[]),[busy,setBusy]=useState(false);
 if(!settings)return null;const {scale,chosen}=readScale(settings.pageGuides),ec=(v:number)=>formatNumber(v/scale,1);
 const choose=async(next:PpmScale)=>{setBusy(true);try{const entry=scaleEntry(next);if(isCloud)await cloudCommand('setPageGuide',[entry]);else await db.settings.update(settings.id,{pageGuides:{...settings.pageGuides,[SCALE_KEY]:{...entry,updatedAt:new Date().toISOString()}}});notify('Skala alat ukur: '+next+'.');}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}};
 return <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-secondary">
  <span>{ppm.min!==null&&ppm.max!==null?`Sama dengan EC ${ec(ppm.min)} sampai ${ec(ppm.max)} mS/cm. `:''}PPM memakai skala {scale}{chosen?'':' (sementara)'}.</span>
  {currentUser.role==='OWNER'&&<span role="group" aria-label="Skala alat ukur PPM" className="flex gap-1.5">{([500,700] as const).map(s=><Button key={s} type="button" size="sm" variant={chosen&&s===scale?'primary':'outline'} aria-pressed={s===scale} disabled={busy} onClick={()=>choose(s)}>Skala {s}</Button>)}</span>}
 </div>;
}
/** Batas aman meja yang sedang dilihat, beserta tempat mengubahnya. */
export function SafeLimits({crops}:{crops:CropWithLimits[]}){
 const {can}=useApp(),[open,setOpen]=useState(false);
 if(!crops.length)return <p className="text-sm text-ink-secondary">Tidak ada tanaman aktif di meja ini, jadi batas amannya belum bisa ditampilkan.</p>;
 const {ph,ppm}=sharedLimits(crops),texts=[['pH',limitsText(ph,'ph')],['PPM',limitsText(ppm,'ppm')]].filter(x=>x[1]).map(x=>x.join(' ')),names=crops.map(c=>c.varietyName).join(', '),may=serverReady&&can('crops.manage');
 return <div className="space-y-2">
  <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-ink-secondary">Batas aman {names}: <strong className="font-semibold text-ink">{texts.length?texts.join(' · '):'belum diisi'}</strong></p>
   {may&&!open&&<Button size="sm" variant="outline" onClick={()=>setOpen(true)}>{texts.length?'Ubah batas aman':'Isi batas aman'}</Button>}</div>
  <Scale ppm={ppm}/>
  {open&&may&&<>{crops.map(c=><CropRow key={c.id+(c.updatedAt??'')} crop={c} onSaved={()=>{if(crops.length===1)setOpen(false);}} onClose={()=>setOpen(false)}/>)}<p className="text-xs text-ink-secondary">Batas ini berlaku untuk sayurannya di semua meja, dan juga dipakai untuk peringatan di Beranda.</p></>}
 </div>;
}
