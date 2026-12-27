import {useState} from 'react';
import {Plus} from 'lucide-react';
import {Badge,Button,CancelButton,Card,ErrorBanner,Input,Modal,Select,Textarea} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {cmsSchemas,emptyPost,videoPages,type CmsPost} from '@/domain/websiteCms';
import {generateId} from '@/utils/id';
import type {Change} from './api';
import {platformOf} from './isian';
import {PhotoField} from './Photo';
import {messageOf,photoSrc,useSite} from './context';
type Place=typeof videoPages[number];
type Row={id:string;data:CmsPost;pages:Place[];order:number};
const PAGES:Record<Place,string>={homepage:'Beranda',programs:'Pelatihan',farm:'Kebun Kami',guides:'Panduan'};
const STATUS=[{value:'ready',label:'Tampil'},{value:'draft',label:'Belum tampil'},{value:'archived',label:'Arsip'}];
export function VideosTab(){
 const {groups,latest,save,previews}=useSite(),[form,setForm]=useState<Row|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const rows:Row[]=groups.content_posts.map(e=>{const at=groups.content_placements.filter(p=>p.data.content_id===e.id&&p.data.is_active===true);return {id:e.id,data:e.data as unknown as CmsPost,pages:at.map(p=>p.data.page_key as Place),order:Math.min(9999,...at.map(p=>Number(p.data.sort_order)))};}).sort((a,b)=>a.order-b.order);
 const store=async(r:Row)=>{
  const url=r.data.source_url.trim().replace(/[?#].*$/,m=>/youtube\.com\/watch/.test(r.data.source_url)?m:''),platform=platformOf(url),data={...r.data,source_url:url,platform,rights_confirmed:!!r.data.thumbnail_url,category:platform==='youtube'?r.data.category:'Reels & TikTok' as const};
  const ok=cmsSchemas.content_posts.safeParse(data);if(!ok.success)throw new Error(ok.error.issues[0].path[0]==='source_url'?'Tempel tautan videonya, bukan tautan profil. Contoh: https://www.instagram.com/reel/…':ok.error.issues[0].message.includes('hak publikasi')?'Pilih foto sampul dulu supaya video bisa ditampilkan.':ok.error.issues[0].message);
  const changes:Change[]=[{group:'content_posts',id:r.id,data}],had=latest().content_placements.filter(p=>p.data.content_id===r.id);
  for(const page of videoPages){const id=r.id+':'+page,old=had.find(p=>p.id===id);if(r.pages.includes(page))changes.push({group:'content_placements',id,data:{content_id:r.id,page_key:page,section_key:'video-gallery',sort_order:Math.max(0,Math.min(9999,r.order)),is_active:true}});else if(old)changes.push({group:'content_placements',id,data:null});}
  await save(changes);
 };
 const open=(r:Row|null)=>{setError('');setForm(r??{id:generateId(),data:{...emptyPost,status:'ready'},pages:['homepage'],order:rows.length+1});};
 const tools=useRowTools<Row>({name:'Video website',rows,id:r=>r.id,label:r=>r.data.title,open,create:()=>open(null),remove:{verb:'Hapus',note:'Video dilepas dari website setelah diterbitkan. Video di Instagram atau TikTok tidak ikut terhapus.',askReason:false,run:r=>save([{group:'content_posts',id:r.id,data:null}])}});
 const put=(p:Partial<CmsPost>)=>setForm(f=>f&&{...f,data:{...f.data,...p}});
 const submit=async()=>{if(!form||busy)return;setBusy(true);setError('');try{await store(form);setForm(null);}catch(e){setError(messageOf(e));}finally{setBusy(false);}};
 const td='px-3 py-2',th='px-3 py-3 text-left font-medium';
 return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-ink-secondary">Video Instagram, TikTok, atau YouTube yang diputar di dalam website.</p><Button onClick={()=>open(null)}><Plus className="h-4 w-4"/> Tambah video</Button></div>
  <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(r=>({title:r.data.title,detail:r.pages.map(p=>PAGES[p]).join(', ')||'Belum dipilih',badges:<Badge tone={r.data.status==='ready'?'success':'neutral'}>{STATUS.find(s=>s.value===r.data.status)!.label}</Badge>}))}<table className="w-full text-sm"><thead className="border-b border-line bg-canvas text-xs text-ink-secondary"><tr>{tools.head}<th className={th}>Sampul</th><th className={th}>Judul</th><th className={th}>Tampil di halaman</th><th className={th}>Di website</th><th className={th}>Urutan</th><th className={th}>Tautan</th>{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{!rows.length&&<tr><td colSpan={8} className="p-5 text-center text-ink-secondary">Belum ada video. Tekan Tambah video, lalu tempel tautan Reels atau TikTok.</td></tr>}{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}
    <td className={td}>{r.data.thumbnail_url?<img src={photoSrc(r.data.thumbnail_url,previews)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-10 rounded-input bg-canvas object-cover"/>:'—'}</td><td className={td+' min-w-[12rem] font-medium'}><InlineEditableCell label={'Judul '+r.data.title} value={r.data.title} editable onSave={v=>store({...r,data:{...r.data,title:v}})}/></td><td className={td}>{r.pages.map(p=>PAGES[p]).join(', ')||'Belum dipilih'}</td>
    <td className={td}><InlineEditableCell label={'Status '+r.data.title} value={r.data.status} options={STATUS} editable onSave={v=>store({...r,data:{...r.data,status:v as CmsPost['status']}})}><Badge tone={r.data.status==='ready'?'success':'neutral'}>{STATUS.find(s=>s.value===r.data.status)!.label}</Badge></InlineEditableCell></td>
    <td className={td+' tabular-nums'}><InlineEditableCell label={'Urutan '+r.data.title} value={r.order} kind="number" min={0} max={9999} step={1} editable onSave={v=>store({...r,order:Number(v)||0})}/></td><td className={td}><a className="text-forest underline" href={r.data.source_url} target="_blank" rel="noopener noreferrer">Buka video</a></td>{tools.menuCell(r)}</tr>)}</tbody></table></Card>{tools.overlay}
  <Modal open={!!form} onClose={()=>{if(!busy)setForm(null);}} title={rows.some(r=>r.id===form?.id)?'Edit video':'Tambah video'}>{form&&<form className="space-y-4" onSubmit={e=>{e.preventDefault();void submit();}}>
   <Input label="Tautan video" required maxLength={1000} placeholder="https://www.instagram.com/reel/…" value={form.data.source_url} hint="Di Instagram atau TikTok: buka videonya, tekan Bagikan, lalu Salin tautan." onChange={e=>put({source_url:e.target.value})}/>
   <Input label="Judul video" required maxLength={160} placeholder="" value={form.data.title} onChange={e=>put({title:e.target.value})}/><Textarea label="Penjelasan singkat" rows={2} maxLength={2000} placeholder="" value={form.data.caption} onChange={e=>put({caption:e.target.value})}/>
   <PhotoField label="Foto sampul" value={form.data.thumbnail_url} onChange={thumbnail_url=>put({thumbnail_url})}/>
   <fieldset><legend className="text-[13px] font-medium text-ink">Tampil di halaman</legend><div className="grid grid-cols-2">{videoPages.map(p=><label key={p} className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={form.pages.includes(p)} onChange={e=>setForm({...form,pages:e.target.checked?[...form.pages,p]:form.pages.filter(x=>x!==p)})}/>{PAGES[p]}</label>)}</div></fieldset>
   <div className="grid grid-cols-2 gap-4"><Select label="Bentuk video" value={form.data.format} options={[{value:'vertical',label:'Tegak'},{value:'landscape',label:'Mendatar'}]} onChange={e=>put({format:e.target.value as CmsPost['format']})}/><Select label="Di website" value={form.data.status} options={STATUS} onChange={e=>put({status:e.target.value as CmsPost['status']})}/></div>
   {error&&<ErrorBanner message={error}/>}
   <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setForm(null)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan draf'}</Button></div></form>}</Modal></div>;
}
