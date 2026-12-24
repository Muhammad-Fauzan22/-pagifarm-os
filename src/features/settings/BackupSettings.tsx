import {useEffect,useRef,useState} from 'react';
import {Badge,Button,Card,ErrorBanner} from '@/components/ui';
import {useApp} from '@/app/providers/AppContext';
import {cloudClient,isCloud} from '@/repositories/cloud/client';
import {createBackup,inspectBackup,isStale,type ServerBackup} from '@/services/backup';
import {formatNumber} from '@/utils/format';

const when=(iso:string)=>new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(iso))+' WIB';
export function BackupSettings(){
 const {currentUser,notify}=useApp(),owner=currentUser.role==='OWNER';
 const [server,setServer]=useState<ServerBackup|null|'loading'|'off'>('loading'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[checked,setChecked]=useState('');
 const picker=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  if(!owner||!isCloud)return;let live=true;
  void (async()=>{
   try{const {data,error:e}=await cloudClient().rpc('pf_backup_status');if(live)setServer(e?(e.code==='PGRST202'?'off':null):data as ServerBackup);}catch{if(live)setServer(null);}
  })();
  return()=>{live=false;};
 },[owner]);
 if(!owner)return null;
 const act=async(work:()=>Promise<void>)=>{setBusy(true);setError('');setChecked('');try{await work();}catch(e){setError(e instanceof Error?e.message:'Cadangan gagal diproses.');}finally{setBusy(false);}};
 const download=()=>act(async()=>{
  const text=JSON.stringify(await createBackup()),summary=await inspectBackup(text);
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='cadangan-pagifarm-'+summary.takenAt.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  notify('Cadangan berisi '+formatNumber(summary.records)+' catatan diunduh.');
 });
 const inspect=(file?:File)=>file&&act(async()=>{const s=await inspectBackup(await file.text());setChecked('File utuh dan bisa dibuka: '+formatNumber(s.records)+' catatan, dibuat '+when(s.takenAt)+'.');});
 const latest=server&&typeof server==='object'?server.latest:null,late=latest&&(isStale(latest.takenAt)||!latest.verifiedAt);
 return <Card className="space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold text-ink">Cadangan data</h2>{latest&&<Badge tone={late?'warning':'success'}>{late?'Perlu diperiksa':'Aman'}</Badge>}</div>
  <p className="text-sm text-ink-secondary">{!isCloud?'Cadangan otomatis hanya berjalan di aplikasi online. Di mode contoh, Anda bisa mencoba mengunduhnya.':
   server==='loading'?'Memeriksa cadangan terakhir…':server==='off'?'Cadangan otomatis harian belum diaktifkan.':!server?'Tanggal cadangan belum bisa dibaca. Coba buka lagi halaman ini.':
   latest?'Cadangan otomatis terakhir: '+when(latest.takenAt)+', '+formatNumber(latest.records)+' catatan. '+(latest.verifiedAt?'Salinannya sudah dicoba dibuka kembali dan cocok.':'Salinannya belum lolos pemeriksaan.')+' Tersimpan '+server.total+' salinan.':'Belum ada cadangan otomatis.'}</p>
  {error&&<ErrorBanner message={error}/>}{checked&&<p role="status" className="text-sm text-status-success">{checked}</p>}
  <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void download()}>Unduh cadangan</Button><Button variant="outline" disabled={busy} onClick={()=>picker.current?.click()}>Periksa file cadangan</Button></div>
  <input ref={picker} type="file" accept="application/json,.json" hidden aria-label="File cadangan" onChange={e=>{void inspect(e.target.files?.[0]);e.target.value='';}}/>
  <p className="text-xs text-ink-muted">File berisi data pelanggan dan keuangan. Simpan di tempat pribadi, jangan dibagikan.</p>
 </Card>;
}
