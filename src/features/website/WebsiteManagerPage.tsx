import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {ExternalLink,Globe} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {Button,Card,ErrorBanner,LoadingState,PageHeader} from '@/components/ui';
import type {CmsDraft} from '@/domain/websiteCms';
import {withDefaults} from '@/domain/websiteDraft';
import {isCloud} from '@/repositories/cloud/client';
import {db} from '@/repositories/local/db';
import {publishDraft,readDraft,saveDraft,SITE_URL,type Change} from './api';
import {ArticlesTab} from './ArticlesTab';
import {CatalogTab} from './CatalogTab';
import {messageOf,SiteContext,type Site} from './context';
import {HistoryTab} from './HistoryTab';
import {PagesTab} from './PagesTab';
import {PhotosTab} from './Photo';
import {PublishDialog} from './Publish';
import {SettingsTab} from './SettingsTab';
import {VideosTab} from './VideosTab';
import awal from './isi/awal.json';
const TABS=['Halaman','Produk','Pelatihan','Panduan','Video','Foto','Pengaturan','Riwayat'] as const;
type Tab=typeof TABS[number];
const base=awal as unknown as Parameters<typeof withDefaults>[1];

function Manager(){
 const {currentUser,notify}=useApp(),owner=currentUser.role==='OWNER',staff=useLiveQuery(()=>db.staff.toArray(),[]);
 const [draft,setDraft]=useState<CmsDraft|null>(null),[error,setError]=useState(''),[working,setWorking]=useState(0),[tab,setTab]=useState<Tab>(()=>TABS.find(t=>t===new URLSearchParams(location.search).get('bagian'))??'Halaman'),[asking,setAsking]=useState(false),[extra,setExtra]=useState<Record<string,string>>({});
 const now=useRef<CmsDraft|null>(null),queue=useRef<Promise<unknown>>(Promise.resolve());
 const accept=useCallback((d:CmsDraft)=>{now.current=d;setDraft(d);},[]);
 const load=useCallback(()=>{setError('');return readDraft().then(accept).catch(e=>setError(messageOf(e)));},[accept]);
 useEffect(()=>{void load();},[load]);
 // Alamat foto draf hanya berlaku satu jam.
 useEffect(()=>{const id=setInterval(()=>{if(document.visibilityState==='visible')void readDraft().then(d=>{if(d.revision===now.current?.revision)accept(d);}).catch(()=>undefined);},45*60_000);return()=>clearInterval(id);},[accept]);
 const inOrder=useCallback(<T,>(work:()=>Promise<T>):Promise<T>=>{const run=queue.current.then(async()=>{setWorking(n=>n+1);try{return await work();}finally{setWorking(n=>n-1);}});queue.current=run.catch(()=>undefined);return run;},[]);
 const save=useCallback((changes:Change[])=>inOrder(async()=>{
  try{accept(await saveDraft(now.current!.revision,changes));}
  catch(e){const m=messageOf(e);
   // Orang lain menyimpan lebih dulu: ambil isi terbaru supaya percobaan berikutnya berhasil, tanpa menimpa diam-diam.
   if(m.includes('lebih baru')){await readDraft().then(accept).catch(()=>undefined);throw new Error('Rekan Anda baru saja menyimpan perubahan lain. Isi terbaru sudah dimuat, periksa sebentar lalu simpan lagi.');}
   throw e;}
 }),[accept,inOrder]);
 const publish=()=>inOrder(async()=>{accept(await publishDraft(now.current!.revision));notify('Website sudah diperbarui. Pengunjung langsung melihat isi baru.');});
 const site=useMemo<Site|null>(()=>draft&&{draft,groups:withDefaults(draft.groups,base),latest:()=>withDefaults(now.current!.groups,base),busy:working>0,owner,previews:{...extra,...draft.previews},addPreview:(url,shown)=>setExtra(x=>({...x,[url]:shown})),save},[draft,working,owner,extra,save]);
 if(!site)return <div className="space-y-5"><PageHeader title="Website"/>{error?<Card className="space-y-3"><ErrorBanner message={error}/><Button variant="outline" onClick={()=>void load()}>Coba lagi</Button></Card>:<LoadingState label="Membuka isi website…"/>}</div>;
 const waiting=site.draft.revision!==site.draft.published_revision;
 return <SiteContext.Provider value={site}><div className="space-y-5">
  <PageHeader title="Website" subtitle={waiting?(owner?'Ada draf yang belum diterbitkan. Pengunjung masih melihat isi lama.':'Ada draf yang menunggu diterbitkan oleh Pemilik.'):'Pengunjung sudah melihat isi terbaru.'} actions={<><a href={SITE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center gap-2 rounded-input border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas sm:min-h-[40px]">Buka website<ExternalLink className="h-4 w-4"/></a>{owner&&<Button disabled={!waiting||working>0} onClick={()=>setAsking(true)}><Globe className="h-4 w-4"/> Terbitkan</Button>}</>}/>
  <div className="pf-strip" role="tablist" aria-label="Bagian website">{TABS.filter(t=>t!=='Riwayat'||owner).map(t=><Button key={t} role="tab" aria-selected={t===tab} variant={t===tab?'primary':'outline'} onClick={()=>setTab(t)}>{t}</Button>)}</div>
  {tab==='Halaman'&&<PagesTab/>}{tab==='Produk'&&<CatalogTab key="produk" kind="catalog_products"/>}{tab==='Pelatihan'&&<CatalogTab key="program" kind="catalog_programs"/>}{tab==='Panduan'&&<ArticlesTab/>}{tab==='Video'&&<VideosTab/>}{tab==='Foto'&&<PhotosTab/>}{tab==='Pengaturan'&&<SettingsTab/>}
  {tab==='Riwayat'&&owner&&<HistoryTab people={Object.fromEntries((staff??[]).map(s=>[s.id,s.fullName]))}/>}
  {asking&&<PublishDialog onClose={()=>setAsking(false)} publish={publish}/>}
 </div></SiteContext.Provider>;
}
export default function WebsiteManagerPage(){
 if(!isCloud)return <div className="space-y-5"><PageHeader title="Website"/><Card className="space-y-2"><Globe className="h-7 w-7 text-forest"/><h2 className="font-semibold">Tidak tersedia di mode demo</h2><p className="text-sm text-ink-secondary">Isi website diatur dari aplikasi yang tersambung ke data asli.</p></Card></div>;
 return <Manager/>;
}
