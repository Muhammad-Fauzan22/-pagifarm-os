import {useEffect,useState} from 'react';
import {Button,CancelButton,Card,ErrorBanner,LoadingState,Modal} from '@/components/ui';
import {sitePageMeta,sitePages,type PageContent} from '@/domain/websiteCms';
import {readHistory,readVersion,type Change,type History,type Version} from './api';
import {messageOf,useSite} from './context';
const when=(v:string)=>new Date(v).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'});
const GROUP:Record<string,string>={pages:'Halaman',articles:'Panduan',catalog_products:'Produk',catalog_programs:'Program',content_posts:'Video',content_placements:'Letak video',site_settings:'Pengaturan',site_strings:'Teks lama',page_sections:'Bagian video'};
export function HistoryTab({people}:{people:Record<string,string>}){
 const {draft,groups,save,busy}=useSite(),[history,setHistory]=useState<History|null>(null),[error,setError]=useState(''),[version,setVersion]=useState<Version|null>(null),[picked,setPicked]=useState<string[]>([]);
 useEffect(()=>{let on=true;readHistory().then(h=>{if(on)setHistory(h);}).catch(e=>{if(on)setError(messageOf(e));});return()=>{on=false;};},[draft.revision,draft.published_revision]);
 const open=(id:number)=>{setError('');setPicked([]);void readVersion(id).then(setVersion).catch(e=>setError(messageOf(e)));};
 const choices=version?[...sitePages.filter(p=>version.payload.pages?.[p]).map(p=>({key:'pages/'+p,label:'Halaman '+sitePageMeta[p].label})),...(version.payload.articles??[]).map(a=>({key:'articles/'+a.id,label:'Panduan: '+a.title}))]:[];
 const restore=async()=>{
  if(!version)return;setError('');
  const changes:Change[]=picked.map(k=>{const [group,id]=k.split('/');if(group==='pages'){const old=version.payload.pages![id as keyof typeof sitePageMeta] as PageContent;return {group:'pages',id,data:old};}const data:Record<string,unknown>={...version.payload.articles!.find(a=>a.id===id)!,status:'ready'};delete data.id;return {group:'articles',id,data};});
  if(!draft.groups.articles?.length&&picked.some(k=>k.startsWith('articles/')))changes.unshift(...groups.articles.filter(a=>!picked.includes('articles/'+a.id)).map(a=>({group:'articles' as const,id:a.id,data:a.data})));
  try{await save(changes);setVersion(null);}catch(e){setError(messageOf(e));}
 };
 const name=(id:string)=>people[id]??'Pengguna lain';
 return <div className="space-y-4">{error&&!version&&<ErrorBanner message={error}/>}{!history&&!error&&<LoadingState/>}
  {history&&<div className="grid gap-4 lg:grid-cols-2"><Card><h2 className="font-semibold">Yang pernah terbit</h2><ul className="mt-2 divide-y divide-line">{!history.publications.length&&<li className="py-3 text-sm text-ink-secondary">Belum ada.</li>}{history.publications.map(p=><li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span>{when(p.published_at)}<span className="block text-xs text-ink-secondary">oleh {name(p.actor_id)}</span></span><Button size="sm" variant="outline" onClick={()=>open(p.id)}>Ambil isi lama</Button></li>)}</ul></Card>
   <Card><h2 className="font-semibold">Perubahan terakhir</h2><ul className="mt-2 divide-y divide-line">{history.events.map(e=><li key={e.id} className="py-2.5 text-sm">{e.action==='publish'?'Website diterbitkan':(GROUP[e.group_key??'']??'Isi')+(e.action==='delete_draft'?' dihapus':' disimpan')+(e.record_id&&e.group_key!=='site_settings'?': '+(sitePageMeta[e.record_id as keyof typeof sitePageMeta]?.label??groups[e.group_key as keyof typeof groups]?.map(r=>r.id===e.record_id?String(r.data.name??r.data.title??''):'').find(Boolean)??''):'').replace(/: $/,'')}<span className="block text-xs text-ink-secondary">{when(e.created_at)} oleh {name(e.actor_id)}</span></li>)}</ul></Card></div>}
  <Modal open={!!version} onClose={()=>setVersion(null)} title={version?'Isi tanggal '+when(version.published_at):''}><div className="space-y-4">{error&&<ErrorBanner message={error}/>}
   {choices.length?<><p className="text-sm text-ink-secondary">Pilih yang ingin dikembalikan. Isinya masuk ke draf dulu, jadi website belum berubah sampai Anda menerbitkan. Harga dan stok tidak ikut dikembalikan.</p><div className="max-h-[45dvh] overflow-y-auto">{choices.map(c=><label key={c.key} className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" checked={picked.includes(c.key)} onChange={e=>setPicked(e.target.checked?[...picked,c.key]:picked.filter(x=>x!==c.key))}/>{c.label}</label>)}</div></>:<p className="text-sm">Versi ini dibuat sebelum isi halaman bisa disimpan, jadi tidak ada halaman yang bisa dikembalikan.</p>}
   <div className="flex justify-end gap-2"><CancelButton onClick={()=>setVersion(null)}>Batal</CancelButton><Button disabled={busy||!picked.length} onClick={()=>void restore()}>Kembalikan ke draf</Button></div></div></Modal></div>;
}
