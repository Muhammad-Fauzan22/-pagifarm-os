import {useState} from 'react';
import {Button,Input} from '@/components/ui';
import {useApp} from '@/app/providers/AppContext';
import {serverReady} from '@/app/serverReady';
import {LIMITS,limitsOf,saveCropLimits,type CropLimits} from '@/repositories/cropLimits';
import {limitsText,sharedLimits} from '@/domain/waterLimits';
import {researchFor,stillResearch,type PpmScale} from '@/domain/researchLimits';
import type {CropVariety} from '@/types/entities';

const toText=(c:CropVariety)=>Object.fromEntries(LIMITS.map(([k])=>[k,limitsOf(c)[k]===null?'':String(limitsOf(c)[k]).replace('.',',')])) as Record<keyof CropLimits,string>;
function CropRow({crop,onSaved,onClose}:{crop:CropVariety;onSaved:()=>void;onClose:()=>void}){
 const {notify}=useApp(),[text,setText]=useState(()=>toText(crop)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[filled,setFilled]=useState(false);
 const research=researchFor(crop,null),empty=LIMITS.some(([k])=>!text[k].trim());
 const fill=(scale:PpmScale|null)=>{const r=researchFor(crop,scale)!.limits;setText(t=>Object.fromEntries(LIMITS.map(([k])=>[k,t[k].trim()||r[k]===null?t[k]:String(r[k]).replace('.',',')])) as typeof t);setFilled(true);};
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();setBusy(true);setError('');
  try{
   const next=Object.fromEntries(LIMITS.map(([k,label])=>{const s=text[k].trim();if(s&&!/^\d+(?:[.,]\d+)?$/.test(s))throw new Error(label+': isi dengan angka saja, tanpa titik ribuan.');return [k,s?Number(s.replace(',','.')):null];})) as CropLimits;
   await saveCropLimits(crop,next);notify('Batas aman '+crop.varietyName+' disimpan.');onSaved();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 return <form onSubmit={save} className="space-y-2 rounded-input border border-line bg-canvas p-3">
  <p className="text-sm font-medium text-ink">{crop.varietyName}</p>
  <div className="grid pf-pair grid-cols-2 lg:grid-cols-4 gap-2">{LIMITS.map(([k,label])=><Input key={k} id={'batas-'+crop.id+'-'+k} label={label} inputMode="decimal" placeholder="Belum diisi" value={text[k]} onChange={e=>setText({...text,[k]:e.target.value})}/>)}</div>
  {research&&(empty||filled)&&<div className="space-y-1.5 text-xs text-ink-secondary">
   {filled?<p role="status">Angka sementara dari riset ({research.source}), belum tersimpan. Periksa, lalu tekan Simpan batas. Ganti bila sudah ada angka kebun.</p>
   :<><p>Isi kotak kosong dari riset. Pilih skala PPM di buku petunjuk alat ukur, karena bedanya 40%.</p><div className="flex flex-wrap gap-1.5">{([['Skala 500',500],['Skala 700',700],['Belum tahu, pH saja',null]] as const).map(([label,scale])=><Button key={label} type="button" size="sm" variant="outline" disabled={busy} onClick={()=>fill(scale)}>{label}</Button>)}</div></>}
  </div>}
  {!research&&empty&&<p className="text-xs text-ink-secondary">Belum ada angka riset untuk sayuran ini.</p>}
  {error&&<p role="alert" className="text-xs text-status-danger">{error}</p>}
  <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy}>Simpan batas</Button><Button type="button" size="sm" variant="outline" onClick={onClose}>Tutup</Button></div>
 </form>;
}
/** Batas aman meja yang sedang dilihat, beserta tempat mengubahnya. */
export function SafeLimits({crops}:{crops:CropVariety[]}){
 const {can}=useApp(),[open,setOpen]=useState(false);
 if(!crops.length)return <p className="text-sm text-ink-secondary">Tidak ada tanaman aktif di meja ini, jadi batas amannya belum bisa ditampilkan.</p>;
 const {ph,ppm}=sharedLimits(crops),texts=[['pH',limitsText(ph,'ph')],['PPM',limitsText(ppm,'ppm')]].filter(x=>x[1]).map(x=>x.join(' ')),names=crops.map(c=>c.varietyName).join(', '),temporary=crops.some(stillResearch),may=serverReady&&can('crops.manage');
 return <div className="space-y-2">
  <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-ink-secondary">Batas aman {names}: <strong className="font-semibold text-ink">{texts.length?texts.join(' · '):'belum diisi'}</strong>{temporary&&' (sementara, dari riset)'}</p>
   {may&&!open&&<Button size="sm" variant="outline" onClick={()=>setOpen(true)}>{texts.length?'Ubah batas aman':'Isi batas aman'}</Button>}</div>
  {open&&may&&<>{crops.map(c=><CropRow key={c.id+(c.updatedAt??'')} crop={c} onSaved={()=>{if(crops.length===1)setOpen(false);}} onClose={()=>setOpen(false)}/>)}<p className="text-xs text-ink-secondary">Batas ini berlaku untuk sayurannya di semua meja, dan juga dipakai untuk peringatan di Beranda.</p></>}
 </div>;
}
