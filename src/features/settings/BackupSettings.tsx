import {useEffect,useState} from 'react';
import {Download} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {backupStatus,exportBackup} from '@/repositories/local/store';
import {isCloud} from '@/repositories/cloud/client';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {downloadBlob} from '@/utils/csv';
import {Button,Card} from '@/components/ui';
/** Cadangan harian dibuat server; Pemilik juga bisa menyimpan salinannya sendiri. */
export function BackupSettings(){
 const {currentUser,notify}=useApp(),owner=currentUser.role==='OWNER';
 const [status,setStatus]=useState('Memeriksa cadangan…'),[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!owner)return;let active=true;
  backupStatus().then(s=>{if(active)setStatus(s.last?'Cadangan otomatis terakhir: '+formatDateShort(getJakartaToday(new Date(s.last)))+'. Tersimpan '+s.count+' hari terakhir.':isCloud?'Belum ada cadangan otomatis. Cadangan pertama dibuat saat data berikutnya disimpan.':'Mode demo tidak membuat cadangan otomatis.');},()=>{if(active)setStatus('Status cadangan belum bisa dibaca.');});
  return ()=>{active=false;};
 },[owner]);
 if(!owner)return null;
 const download=async()=>{setBusy(true);try{downloadBlob(new Blob([JSON.stringify(await exportBackup())],{type:'application/json'}),'pagifarm-cadangan-'+getJakartaToday()+'.json');notify('Cadangan diunduh. Simpan di tempat yang aman.');}catch(e){notify(e instanceof Error?e.message:'Cadangan gagal diunduh.','error');}finally{setBusy(false);}};
 return <Card className="space-y-3"><h2 className="text-base font-semibold text-ink">Cadangan data</h2><p className="text-sm text-ink-secondary">{status}</p>
  <p className="text-sm text-ink-secondary">Berkas unduhan berisi data pelanggan, harga, dan akun tim tanpa kata sandi. Data website tidak termasuk.</p>
  <Button variant="outline" disabled={busy} onClick={()=>void download()}><Download className="w-4 h-4"/>{busy?'Menyiapkan…':'Unduh cadangan'}</Button></Card>;
}
