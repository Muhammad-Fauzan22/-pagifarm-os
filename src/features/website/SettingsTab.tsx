import {useState} from 'react';
import {Button,Card,Input,Textarea} from '@/components/ui';
import {cmsSchemas,emptySettings,sitePageMeta,sitePages,type CmsSettings} from '@/domain/websiteCms';
import {moved,phoneOf,whatsappUrl} from './isian';
import {RowButtons} from './SectionFields';
import {SaveBar} from './SaveBar';
import {messageOf,useSite} from './context';
import {useKept} from './useKept';
type Nav=NonNullable<CmsSettings['navigation']>;
const DEFAULT_NAV:Nav=([['/belanja','Belanja'],['/program','Pelatihan'],['/kemitraan','Kemitraan'],['/kebun-kami','Kebun kami'],['/panduan','Panduan'],['/tentang','Tentang'],['/kontak','Kontak']] as const).map(([path,label])=>({path,label,children:[]}));
export function SettingsTab(){
 const {groups,save}=useSite(),saved={...emptySettings,...groups.site_settings.find(e=>e.id==='global')?.data} as CmsSettings,kept=useKept<CmsSettings>('pengaturan',saved),v=kept.value;
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[phone,setPhone]=useState<string|null>(null);
 const put=(p:Partial<CmsSettings>)=>kept.set({...v,...p}),nav=v.navigation??DEFAULT_NAV,menu=(navigation:Nav)=>put({navigation});
 const store=async()=>{const r=cmsSchemas.site_settings.safeParse(v);if(!r.success){const k=r.error.issues[0].path[0];setError(k==='email'?'Alamat email belum benar.':r.error.issues[0].message);return;}if(v.whatsappUrl&&!/^https:\/\/wa\.me\/62\d{8,13}$/.test(v.whatsappUrl)&&phone!==null){setError('Nomor WhatsApp belum benar. Contoh: 0813 9944 9433.');return;}setBusy(true);setError('');try{await save([{group:'site_settings',id:'global',data:v}]);kept.discard();setPhone(null);}catch(e){setError(messageOf(e));}finally{setBusy(false);}};
 const missing=sitePages.filter(p=>p!=='home'&&!nav.some(n=>n.path===sitePageMeta[p].path));
 return <div className="max-w-2xl space-y-4">
  <Card className="space-y-4"><h2 className="font-semibold">Kontak dan pengumuman</h2>
   <Input label="Nomor WhatsApp" inputMode="tel" placeholder="0813 9944 9433" value={phone??(phoneOf(v.whatsappUrl)?'+'+phoneOf(v.whatsappUrl):'')} hint="Semua tombol pesan di website memakai nomor ini. Bila kosong dipakai 0813 9944 9433." onChange={e=>{setPhone(e.target.value);put({whatsappUrl:whatsappUrl(e.target.value)});}}/>
   <Input label="Email" type="email" placeholder="pagifarmofficial@gmail.com" hint="Bila kosong, website memakai pagifarmofficial@gmail.com." value={v.email} onChange={e=>put({email:e.target.value.trim()})}/><Input label="Tautan Instagram" placeholder="https://www.instagram.com/…" value={v.instagramUrl} onChange={e=>put({instagramUrl:e.target.value.trim()})}/><Input label="Tautan TikTok" placeholder="https://www.tiktok.com/@…" value={v.tiktokUrl} onChange={e=>put({tiktokUrl:e.target.value.trim()})}/>
   <p className="text-sm text-ink-secondary">Alamat kebun dan jam buka diubah di tab Halaman, bagian Kontak.</p>
   <Textarea label="Pengumuman" rows={2} maxLength={300} placeholder="" value={v.announcement} hint="Muncul di atas semua halaman, misalnya hari libur. Kosongkan bila tidak ada." onChange={e=>put({announcement:e.target.value})}/>
   <Input label="Nama usaha" maxLength={120} placeholder="PagiFarm" value={v.brandName} onChange={e=>put({brandName:e.target.value})}/><Textarea label="Kalimat di kaki halaman" rows={2} maxLength={300} placeholder="Sayur hidroponik segar dan pelatihan menanam di Bogor." value={v.tagline} onChange={e=>put({tagline:e.target.value})}/></Card>
  <Card className="space-y-3"><h2 className="font-semibold">Menu website</h2><ol className="space-y-2">{nav.map((n,i)=><li key={n.path} className="flex items-center gap-2"><Input id={'menu-'+n.path} aria-label={'Nama menu '+n.path} maxLength={48} value={n.label} onChange={e=>menu(nav.map((x,j)=>j===i?{...x,label:e.target.value}:x))}/><RowButtons at={i} count={nav.length} name={n.label} move={to=>menu(moved(nav,i,to))} remove={nav.length>1?()=>menu(nav.filter((_,j)=>j!==i)):undefined}/></li>)}</ol>
   <div className="flex flex-wrap gap-2">{missing.map(p=><Button key={p} size="sm" variant="outline" onClick={()=>menu([...nav,{path:sitePageMeta[p].path as Nav[number]['path'],label:sitePageMeta[p].label,children:[]}])}>Tambah {sitePageMeta[p].label}</Button>)}{v.navigation&&<Button size="sm" variant="ghost" onClick={()=>{const next={...v};delete next.navigation;kept.set(next);}}>Kembalikan menu semula</Button>}</div></Card>
  <SaveBar dirty={kept.dirty} busy={busy} error={error} onSave={()=>void store()} onDiscard={()=>{kept.discard();setPhone(null);setError('');}}/></div>;
}
