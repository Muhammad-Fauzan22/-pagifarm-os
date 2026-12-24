import {useEffect,useState} from 'react';
import {BellRing} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {Badge,Button,Card} from '@/components/ui';
import {disablePush,enablePush,pushAvailable,pushState,testPush,type PushState} from './phonePush';

export function PushCard(){
 const {notify}=useApp(),[state,setState]=useState<PushState|null>(null),[busy,setBusy]=useState(false);
 useEffect(()=>{if(pushAvailable)void pushState().then(setState);},[]);
 if(!pushAvailable||!state)return null;
 const run=async(work:()=>Promise<void>,done:string)=>{setBusy(true);try{await work();notify(done);}catch(e){notify((e as Error).message,'error');}finally{setState(await pushState());setBusy(false);}};
 return <Card className="space-y-3">
  <div className="flex items-start justify-between gap-3"><div className="flex gap-3"><BellRing className="mt-0.5 h-5 w-5 shrink-0 text-brand-primary" aria-hidden/><div><h3 className="font-semibold text-ink">Notifikasi di perangkat ini</h3>
   <p className="text-sm text-ink-secondary">{state==='on'?'Pengingat tugas dan arahan muncul walau aplikasi tertutup.':state==='off'?'Terima pengingat tugas dan arahan walau aplikasi tertutup.':state==='denied'?'Notifikasi PagiFarm diblokir. Buka pengaturan notifikasi di perangkat ini, izinkan PagiFarm, lalu buka lagi halaman ini.':state==='iphone'?'Di iPhone, pasang aplikasinya dulu:':'Peramban ini belum mendukung notifikasi. Pakai Chrome, Edge, atau Firefox terbaru.'}</p></div></div>
   {state==='on'&&<Badge tone="success">Aktif</Badge>}</div>
  {state==='iphone'&&<ol className="list-decimal space-y-1 pl-9 text-sm text-ink"><li>Buka halaman ini di Safari, lalu ketuk tombol Bagikan.</li><li>Pilih Tambah ke Layar Utama.</li><li>Buka PagiFarm dari Layar Utama, masuk, lalu aktifkan notifikasi di halaman ini.</li></ol>}
  {state==='iphone'&&<p className="text-xs text-ink-secondary">Butuh iOS 16.4 atau lebih baru.</p>}
  {state==='off'&&<Button disabled={busy} onClick={()=>void run(enablePush,'Notifikasi aktif di perangkat ini.')}>{busy?'Mengaktifkan...':'Aktifkan notifikasi'}</Button>}
  {state==='on'&&<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>void run(testPush,'Contoh dikirim. Tunggu beberapa detik.')}>Kirim contoh</Button><Button variant="ghost" disabled={busy} onClick={()=>void run(disablePush,'Notifikasi dimatikan di perangkat ini.')}>Matikan</Button></div>}
 </Card>;
}
