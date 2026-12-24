import {useState} from 'react';
import {ArrowLeft,Plus} from 'lucide-react';
import {Badge,Button,Card,Input,Select,Textarea} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {cmsSchemas,type Article} from '@/domain/websiteCms';
import type {Change} from './api';
import {PhotoField} from './Photo';
import {Preview} from './Preview';
import {SaveBar} from './SaveBar';
import {moved} from './isian';
import {RowButtons} from './SectionFields';
import {messageOf,photoSrc,slugOf,useSite} from './context';
import {useKept} from './useKept';
import {useWide} from './useWide';
type Row={id:string;data:Article};
const STATUS=[{value:'ready',label:'Tampil'},{value:'draft',label:'Belum tampil'},{value:'archived',label:'Arsip'}];
const blank:Article={title:'',category:'Pemula',summary:'',image:'',alt:'',sort_order:0,status:'draft',sections:[{heading:'',body:''}]};
/** Penyimpanan pertama membawa semua panduan bawaan, karena website memakai salah satu: bawaan atau yang disimpan. */
function useSaveArticles(){
 const {draft,groups,latest,save}=useSite();
 return (changes:Change[])=>{
  const first=!draft.groups.articles?.length&&!latest().articles.some(a=>draft.groups.articles?.includes(a));
  return save([...(first?groups.articles.filter(a=>!changes.some(c=>c.id===a.id)).map(a=>({group:'articles' as const,id:a.id,data:a.data})):[]),...changes]);
 };
}
const check=(data:Article)=>{const r=cmsSchemas.articles.safeParse(data);if(!r.success)throw new Error((r.error.issues[0].path[0]==='sections'?'Isi panduan belum lengkap: ':'')+r.error.issues[0].message);};
export function ArticlesTab(){
 const {groups,latest,previews}=useSite(),save=useSaveArticles(),[edit,setEdit]=useState<string|null>(null);
 const rows=(groups.articles as unknown as Row[]).slice().sort((a,b)=>a.data.sort_order-b.data.sort_order);
 const cell=(r:Row,k:keyof Article)=>async(v:string)=>{const now=latest().articles.find(a=>a.id===r.id)?.data??r.data,data={...now,[k]:k==='sort_order'?Number(v)||0:v.trim()} as Article;check(data);await save([{group:'articles',id:r.id,data}]);};
 const tools=useRowTools<Row>({name:'Panduan website',rows,id:r=>r.id,label:r=>r.data.title,open:r=>setEdit(r.id),create:()=>setEdit('baru'),
  remove:{verb:'Hapus',note:'Panduan dihapus dari draf dan hilang dari website setelah diterbitkan. Bila hanya ingin menyembunyikan, ubah kolom Di website.',askReason:false,run:r=>save([{group:'articles',id:r.id,data:null}])}});
 if(edit)return <Editor id={edit} close={()=>setEdit(null)} opened={setEdit}/>;
 const td='px-3 py-2',th='px-3 py-3 text-left font-medium';
 return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-ink-secondary">Bacaan hidroponik di halaman Panduan. <span className="sm:hidden">Tekan panduan untuk menulis isinya.</span><span className="hidden sm:inline">Klik kanan pada baris, lalu Edit semua isian untuk menulis isinya.</span></p><Button onClick={()=>setEdit('baru')}><Plus className="h-4 w-4"/> Tulis panduan</Button></div>
  <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(r=>({title:r.data.title,detail:r.data.category,badges:<Badge tone={r.data.status==='ready'?'success':'neutral'}>{STATUS.find(s=>s.value===r.data.status)!.label}</Badge>}))}<table className="w-full text-sm"><thead className="border-b border-line bg-canvas text-xs text-ink-secondary"><tr>{tools.head}<th className={th}>Foto</th><th className={th}>Judul</th><th className={th}>Topik</th><th className={th}>Ringkasan</th><th className={th}>Di website</th><th className={th}>Urutan</th>{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{!rows.length&&<tr><td colSpan={8} className="p-5 text-center text-ink-secondary">Belum ada panduan.</td></tr>}{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}
    <td className={td}>{r.data.image?<img src={photoSrc(r.data.image,previews)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-11 w-14 rounded-input bg-canvas object-cover"/>:'—'}</td><td className={td+' min-w-[14rem] font-medium'}><InlineEditableCell label={'Judul '+r.data.title} value={r.data.title} editable onSave={cell(r,'title')}/></td><td className={td}><InlineEditableCell label={'Topik '+r.data.title} value={r.data.category} editable onSave={cell(r,'category')}/></td><td className={td+' min-w-[16rem] text-ink-secondary'}><InlineEditableCell label={'Ringkasan '+r.data.title} value={r.data.summary} editable onSave={cell(r,'summary')}/></td>
    <td className={td}><InlineEditableCell label={'Status '+r.data.title} value={r.data.status} options={STATUS} editable onSave={cell(r,'status')}><Badge tone={r.data.status==='ready'?'success':'neutral'}>{STATUS.find(s=>s.value===r.data.status)!.label}</Badge></InlineEditableCell></td><td className={td+' tabular-nums'}><InlineEditableCell label={'Urutan '+r.data.title} value={r.data.sort_order} kind="number" min={0} max={9999} step={1} editable onSave={cell(r,'sort_order')}/></td>{tools.menuCell(r)}</tr>)}</tbody></table></Card>{tools.overlay}</div>;
}
function Editor({id,close,opened}:{id:string;close:()=>void;opened:(id:string)=>void}){
 const {groups}=useSite(),save=useSaveArticles(),wide=useWide(),isNew=id==='baru',saved=(groups.articles.find(a=>a.id===id)?.data as unknown as Article|undefined)??{...blank,sort_order:Math.min(9999,groups.articles.length+1)};
 const kept=useKept<Article>('panduan-'+id,saved),v=kept.value,[busy,setBusy]=useState(false),[error,setError]=useState(''),[look,setLook]=useState(false);
 const set=(p:Partial<Article>)=>kept.set({...v,...p}),part=(i:number,p:Partial<Article['sections'][number]>)=>set({sections:v.sections.map((s,j)=>j===i?{...s,...p}:s)});
 const store=async()=>{setBusy(true);setError('');try{check(v);const to=isNew?slugOf(v.title,groups.articles.map(a=>a.id)):id;await save([{group:'articles',id:to,data:v}]);kept.discard();if(isNew)opened(to);}catch(e){setError(messageOf(e));}finally{setBusy(false);}};
 const slug=isNew?'panduan-baru':id,shown={...groups,articles:[...groups.articles.filter(a=>a.id!==id),{id:slug,data:{...v,title:v.title||'Judul panduan',summary:v.summary||'Ringkasan',category:v.category||'Topik',image:v.image||'/images/kebun/semai.webp',alt:v.alt||'Foto panduan',sections:v.sections.map(s=>({...s,body:s.body||'…'})),status:'ready'} as unknown as Record<string,unknown>}]};
 const preview=<Preview groups={shown} path={'/panduan/'+slug}/>;
 return <div className="space-y-4"><div className="flex items-center justify-between gap-2"><Button variant="ghost" onClick={close}><ArrowLeft className="h-4 w-4"/> Semua panduan</Button>{!wide&&<Button variant="outline" onClick={()=>setLook(!look)}>{look?'Kembali mengisi':'Lihat hasil'}</Button>}</div>
  <div className="grid gap-5 lg:grid-cols-2"><div className={'min-w-0 space-y-4 '+(!wide&&look?'hidden':'')}>
   <Input label="Judul" maxLength={160} placeholder="" value={v.title} onChange={e=>set({title:e.target.value})}/><Textarea label="Ringkasan" rows={2} maxLength={300} value={v.summary} hint="Satu atau dua kalimat. Tampil di daftar panduan dan di Google." onChange={e=>set({summary:e.target.value})}/>
   <div className="grid gap-4 sm:grid-cols-2"><Input label="Topik" maxLength={60} value={v.category} onChange={e=>set({category:e.target.value})}/><Select label="Di website" value={v.status} options={STATUS} onChange={e=>set({status:e.target.value as Article['status']})}/></div>
   <PhotoField value={v.image} alt={v.alt} onChange={(image,alt)=>set({image,alt})}/>
   {v.sections.map((s,i)=><fieldset key={i} className="space-y-3 rounded-card border border-line p-3"><div className="flex items-center justify-between"><strong className="text-sm font-medium">Bagian {i+1}</strong><RowButtons at={i} count={v.sections.length} name={'bagian '+(i+1)} move={to=>set({sections:moved(v.sections,i,to)})} remove={v.sections.length>1?()=>set({sections:v.sections.filter((_,j)=>j!==i)}):undefined}/></div>
    <Input id={'sub-'+i} label="Subjudul" maxLength={160} placeholder="" value={s.heading} onChange={e=>part(i,{heading:e.target.value})}/><Textarea id={'isi-'+i} label="Isi" rows={6} maxLength={4000} hint="Awali baris dengan - untuk daftar. Tulis [teks](/belanja) untuk tautan, dan kolom | kolom untuk tabel. Subjudul Sumber tampil kecil di akhir panduan." value={s.body} onChange={e=>part(i,{body:e.target.value})}/></fieldset>)}
   <Button variant="outline" disabled={v.sections.length>=20} onClick={()=>set({sections:[...v.sections,{heading:'',body:''}]})}><Plus className="h-4 w-4"/> Tambah bagian</Button>
   <SaveBar dirty={kept.dirty} busy={busy} error={error} onSave={()=>void store()} onDiscard={()=>{kept.discard();setError('');}}/></div>
   {wide?<div className="sticky top-20 h-[calc(100dvh-7rem)] min-h-[420px]">{preview}</div>:look&&<div className="h-[70dvh]">{preview}</div>}</div></div>;
}
