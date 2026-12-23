import {Media,Studio,Review} from './Studio';
import {useMediaUpload} from './uploadState';
import { CatalogPreview } from './CatalogPreview';
import { useEffect, useState } from 'react';
import { WebsiteImageUpload } from './WebsiteImageUpload';
import { CatalogEditor } from './CatalogEditor';
import { Globe, Plus, Eye, Save, RefreshCw, Trash2 } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { cloudCommand, isCloud } from '@/repositories/cloud/client';
import { emptySettings,emptyPost,videoPages,siteStringLabels,cmsStringKeys,parseCmsMutation,type CmsDraft,type CmsGroup,type CmsSettings,type CmsPost,type CmsPlacement,type CmsEntry } from '@/domain/websiteCms';
import { generateId } from '@/utils/id';
import { Badge, Button, Card, ErrorBanner, Input, PageHeader, Select, Textarea } from '@/components/ui';

const pageNames:Record<typeof videoPages[number],string>={homepage:'Beranda',programs:'Program',farm:'Kebun',guides:'Panduan'};
const tabs=['Katalog','Pratinjau','Media','Konten','Teks','Pengaturan','Penempatan','Riwayat'] as const;
function WebsiteManagerEnabledPage(){
  const uploading=useMediaUpload();
  const {currentUser,notify}=useApp();
  const [data,setData]=useState<CmsDraft|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [tab,setTab]=useState<typeof tabs[number]>('Katalog');
  const [post,setPost]=useState<{id:string;value:CmsPost}|null>(null);
  const [settings,setSettings]=useState<CmsSettings|null>(null),[stringKey,setStringKey]=useState(cmsStringKeys[0]),[stringValue,setStringValue]=useState('');
  const [placement,setPlacement]=useState<CmsPlacement>({content_id:'',page_key:'homepage',section_key:'video-gallery',sort_order:0,is_active:true});
  const [catalogEditing,setCatalogEditing]=useState(false);
  const [approved,approve]=useState(false);
  const [confirmPublish,setConfirmPublish]=useState(false);
  type History={events:{id:number;action:string;actor_id:string;group_key:string|null;record_id:string|null;revision:number;created_at:string}[];publications:{id:number;actor_id:string;revision:number;published_at:string}[]};
  const [history,setHistory]=useState<History|null>(null);
  const fetchHistory=async()=>{
    if(busy||currentUser.role!=='OWNER')return;
    setBusy(true);setError('');
    try{setHistory(await cloudCommand<History>('cmsHistory',[]));}
    catch(e){setError(e instanceof Error?e.message:'Gagal memuat riwayat.');}
    finally{setBusy(false);}
  };
  const refresh=async()=>{
    if(!isCloud||busy)return;setBusy(true);setError('');
    try{setData(await cloudCommand<CmsDraft>('cmsRead',[]));}
    catch(e){setError(e instanceof Error?e.message:'Gagal memuat draf.');}finally{setBusy(false);}
  };
  useEffect(()=>{if(isCloud){let active=true;setBusy(true);void cloudCommand<CmsDraft>('cmsRead',[]).then(v=>{if(active)setData(v);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};}},[]);
  const mutate=async(group:CmsGroup,id:string,value:unknown)=>{
    if(!data||busy||uploading)return false;setBusy(true);setError('');setConfirmPublish(false);
    try{const v=parseCmsMutation(group,id,value);setData(await cloudCommand<CmsDraft>('cmsMutate',[v.group,v.id,v.data,data.revision]));notify('Draf tersimpan. Website belum berubah.');return true;}
    catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan draf.');return false;}
    finally{setBusy(false);}
  };
  const publish=async()=>{
    if(!data||busy||currentUser.role!=='OWNER'||!approved||!confirmPublish||catalogEditing||!!settings||!!post||uploading)return;
    setBusy(true);setError('');
    try{setData(await cloudCommand<CmsDraft>('cmsPublish',[data.revision]));setConfirmPublish(false);notify('Revisi website berhasil diterbitkan.');}
    catch(e){setError(e instanceof Error?e.message:'Gagal menerbitkan.');}finally{setBusy(false);}
  };
  const edit=(entry:CmsEntry)=>setPost({id:entry.id,value:entry.data as unknown as CmsPost});
  const groups=data?.groups;
  const activeSettings=settings??({...emptySettings,...groups?.site_settings.find(e=>e.id==='global')?.data} as CmsSettings);
  const postValue=post?.value;
  return <fieldset disabled={uploading} aria-busy={uploading} className="space-y-5 min-w-0">
    <PageHeader title="Website Manager" subtitle="Kelola konten PagiFarm Living Experience. Perubahan draf tidak terlihat publik sampai Owner menerbitkan revisi." actions={<Button variant="outline" onClick={refresh} disabled={busy||!isCloud}><RefreshCw className="w-4 h-4"/> Muat ulang</Button>}/>
    {!isCloud&&<Card className="space-y-2"><Globe className="w-7 h-7 text-forest"/><h2 className="font-semibold">Website Manager memerlukan Supabase</h2><p className="text-sm text-ink-secondary">Mode demo tidak membuat publikasi atau data palsu. Jalur penyimpanan tersedia setelah migrasi CMS dan Edge Function dipasang di staging.</p></Card>}
    {error&&<ErrorBanner message={error}/>}
    {data&&groups&&<>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1"><div className="flex flex-wrap items-center gap-2"><Badge tone={data.revision===data.published_revision?'success':'warning'}>{data.revision===data.published_revision?'Terbit':'Draf'}</Badge><strong>Revisi {data.revision}</strong></div><p className="text-xs text-ink-secondary">Publik: {data.published_revision??'belum diterbitkan'}{data.published_at?' · '+new Date(data.published_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):''}</p></div>
        {currentUser.role==='OWNER'&&<Button disabled={busy||data.revision===data.published_revision||!!post||!!settings||catalogEditing} onClick={()=>{approve(false);setConfirmPublish(true);}}><Globe className="w-4 h-4"/> Terbitkan</Button>}
        {confirmPublish&&<div className="w-full rounded-lg border border-line p-3 space-y-2"><p className="text-sm">Terbitkan revisi {data.revision}? {groups.catalog_products.filter(x=>x.data.status==='ready').length} produk dan {groups.catalog_programs.filter(x=>x.data.status==='ready').length} program akan tampil. Penawaran yang kembali menjadi draf akan hilang dari website. Hanya konten siap terbit dengan hak publikasi dan penempatan aktif yang akan ditampilkan. Teks/section yang telah disimpan turut diperbarui.</p><div className="flex gap-2 flex-wrap"><Review key={data.revision} data={data} approve={approve}/><Button disabled={busy||!approved||catalogEditing||!!settings||!!post} onClick={publish}>Konfirmasi terbitkan</Button><Button variant="outline" onClick={()=>setConfirmPublish(false)}>Batal</Button></div></div>}
      </Card>
      <div className="flex flex-wrap gap-3 text-sm items-center"><a className="font-semibold text-forest underline" href="https://pagifarm-living-experience.netlify.app/belanja" target="_blank" rel="noopener noreferrer">Buka katalog publik ↗</a><span>{currentUser.role==='OWNER'?'Anda dapat meninjau dan menerbitkan revisi.':'Anda dapat mengedit draf. Hanya Owner dapat menerbitkan.'}</span></div>
      <div className="pf-strip" role="group"  aria-label="Bagian Website Manager">{tabs.filter(v=>v!=='Riwayat'||currentUser.role==='OWNER').map(t=><Button key={t} variant={t===tab?'primary':'outline'} disabled={catalogEditing&&t!==tab} onClick={()=>{setTab(t);setConfirmPublish(false);}}>{t}</Button>)}</div>
      {tab==='Media'&&<Media data={data}/>}
      {tab==='Pratinjau'&&<CatalogPreview data={data}/>}
      {tab==='Katalog'&&<CatalogEditor data={data} busy={busy} mutate={mutate} onEdit={setCatalogEditing}/>}
      {tab==='Konten'&&<>
        <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Video dan caption ({groups.content_posts.length})</h2><Button disabled={busy||!!post} onClick={()=>setPost({id:generateId(),value:{...emptyPost}})}><Plus className="w-4 h-4"/> Tambah video</Button></div>
        {post&&postValue&&<Card className="space-y-3">
          <h3 className="font-semibold">Edit konten</h3>
          <form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(await mutate('content_posts',post.id,postValue))setPost(null);}}>
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="Judul video" required maxLength={160} value={postValue.title} onChange={e=>setPost({...post,value:{...postValue,title:e.target.value}})}/>
              <Select label="Platform" value={postValue.platform} options={[{value:'instagram',label:'Instagram'},{value:'tiktok',label:'TikTok'},{value:'youtube',label:'YouTube'},{value:'local',label:'MP4 milik sendiri'}]} onChange={e=>setPost({...post,value:{...postValue,platform:e.target.value as CmsPost['platform']}})}/>
            </div>
            <Input label="Tautan video lengkap" required value={postValue.source_url} maxLength={1000} onChange={e=>setPost({...post,value:{...postValue,source_url:e.target.value}})} hint="Gunakan link langsung Reel, video TikTok, YouTube atau MP4 yang dimiliki. Tidak mengunduh video pihak ketiga."/>
            <Input label="URL thumbnail" value={postValue.thumbnail_url} maxLength={1000} onChange={e=>setPost({...post,value:{...postValue,thumbnail_url:e.target.value}})} hint="Gunakan URL aset publik resmi; upload Storage menyusul setelah konfigurasi bucket."/>
            <WebsiteImageUpload disabled={busy} onUploaded={url=>setPost({...post,value:{...postValue,thumbnail_url:url}})}/>
            <Textarea label="Caption" rows={4} maxLength={2000} value={postValue.caption} onChange={e=>setPost({...post,value:{...postValue,caption:e.target.value}})}/>
            <div className="grid sm:grid-cols-2 gap-3">
              <Select label="Kategori" value={postValue.category} options={['Tour & Edukasi','Reels & TikTok','Behind the Scenes'].map(v=>({value:v,label:v}))} onChange={e=>setPost({...post,value:{...postValue,category:e.target.value as CmsPost['category']}})}/>
              <Select label="Format video" value={postValue.format} options={[{value:'vertical',label:'Vertikal'},{value:'landscape',label:'Lanskap'}]} onChange={e=>setPost({...post,value:{...postValue,format:e.target.value as CmsPost['format']}})}/>
              <Input label="Durasi (opsional)" maxLength={40} value={postValue.duration_label} onChange={e=>setPost({...post,value:{...postValue,duration_label:e.target.value}})}/>
              <Select label="Status" value={postValue.status} options={[{value:'draft',label:'Draf'},{value:'ready',label:'Siap terbit'},{value:'archived',label:'Arsip'}]} onChange={e=>setPost({...post,value:{...postValue,status:e.target.value as CmsPost['status']}})}/>
            </div>
            <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={postValue.rights_confirmed} onChange={e=>setPost({...post,value:{...postValue,rights_confirmed:e.target.checked}})}/>Saya telah memastikan izin publikasi dan hak penggunaan thumbnail/video.</label>
            <div className="rounded-lg bg-canvas p-3 space-y-2"><div className="text-xs font-semibold flex gap-2"><Eye className="w-4 h-4"/> Pratinjau kartu (tanpa menghubungi platform video)</div><p className="font-semibold break-words">{postValue.title||'Judul video'}</p><p className="text-sm whitespace-pre-wrap break-words">{postValue.caption||'Caption'}</p></div>
            <div className="flex gap-2"><Button type="submit" disabled={busy}><Save className="w-4 h-4"/> Simpan draf</Button><Button variant="outline" disabled={busy} onClick={()=>setPost(null)}>Batal</Button></div>
          </form>
        </Card>}
        {!groups.content_posts.length&&<Card className="text-sm text-ink-secondary">Belum ada konten di draf. Tambahkan video resmi PagiFarm.</Card>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{groups.content_posts.map(entry=>{const v=entry.data as unknown as CmsPost;return <Card key={entry.id} className="space-y-3">
          <button type="button" disabled={busy||!!post} className="text-left w-full min-w-0" onClick={()=>edit(entry)}><div className="rounded-lg bg-canvas aspect-video flex items-center justify-center text-forest">{v.thumbnail_url.startsWith('https://')?<img src={data.previews?.[v.thumbnail_url]??v.thumbnail_url} alt={v.title} referrerPolicy="no-referrer" loading="lazy" className="w-full h-full object-cover rounded-lg"/>:<Eye className="w-8 h-8"/>}</div><h3 className="font-semibold mt-2 break-words">{v.title}</h3><p className="text-xs text-ink-secondary">{v.platform} · {v.status==='ready'?'Siap terbit':v.status==='archived'?'Arsip':'Draf'}</p></button>
          <p className="text-xs line-clamp-3 break-words">{v.caption}</p><div className="flex gap-2 flex-wrap"><Button variant="outline" disabled={busy||!!post} onClick={()=>edit(entry)}>Edit</Button><Button variant="outline" disabled={busy||!!post} onClick={()=>{setPlacement({...placement,content_id:entry.id});setTab('Penempatan');}}>Atur lokasi</Button><Button variant="outline" disabled={busy||!!post} aria-label={'Hapus draf '+v.title} onClick={()=>{if(window.confirm('Hapus draf dan penempatannya? Website publik berubah setelah Publish.'))void mutate('content_posts',entry.id,null);}}><Trash2 className="w-4 h-4"/></Button></div>
        </Card>;})}</div>
      </>}
      {tab==='Teks'&&<Card className="space-y-3"><h2 className="font-semibold">Teks yang sudah tersambung</h2><p className="text-sm text-ink-secondary">Pilih elemen halaman; nilai yang tidak diatur menggunakan teks bawaan website.</p><form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(await mutate('site_strings',stringKey,{value:stringValue}))setStringValue('');}}>
        <Select label="Elemen" value={stringKey} options={cmsStringKeys.map(k=>({value:k,label:siteStringLabels[k as keyof typeof siteStringLabels]}))} onChange={e=>{setStringKey(e.target.value);setStringValue(String(groups.site_strings.find(x=>x.id===e.target.value)?.data.value??''));}}/>
        <Textarea label="Teks pengganti" required maxLength={1200} value={stringValue||''} onChange={e=>setStringValue(e.target.value)} placeholder={String(groups.site_strings.find(x=>x.id===stringKey)?.data.value??'Teks bawaan website')}/>
        <Button type="submit" disabled={busy}>Simpan draf teks</Button>
      </form><div className="divide-y divide-line">{groups.site_strings.map(entry=><div key={entry.id} className="py-3 flex gap-2 justify-between items-start"><button className="text-left min-w-0" onClick={()=>{setStringKey(entry.id);setStringValue(String(entry.data.value));}}><strong className="text-xs">{siteStringLabels[entry.id as keyof typeof siteStringLabels]}</strong><p className="text-sm break-words">{String(entry.data.value)}</p></button><Button variant="outline" disabled={busy} onClick={()=>void mutate('site_strings',entry.id,null)}>Reset</Button></div>)}</div></Card>}
      {tab==='Pengaturan'&&<Card className="space-y-3"><h2 className="font-semibold">Informasi dan visual beranda</h2><form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(await mutate('site_settings','global',activeSettings))setSettings(null);}}>
        {([['brandName','Nama brand'],['tagline','Tagline footer'],['heroImageUrl','URL gambar hero'],['whatsappUrl','URL WhatsApp'],['instagramUrl','URL Instagram'],['tiktokUrl','URL TikTok'],['email','Email resmi'],['announcement','Pengumuman']] as const).map(([k,label])=><Input key={k} label={label} value={activeSettings[k]} onChange={e=>setSettings({...activeSettings,[k]:e.target.value})}/>)}
        <WebsiteImageUpload disabled={busy} onUploaded={url=>setSettings({...activeSettings,heroImageUrl:url})}/>
        <Studio v={activeSettings} set={setSettings}/>
        <Button type="submit" disabled={busy}>Simpan pengaturan draf</Button>
      </form></Card>}
      {tab==='Riwayat'&&currentUser.role==='OWNER'&&<Card className="space-y-4">
        <h2 className="font-semibold">Jejak publikasi dan perubahan draf</h2>
        <p className="text-sm text-ink-secondary">Riwayat mulai dicatat sejak migrasi audit. Versi lama tidak dipulihkan langsung untuk menghindari harga kedaluwarsa atau hak media yang sudah dicabut.</p>
        <Button variant="outline" onClick={()=>void fetchHistory()} disabled={busy}>Muat riwayat terbaru</Button>
        {history&&<><h3 className="font-semibold">Publikasi</h3>{history.publications.length===0&&<p className="text-sm">Belum ada versi tercatat.</p>}
          {history.publications.map(v=><p className="text-sm" key={v.id}>Revisi {v.revision} · {new Date(v.published_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})}</p>)}
          <h3 className="font-semibold border-t border-line pt-3">Aktivitas</h3>
          {history.events.map(v=><div key={v.id} className="border-b border-line pb-2 text-xs break-words"><strong>{v.action==='publish'?'Publikasi':v.action==='delete_draft'?'Hapus draf':'Simpan draf'} · revisi {v.revision}</strong><div>{v.group_key} {v.record_id}</div><div>{new Date(v.created_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} · {v.actor_id}</div></div>)}
        </>}
      </Card>}
      {tab==='Penempatan'&&<Card className="space-y-4"><h2 className="font-semibold">Penempatan video</h2><form className="space-y-3" onSubmit={e=>{e.preventDefault();void mutate('content_placements',placement.content_id+':'+placement.page_key,placement);}}>
        <Select label="Konten" required value={placement.content_id} options={[{value:'',label:'Pilih konten'},...groups.content_posts.map(e=>({value:e.id,label:String(e.data.title)}))]} onChange={e=>setPlacement({...placement,content_id:e.target.value})}/>
        <Select label="Halaman" value={placement.page_key} options={videoPages.map(v=>({value:v,label:pageNames[v]}))} onChange={e=>setPlacement({...placement,page_key:e.target.value as CmsPlacement['page_key']})}/>
        <Input label="Urutan" type="number" min="0" max="10000" step="1" value={placement.sort_order} onChange={e=>setPlacement({...placement,sort_order:Number(e.target.value)})}/>
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={placement.is_active} onChange={e=>setPlacement({...placement,is_active:e.target.checked})}/>Aktif pada halaman</label>
        <Button type="submit" disabled={busy}>Simpan penempatan draf</Button>
      </form><div className="divide-y divide-line">{groups.content_placements.map(e=><div key={e.id} className="py-3 flex flex-wrap gap-2 justify-between"><button type="button" className="text-left text-sm" onClick={()=>setPlacement(e.data as unknown as CmsPlacement)}>{String(groups.content_posts.find(p=>p.id===e.data.content_id)?.data.title??'Konten tidak ditemukan')} · {pageNames[e.data.page_key as keyof typeof pageNames]} · {e.data.is_active?'Aktif':'Nonaktif'}</button><Button variant="outline" disabled={busy} onClick={()=>void mutate('content_placements',e.id,null)}>Lepas</Button></div>)}</div>
      <h3 className="font-semibold border-t border-line pt-3">Visibilitas galeri per halaman</h3>{videoPages.map(page=>{const id=page+':video-gallery';const visible=groups.page_sections.find(e=>e.id===id)?.data.is_visible!==false;return <div key={page} className="flex items-center justify-between gap-2 text-sm"><span>{pageNames[page]}</span><Button variant="outline" disabled={busy} onClick={()=>void mutate('page_sections',id,{page_key:page,section_key:'video-gallery',is_visible:!visible})}>{visible?'Tampil — sembunyikan':'Tersembunyi — tampilkan'}</Button></div>;})}
      </Card>}
    </>}
    {busy&&!data&&<p className="text-sm text-ink-secondary" role="status">Memuat draf website…</p>}
  </fieldset>;
}

export default function WebsiteManagerPage(){
  if(import.meta.env.VITE_CMS_ENABLED==='false')return <div className="space-y-5"><PageHeader title="Website Manager" subtitle="Kelola website PagiFarm Living Experience."/><Card className="space-y-2"><Globe className="w-7 h-7 text-forest"/><h2 className="font-semibold">Integrasi website belum diaktifkan</h2><p className="text-sm text-ink-secondary">Operasional kebun tetap dapat digunakan. Sinkronisasi website menunggu verifikasi database CMS.</p></Card></div>;
  return <WebsiteManagerEnabledPage/>;
}
