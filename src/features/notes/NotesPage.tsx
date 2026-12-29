import {BlockOrder} from './BlockOrder';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {Columns3,List,ListChecks,MessageCircle,Plus,Search,Trash2} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {toggleLine,asChecklist,mayReadNote,NOTE_COLORS,parseLines,type NoteColor} from '@/domain/notebook';
import {whatsAppShare} from '@/domain/invoicePayment';
import type {WorkRow,WorkValues} from '@/domain/worktables';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {askConfirm} from '@/components/ui/confirm';
import {Button,CancelButton,EmptyState,ErrorBanner,Input,LoadingState,Modal,PageHeader,Select,Textarea} from '@/components/ui';
import {Tabs} from '@/components/ui/Tabs';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
import {WorkdaysPanel} from './WorkdaysPanel';
import {BODY_LIMIT,cardBody,cleanLinks,packCard,readCard,STAGES,type NoteCard,type Stage} from '@/domain/noteCard';
import {NoteBoard} from './NoteBoard';
import {noteItem,noteTint as tint} from './noteItem';
import {LinkEditor} from './NoteLinks';

import {Workspace} from './Workspace';
import {progress} from '@/domain/workspace';
interface Draft extends NoteCard {id:string;old?:WorkRow;date:string;title:string;color:NoteColor;pinned:boolean;shared:boolean;by:string}
export function NotesPage(){
 const {currentUser,can}=useApp(),[params,setParams]=useSearchParams(),tab=params.get('bagian')==='ruang'?'ruang':params.get('bagian')==='hari-kerja'?'hari-kerja':'catatan';
 const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]),staff=useLiveQuery(()=>db.staff.toArray(),[]);
 if(!settings||!staff)return <LoadingState/>;
 const who={id:currentUser.id,isOwner:currentUser.role==='OWNER',can};
 return <div className="space-y-4">
  <PageHeader title="Catatan" subtitle="Atur catatan pribadi dan tim, pantau tenggat, atau rekap hari kerja."/>
  <Tabs label="Bagian catatan" value={tab} onChange={k=>setParams(k==='catatan'?{}:{bagian:k},{replace:true})} options={[{k:'catatan',l:'Catatan'},{k:'hari-kerja',l:'Hari kerja'},{k:'ruang',l:'Ruang kerja'}]}/>
  {tab!=='hari-kerja'?<Notes workspace={tab==='ruang'} initial={params.get('menu')??''} key={currentUser.id+':'+params.toString()} rows={(settings.worktables?.notes??[]).filter(r=>!r.archivedAt&&mayReadNote(r,currentUser.id))} staffName={id=>staff.find(s=>s.id===id)?.fullName??'Anggota tim'} who={who} start={params.get('cari')??''}/>
  :<WorkdaysPanel rows={(settings.worktables?.workdays??[]).filter(r=>!r.archivedAt)} staffName={id=>staff.find(s=>s.id===id)?.fullName??'Anggota tim'} who={who}/>}
 </div>;
}
export type Who={id:string;isOwner:boolean;can:ReturnType<typeof useApp>['can']};
function Notes({rows,staffName,who,start,workspace,initial}:{workspace:boolean;initial:string;rows:WorkRow[];staffName:(id:unknown)=>string;who:Who;start:string}){
 const {notify}=useApp(),[query,setQuery]=useState(start),[draft,setDraft]=useState<Draft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [list,setList]=useState(false),[filter,setFilter]=useState('all'),today=getJakartaToday();
 const afterSave=useRef<(()=>void)|undefined>(undefined);
 const [auto,setAuto]=useState(false);
 const problem=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(error&&!busy)problem.current?.focus();},[error,busy]);
 const shown=useMemo(()=>{
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  return rows.map(noteItem).filter(({row:r,data,name})=>{
   if(filter==='late'&&(!data.due||data.due>=today||data.stage===STAGES[2]))return false;
   if(filter==='team'&&r.values.shared!==1||filter==='private'&&r.values.shared===1)return false;
   if(filter==='links'&&!data.links.length)return false;
   if(filter==='today'&&(data.due!==today||data.stage===STAGES[2]))return false;
   const text=[name,data.body,data.stage,data.due,formatDateShort(data.due),formatDateShort(String(r.values.date)),...data.links.flatMap(l=>[l.name,l.url])].join(' ').toLowerCase();
   return words.every(w=>text.includes(w));
  }).sort(({row:a},{row:b})=>Number(b.values.pinned)-Number(a.values.pinned)||String(b.values.date).localeCompare(String(a.values.date))||b.updatedAt.localeCompare(a.updatedAt));
 },[rows,query,filter,today]);
 const create=(stage:Stage=STAGES[0],checklist=false)=>{afterSave.current=undefined;setError('');setAuto(false);setDraft({id:generateId(),date:today,title:'',body:checklist?'[ ] ':'',stage,due:'',links:[],color:'putih',pinned:false,shared:false,by:who.id});};
 const open=(r:WorkRow)=>{const v=r.values;afterSave.current=undefined;setError('');setAuto(false);setDraft({id:r.id,old:r,date:String(v.date),title:String(v.title),...readCard(String(v.body)),color:v.color as NoteColor,pinned:v.pinned===1,shared:v.shared===1,by:String(v.by)});};
 const patch=async(r:WorkRow,values:Partial<Record<string,string|number>>|null,done:string)=>{try{await saveWorkrow('notes',{id:r.id,old:r},values&&{...r.values,...values} as WorkValues,who);if(done)notify(done);}catch(e){notify(e instanceof Error?e.message:'Gagal menyimpan.','error');}};
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!draft||busy)return;setBusy(true);setError('');
  try{
   const text=draft.body.split('\n').filter(l=>l.trim()!=='[ ]').join('\n').trimEnd(),links=cleanLinks(draft.links);
   if(!draft.title.trim()&&!text.trim()&&!links.length)throw new Error('Tulis judul, isi, atau tambahkan tautan dulu.');
   const counts=progress(text);
   const body=packCard({...draft,body:text,links,stage:auto&&counts.total&&counts.done===counts.total?STAGES[2]:draft.stage});
   // Beri catatan yang hanya berisi tautan judul agar tetap dapat dicari di pencarian umum.
   const title=draft.title.trim()||text.trim()?draft.title:(links[0].name||new URL(links[0].url).hostname).slice(0,200);
   await saveWorkrow('notes',{id:draft.id,old:draft.old},{date:draft.date,title,body,color:draft.color,pinned:Number(draft.pinned),shared:Number(draft.shared),by:draft.by},who);
   afterSave.current?.();afterSave.current=undefined;notify('Catatan disimpan.');setDraft(null);
  }
  catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan.');}finally{setBusy(false);}};
 const remove=async(r:WorkRow)=>{if(await askConfirm('Hapus catatan ini dari daftar?','Hapus',true)){setDraft(null);await patch(r,null,'Catatan dihapus.');}};
 const mine=!draft||draft.by===who.id;
 return <>
  {workspace?<Workspace initial={initial} today={today} notes={shown} open={i=>open(i.row)} create={(seed,after)=>{afterSave.current=after;
   setAuto(false);setError('');setDraft({id:generateId(),date:today,stage:STAGES[0],links:[],color:'putih',pinned:false,shared:false,by:who.id,...seed});
  }}/>:<>
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div role="group" aria-label="Tampilan catatan" className="inline-flex gap-1 rounded-input border border-line bg-surface p-1">
    <Button size="sm" variant={list?'ghost':'secondary'} aria-pressed={!list} onClick={()=>setList(false)}><Columns3 size={15}/> Papan</Button>
    <Button size="sm" variant={list?'secondary':'ghost'} aria-pressed={list} onClick={()=>setList(true)}><List size={15}/> Daftar</Button>
   </div>
   <div className="flex flex-wrap gap-2">
    <Button size="sm" onClick={()=>create()}><Plus size={16}/> Tulis catatan</Button>
    <Button size="sm" variant="outline" onClick={()=>create(STAGES[0],true)}><ListChecks size={16}/> Daftar centang</Button>
   </div>
  </div>
  <div className="flex gap-2">
   <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-input border border-line bg-surface px-3"><Search size={16} className="shrink-0 text-ink-muted"/><input type="search" aria-label="Cari catatan" placeholder="Cari catatan" className="w-full min-w-0 bg-transparent text-sm outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <select aria-label="Filter catatan" className="max-w-[47%] rounded-input border border-line bg-surface px-2 text-sm text-ink" value={filter} onChange={e=>setFilter(e.target.value)}>
    <option value="all">Semua catatan</option><option value="today">Tenggat hari ini</option><option value="late">Terlambat</option>
    <option value="links">Ada lampiran</option><option value="team">Tim</option><option value="private">Hanya saya</option>
   </select>
  </div>
  {!shown.length&&(list||query||filter!=='all')?<EmptyState title={rows.length?'Tidak ada catatan yang cocok':'Belum ada catatan'} description={rows.length?'Coba kata lain atau ubah filter.':'Gunakan Tulis catatan untuk memulai.'} action={rows.length?<Button variant="outline" onClick={()=>{setQuery('');setFilter('all');}}>Tampilkan semua</Button>:undefined}/>
   :<NoteBoard items={shown} list={list} today={today} staffName={staffName} open={open} create={create} patch={patch} failed={msg=>notify(msg,'error')}/>}
  </>}
  <Modal open={!!draft} title={draft?.old?'Ubah catatan':'Catatan baru'} onClose={()=>{if(!busy)setDraft(null);}}>{draft&&<form className="space-y-3" onSubmit={e=>void save(e)}>
   <Input label="Judul (boleh kosong)" maxLength={200} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
   <Textarea label="Isi" rows={4} placeholder="Tulis rincian atau langkah pekerjaan…" maxLength={BODY_LIMIT} value={draft.body} onChange={e=>{const v=e.target.value;setDraft({...draft,body:v.length===draft.body.length+1&&/\[( |x)\] [^\n]+\n$/.test(v)?v+'[ ] ':v});}}/>
   <div className="space-y-2"><Button size="sm" variant="outline" onClick={()=>setDraft({...draft,body:asChecklist(draft.body)})}><ListChecks className="h-4 w-4"/> {parseLines(draft.body).some(l=>l.check)?'Jadikan teks biasa':'Jadikan daftar centang'}</Button></div>
   <details className="rounded-input border border-line p-2 text-sm">
    <summary className="cursor-pointer py-1 font-medium text-forest">Blok tulisan dan aturan</summary>
    <div className="my-2 flex flex-wrap gap-2">{['Judul bagian','Langkah','Pemisah','Keputusan'].map((label,i)=><Button key={label} size="sm" variant="outline" onClick={()=>{
     const body=[draft.body,['## ','[ ] ','────────','Keputusan: '][i]].filter(Boolean).join('\n');
     if(body.length>BODY_LIMIT){setError('Batas isi tercapai.');return;}
     setDraft({...draft,body});const box=document.querySelector<HTMLTextAreaElement>('[role="dialog"] textarea');if(box){box.focus();requestAnimationFrame(()=>box.setSelectionRange(body.length,body.length));}
    }}>{label}</Button>)}</div>
    <BlockOrder text={draft.body} change={body=>setDraft({...draft,body})}/>
    {parseLines(draft.body).map((line,i)=>line.check&&line.text.trim()?<label key={i} className="flex min-h-10 items-center gap-2 break-all"><input type="checkbox" aria-label={'Langkah di editor '+line.text} checked={line.done} onChange={()=>setDraft({...draft,body:toggleLine(draft.body,i)})}/>{line.text}</label>:null)}
    <label className="flex items-start gap-2"><input type="checkbox"  className="mt-1 h-4 w-4" checked={auto} onChange={e=>setAuto(e.target.checked)}/> Saat menyimpan kali ini, ubah status menjadi Selesai jika semua langkah sudah dicentang.</label>
   </details>
   <LinkEditor links={draft.links} change={links=>setDraft({...draft,links})}/>
   <div className="grid gap-2 sm:grid-cols-3">
    <Input label="Tanggal" type="date" required value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/>
    <Select label="Status" value={draft.stage} onChange={e=>setDraft({...draft,stage:e.target.value as Stage})} options={STAGES.map(s=>({value:s,label:s}))}/>
    <Input label="Tenggat (opsional)" type="date" value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/>
   </div>
   <fieldset><legend className="mb-1 text-sm font-medium">Warna</legend><div className="flex flex-wrap gap-2">{(Object.keys(NOTE_COLORS) as NoteColor[]).map(c=><button key={c} type="button" aria-pressed={draft.color===c} style={tint(c)} className={'min-h-[40px] rounded-full border px-3 text-sm '+(draft.color===c?'border-forest font-semibold':'border-line')} onClick={()=>setDraft({...draft,color:c})}>{NOTE_COLORS[c]}</button>)}</div></fieldset>
   <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={draft.pinned} onChange={e=>setDraft({...draft,pinned:e.target.checked})}/> Sematkan di paling atas</label>
   <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={draft.shared} disabled={!mine} onChange={e=>setDraft({...draft,shared:e.target.checked})}/> Bagikan ke seluruh tim{!draft.shared&&<span className="text-ink-secondary">(sekarang hanya Anda yang bisa melihat)</span>}</label>
   {cardBody(draft).length>3500&&<p className="text-sm text-ink-secondary">{cardBody(draft).length} dari 4.000 karakter termasuk rincian kartu.</p>}
   {error&&<div ref={problem} tabIndex={-1} className="scroll-mb-24"><ErrorBanner message={error}/></div>}
   {draft.old&&<div className="flex flex-wrap items-center justify-between gap-2">{(mine||who.isOwner)&&<Button variant="ghost" disabled={busy} onClick={()=>void remove(draft.old!)}><Trash2 className="h-4 w-4"/> Hapus</Button>}<a className="inline-flex min-h-[40px] items-center gap-1.5 px-2 text-sm text-forest" target="_blank" rel="noreferrer" href={whatsAppShare([draft.title&&'*'+draft.title+'*',draft.body.replace(/^\[x\]/gm,'✓').replace(/^\[ \]/gm,'•')].filter(Boolean).join('\n\n'))}><MessageCircle size={16}/> WhatsApp</a></div>}
   <div className="flex flex-wrap justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setDraft(null)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
  </form>}</Modal>
 </>;
}
export default NotesPage;
