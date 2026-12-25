import {askConfirm} from '@/components/ui/confirm';
import {useState} from 'react';
import {ChevronDown,Eye,EyeOff} from 'lucide-react';
import {Button,Input,Select,Textarea} from '@/components/ui';
import {sectionLabels,sitePageMeta,sitePages,type PageContent,type PageSection,type SectionType,type SitePage} from '@/domain/websiteCms';
import {Fields,RowButtons} from './SectionFields';
import {moved,newSection,problemOf,SECTION_FIELDS,SECTION_HELP} from './isian';
import {PhotoField} from './Photo';
import {Preview} from './Preview';
import {SaveBar} from './SaveBar';
import {messageOf,useSite} from './context';
import {useKept} from './useKept';
import {useWide} from './useWide';

export function PagesTab(){
 const {groups,save}=useSite(),wide=useWide(),[page,setPage]=useState<SitePage>(()=>sitePages.find(p=>p===new URLSearchParams(location.search).get('halaman'))??'home');
 const saved=groups.pages.find(e=>e.id===page)!.data as unknown as PageContent,kept=useKept<PageContent>('halaman-'+page,saved),value=kept.value;
 const [open,setOpen]=useState<string|null>(null),[look,setLook]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[adding,setAdding]=useState<SectionType|''>('');
 const put=(sections:PageSection[])=>kept.set({...value,sections});
 const edit=(id:string,next:PageSection)=>put(value.sections.map(s=>s.id===id?next:s));
 const focus=(id:string)=>{setOpen(id);setLook(false);requestAnimationFrame(()=>document.getElementById('bagian-'+id)?.scrollIntoView({block:'nearest',behavior:'smooth'}));};
 const store=async()=>{
  const p=problemOf(value);if(p){setError(p.message);if(p.section)focus(p.section);return;}
  setBusy(true);setError('');try{await save([{group:'pages',id:page,data:value}]);kept.discard();}catch(e){setError(messageOf(e));}finally{setBusy(false);}
 };
 const shown={...groups,pages:groups.pages.map(e=>e.id===page?{id:page,data:value as unknown as Record<string,unknown>}:e)};
 const preview=<Preview groups={shown} path={sitePageMeta[page].path} section={open??undefined} onSection={(id,path)=>{const at=sitePages.find(p=>sitePageMeta[p].path===path);if(at&&at!==page){setPage(at);setError('');}focus(id);}}/>;
 return <div className="space-y-4">
  <div className="flex items-end gap-2"><Select label="Halaman" value={page} options={sitePages.map(p=>({value:p,label:sitePageMeta[p].label}))} onChange={e=>{setPage(e.target.value as SitePage);setOpen(null);setError('');}}/>
   {!wide&&<Button variant="outline" className="shrink-0" onClick={()=>setLook(!look)}>{look?'Kembali mengisi':'Lihat hasil'}</Button>}</div>
  <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
   <div className={'min-w-0 space-y-3 '+(!wide&&look?'hidden':'')}>
    <p className="text-sm text-ink-secondary">{wide?'Klik bagian di daftar ini, atau klik langsung di gambar website di sebelah kanan.':'Buka satu bagian untuk mengubah isinya.'}</p>
    <ol className="divide-y divide-line rounded-card border border-line bg-surface">{value.sections.map((s,i)=>{const on=open===s.id,name=s.title||sectionLabels[s.type];return <li key={s.id} id={'bagian-'+s.id} className="scroll-mt-24">
     <div className="flex items-center gap-1 py-1 pl-3 pr-1"><button type="button" aria-expanded={on} className="flex min-h-[48px] min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest" onClick={()=>setOpen(on?null:s.id)}><ChevronDown className={'h-4 w-4 shrink-0 text-ink-muted transition-transform '+(on?'':'-rotate-90')}/><span className={'min-w-0 '+(s.hidden?'opacity-50':'')}><span className="block truncate text-sm font-medium text-ink">{name}</span><span className="block text-xs text-ink-secondary">{sectionLabels[s.type]}{s.hidden?', disembunyikan':''}</span></span></button>
      <button type="button" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-secondary hover:bg-canvas sm:h-9 sm:w-9" aria-pressed={!s.hidden} aria-label={(s.hidden?'Tampilkan ':'Sembunyikan ')+name} title={s.hidden?'Tampilkan':'Sembunyikan'} onClick={()=>{const next={...s};if(s.hidden)delete next.hidden;else next.hidden=true;edit(s.id,next);}}>{s.hidden?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4"/>}</button>
      <RowButtons at={i} count={value.sections.length} name={name} move={to=>put(moved(value.sections,i,to))}/></div>
     {on&&<div className="space-y-4 border-t border-line bg-canvas/50 p-3 sm:p-4"><Fields fields={SECTION_FIELDS[s.type]} value={s as unknown as Record<string,unknown>} set={v=>edit(s.id,v as unknown as PageSection)}/>
      <Button size="sm" variant="ghost" onClick={async()=>{if(await askConfirm(`Hapus bagian “${name}” dari halaman ini?`,'Hapus bagian',true)){put(value.sections.filter(x=>x.id!==s.id));setOpen(null);}}}>Hapus bagian ini</Button></div>}
    </li>;})}</ol>
    <div className="flex items-end gap-2"><Select label="Tambah bagian" value={adding} options={[{value:'',label:'Pilih jenis bagian'},...(Object.keys(sectionLabels) as SectionType[]).map(t=>({value:t,label:sectionLabels[t]+': '+SECTION_HELP[t].toLowerCase()}))]} onChange={e=>setAdding(e.target.value as SectionType|'')}/>
     <Button variant="outline" className="shrink-0" disabled={!adding||value.sections.length>=24} onClick={()=>{if(!adding)return;const s=newSection(adding,value.sections.map(x=>x.id));put([...value.sections,s]);setAdding('');focus(s.id);}}>Tambah</Button></div>
    <details className="rounded-card border border-line bg-surface p-4"><summary className="cursor-pointer text-sm font-medium text-ink">Tampilan di Google dan saat dibagikan</summary><div className="mt-4 space-y-4">
     <Input label="Judul di Google" maxLength={70} value={value.title} onChange={e=>kept.set({...value,title:e.target.value})}/><Textarea label="Penjelasan di Google" maxLength={200} value={value.description} onChange={e=>kept.set({...value,description:e.target.value})}/>
     <PhotoField label="Gambar saat tautan dibagikan" value={value.image} onChange={image=>kept.set({...value,image})}/><p className="text-xs text-ink-muted">Bagian ini baru berubah di Google dan WhatsApp setelah website dibangun ulang.</p></div></details>
    <SaveBar dirty={kept.dirty} busy={busy} error={error} onSave={()=>void store()} onDiscard={()=>{kept.discard();setError('');}}/>
   </div>
   {wide?<div className="sticky top-20 h-[calc(100dvh-7rem)] min-h-[420px]">{preview}</div>:look&&<div className="h-[70dvh]">{preview}</div>}
  </div></div>;
}
