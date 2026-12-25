import {useMemo,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {ListChecks,Lock,MessageCircle,Pin,PinOff,Plus,Search,Trash2,Users} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {asChecklist,mayReadNote,NOTE_COLORS,parseLines,toggleLine,type NoteColor} from '@/domain/notebook';
import {whatsAppShare} from '@/domain/invoicePayment';
import type {WorkRow,WorkValues} from '@/domain/worktables';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {askConfirm} from '@/components/ui/confirm';
import {Button,CancelButton,EmptyState,ErrorBanner,Input,LoadingState,Modal,PageHeader,Textarea} from '@/components/ui';
import {Tabs} from '@/components/ui/Tabs';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
import {WorkdaysPanel} from './WorkdaysPanel';

const TINT:Record<NoteColor,string>={putih:'transparent',kuning:'#F9DD46',hijau:'#3E9B4F',biru:'#3F7FC4',merah:'#D0574E'};
const tint=(c:unknown)=>({background:`color-mix(in oklab, ${TINT[c as NoteColor]??'transparent'} 18%, var(--pf-surface))`});
interface Draft {id:string;old?:WorkRow;date:string;title:string;body:string;color:NoteColor;pinned:boolean;shared:boolean;by:string}
export function NotesPage(){
 const {currentUser,can}=useApp(),[params,setParams]=useSearchParams(),tab=params.get('bagian')==='hari-kerja'?'hari-kerja':'catatan';
 const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]),staff=useLiveQuery(()=>db.staff.toArray(),[]);
 if(!settings||!staff)return <LoadingState/>;
 const who={id:currentUser.id,isOwner:currentUser.role==='OWNER',can};
 return <div className="space-y-4">
  <PageHeader title="Catatan" subtitle="Tulis hal yang perlu diingat, dan catat hari kerja supaya mudah dijawab saat ditanya."/>
  <Tabs label="Bagian catatan" value={tab} onChange={k=>setParams(k==='catatan'?{}:{bagian:k},{replace:true})} options={[{k:'catatan',l:'Catatan'},{k:'hari-kerja',l:'Hari kerja'}]}/>
  {tab==='catatan'?<Notes key={params.get('cari')??''} rows={(settings.worktables?.notes??[]).filter(r=>!r.archivedAt&&mayReadNote(r,currentUser.id))} staffName={id=>staff.find(s=>s.id===id)?.fullName??'Anggota tim'} who={who} start={params.get('cari')??''}/>
  :<WorkdaysPanel rows={(settings.worktables?.workdays??[]).filter(r=>!r.archivedAt)} staffName={id=>staff.find(s=>s.id===id)?.fullName??'Anggota tim'} who={who}/>}
 </div>;
}
export type Who={id:string;isOwner:boolean;can:ReturnType<typeof useApp>['can']};
function Notes({rows,staffName,who,start}:{rows:WorkRow[];staffName:(id:unknown)=>string;who:Who;start:string}){
 const {notify}=useApp(),[query,setQuery]=useState(start),[draft,setDraft]=useState<Draft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const shown=useMemo(()=>{const words=query.toLowerCase().split(/\s+/).filter(Boolean);return rows.filter(r=>{const text=[r.values.title,r.values.body,formatDateShort(String(r.values.date))].join(' ').toLowerCase();return words.every(w=>text.includes(w));}).sort((a,b)=>Number(b.values.pinned)-Number(a.values.pinned)||String(b.values.date).localeCompare(String(a.values.date))||b.updatedAt.localeCompare(a.updatedAt));},[rows,query]);
 const create=(checklist=false)=>{setError('');setDraft({id:generateId(),date:getJakartaToday(),title:'',body:checklist?'[ ] ':'',color:'putih',pinned:false,shared:false,by:who.id});};
 const open=(r:WorkRow)=>{const v=r.values;setError('');setDraft({id:r.id,old:r,date:String(v.date),title:String(v.title),body:String(v.body),color:v.color as NoteColor,pinned:v.pinned===1,shared:v.shared===1,by:String(v.by)});};
 const patch=async(r:WorkRow,values:Partial<Record<string,string|number>>|null,done:string)=>{try{await saveWorkrow('notes',{id:r.id,old:r},values&&{...r.values,...values} as WorkValues,who);if(done)notify(done);}catch(e){notify(e instanceof Error?e.message:'Gagal menyimpan.','error');}};
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!draft||busy)return;setBusy(true);setError('');
  try{const body=draft.body.split('\n').filter(l=>l.trim()!=='[ ]').join('\n').trimEnd();if(!draft.title.trim()&&!body.trim())throw new Error('Catatan masih kosong. Tulis judul atau isinya dulu.');await saveWorkrow('notes',{id:draft.id,old:draft.old},{date:draft.date,title:draft.title,body,color:draft.color,pinned:Number(draft.pinned),shared:Number(draft.shared),by:draft.by},who);notify('Catatan disimpan.');setDraft(null);}
  catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan.');}finally{setBusy(false);}};
 const remove=async(r:WorkRow)=>{if(await askConfirm('Hapus catatan ini dari daftar?','Hapus',true)){setDraft(null);await patch(r,null,'Catatan dihapus.');}};
 const mine=!draft||draft.by===who.id;
 return <>
  <div className="flex flex-wrap gap-2">
   <label className="flex min-h-[44px] min-w-[12rem] flex-1 items-center gap-2 rounded-input border border-line bg-surface px-3"><Search size={16} className="text-ink-muted"/><input type="search" aria-label="Cari catatan" placeholder="Cari catatan" className="w-full min-w-0 bg-transparent text-sm outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <Button onClick={()=>create()}><Plus className="h-4 w-4"/> Tulis catatan</Button><Button variant="outline" onClick={()=>create(true)}><ListChecks className="h-4 w-4"/> Daftar centang</Button>
  </div>
  {!shown.length?<EmptyState title={rows.length?'Tidak ada catatan yang cocok':'Belum ada catatan'} description={rows.length?'Coba kata lain.':'Contoh: pesanan khusus pelanggan, hal yang perlu ditanyakan, atau daftar belanja.'}/>
  :<ul aria-label="Daftar catatan" className="gap-3 [column-fill:balance] sm:columns-2 xl:columns-3">{shown.map(r=>{const v=r.values,name=String(v.title)||String(v.body).split('\n')[0].replace(/^\[( |x)\] ?/,'')||'Catatan',lines=parseLines(String(v.body));
   return <li key={r.id} style={tint(v.color)} className="mb-3 break-inside-avoid rounded-card border border-line p-3">
    <div className="flex items-start gap-1"><button type="button" className="min-h-[40px] min-w-0 flex-1 text-left font-semibold text-ink [overflow-wrap:anywhere]" aria-label={'Buka catatan '+name} onClick={()=>open(r)}>{String(v.title)||<span className="font-normal text-ink-secondary">{formatDateShort(String(v.date))}</span>}</button>
     <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-canvas" aria-label={(v.pinned===1?'Lepas sematan ':'Sematkan ')+name} onClick={()=>void patch(r,{pinned:v.pinned===1?0:1},'')}>{v.pinned===1?<PinOff size={16}/>:<Pin size={16}/>}</button></div>
    <div className="space-y-0.5 text-sm text-ink [overflow-wrap:anywhere]">{lines.slice(0,14).map((l,i)=>l.check?<label key={i} className="flex min-h-[32px] items-start gap-2 py-1"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={l.done} onChange={()=>void patch(r,{body:toggleLine(String(v.body),i)},'')}/><span className={l.done?'text-ink-muted line-through':''}>{l.text}</span></label>:<p key={i} className="min-h-[1em] whitespace-pre-wrap">{l.text}</p>)}{lines.length>14&&<button type="button" className="min-h-[36px] text-forest" onClick={()=>open(r)}>Lihat semuanya</button>}</div>
    <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-ink-secondary">{v.shared===1?<Users size={13}/>:<Lock size={13}/>}{v.shared===1?'Tim · '+staffName(v.by):'Hanya saya'}{!!v.title&&<> · {formatDateShort(String(v.date))}</>}</p>
   </li>;})}</ul>}
  <Modal open={!!draft} title={draft?.old?'Ubah catatan':'Catatan baru'} onClose={()=>{if(!busy)setDraft(null);}}>{draft&&<form className="space-y-3" onSubmit={e=>void save(e)}>{error&&<ErrorBanner message={error}/>}
   <Input label="Judul (boleh kosong)" maxLength={200} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
   <Textarea label="Isi" rows={7} maxLength={4000} value={draft.body} onChange={e=>{const v=e.target.value;setDraft({...draft,body:v.length===draft.body.length+1&&/\[( |x)\] [^\n]+\n$/.test(v)?v+'[ ] ':v});}}/>
   <div className="flex flex-wrap items-end gap-2"><Button size="sm" variant="outline" onClick={()=>setDraft({...draft,body:asChecklist(draft.body)})}><ListChecks className="h-4 w-4"/> {parseLines(draft.body).some(l=>l.check)?'Jadikan teks biasa':'Jadikan daftar centang'}</Button><Input label="Tanggal" type="date" required value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></div>
   <fieldset><legend className="mb-1 text-sm font-medium">Warna</legend><div className="flex flex-wrap gap-2">{(Object.keys(NOTE_COLORS) as NoteColor[]).map(c=><button key={c} type="button" aria-pressed={draft.color===c} style={tint(c)} className={'min-h-[40px] rounded-full border px-3 text-sm '+(draft.color===c?'border-forest font-semibold':'border-line')} onClick={()=>setDraft({...draft,color:c})}>{NOTE_COLORS[c]}</button>)}</div></fieldset>
   <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={draft.pinned} onChange={e=>setDraft({...draft,pinned:e.target.checked})}/> Sematkan di paling atas</label>
   <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={draft.shared} disabled={!mine} onChange={e=>setDraft({...draft,shared:e.target.checked})}/> Bagikan ke seluruh tim{!draft.shared&&<span className="text-ink-secondary">(sekarang hanya Anda yang bisa melihat)</span>}</label>
   <div className="flex flex-wrap justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setDraft(null)}>Batal</CancelButton>{draft.old&&(mine||who.isOwner)&&<Button variant="ghost" disabled={busy} onClick={()=>void remove(draft.old!)}><Trash2 className="h-4 w-4"/> Hapus</Button>}{draft.old&&<a className="inline-flex min-h-[40px] items-center gap-1.5 px-2 text-sm text-forest" target="_blank" rel="noreferrer" href={whatsAppShare([draft.title&&'*'+draft.title+'*',draft.body.replace(/^\[x\]/gm,'✓').replace(/^\[ \]/gm,'•')].filter(Boolean).join('\n\n'))}><MessageCircle size={16}/> WhatsApp</a>}<Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
  </form>}</Modal>
 </>;
}
export default NotesPage;
