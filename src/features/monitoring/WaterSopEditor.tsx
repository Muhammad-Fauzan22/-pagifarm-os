import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {cloudCommand,isCloud} from '@/repositories/cloud/client';
import {SOP_CASES,SOP_KEY,SOP_MAX,readSop,sopEntry,type WaterSop} from '@/domain/waterSop';
import {RESEARCH_SOP} from '@/domain/researchLimits';
import {useApp} from '@/app/providers/AppContext';
import {Button,Textarea} from '@/components/ui';

/** Langkah kebun ditulis sendiri oleh Pemilik. Aplikasi tidak mengarang takaran. */
export function WaterSopEditor(){
 const {currentUser,notify}=useApp(),settings=useLiveQuery(()=>db.settings.toCollection().first(),[]),[draft,setDraft]=useState<WaterSop|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 if(!settings)return null;const sop=readSop(settings.pageGuides),filled=SOP_CASES.filter(([k])=>sop[k]),owner=currentUser.role==='OWNER';
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!draft)return;setBusy(true);setError('');
  try{const entry=sopEntry(draft);if(isCloud)await cloudCommand('setPageGuide',[entry]);else await db.settings.update(settings.id,{pageGuides:{...settings.pageGuides,[SOP_KEY]:{...entry,updatedAt:new Date().toISOString()}}});notify('Langkah kebun disimpan.');setDraft(null);}
  catch(err){setError((err as Error).message);}finally{setBusy(false);}};
 return <section id="langkah" aria-label="Langkah saat di luar batas" className="scroll-mt-24 space-y-2">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-ink">Langkah saat di luar batas</h3>{owner&&!draft&&<Button type="button" size="sm" variant="outline" onClick={()=>setDraft(sop)}>{filled.length?'Ubah langkah':'Isi langkah'}</Button>}</div>
  {draft?<form onSubmit={save} className="space-y-2 rounded-input border border-line bg-canvas p-3">
   {SOP_CASES.map(([k,label])=><Textarea key={k} label={label} rows={2} maxLength={SOP_MAX} placeholder="Tulis langkah yang dipakai di kebun" value={draft[k]} disabled={busy} onChange={e=>setDraft({...draft,[k]:e.target.value})}/>)}
   {SOP_CASES.some(([k])=>!draft[k].trim())&&<div className="space-y-1.5"><p className="text-xs text-ink-secondary">Kotak kosong bisa diisi langkah umum dari riset, tanpa takaran. Periksa dulu sebelum menyimpan.</p><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>setDraft(Object.fromEntries(SOP_CASES.map(([k])=>[k,draft[k].trim()?draft[k]:RESEARCH_SOP[k]])) as WaterSop)}>Isi dari riset</Button></div>}
   {error&&<p role="alert" className="text-xs text-status-danger">{error}</p>}
   <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy}>Simpan langkah</Button><Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>{setDraft(null);setError('');}}>Batal</Button></div>
  </form>
  :filled.length?<dl className="grid gap-2 text-sm sm:grid-cols-2">{filled.map(([k,label])=><div key={k}><dt className="font-medium text-ink">{label}{sop[k]===RESEARCH_SOP[k]&&<span className="font-normal text-ink-secondary"> (sementara, dari riset)</span>}</dt><dd className="whitespace-pre-line text-ink-secondary [overflow-wrap:anywhere]">{sop[k]}</dd></div>)}</dl>
  :<p className="text-sm text-ink-secondary">Belum diisi. Setelah diisi, langkahnya muncul di formulir petugas saat pH atau PPM di luar batas.</p>}
 </section>;
}
