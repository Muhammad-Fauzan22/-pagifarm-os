import {askConfirm} from '@/components/ui/confirm';
import {useEffect} from 'react';
import {RefreshCw} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import type {GrowingArea} from '@/types/entities';
import {Button,Card} from '@/components/ui';
import {formatDateShort} from '@/utils/format';
import {dropPending,flushPending,isSending,usePending} from './outbox';

/** Dipasang di kerangka aplikasi: mengirim catatan yang tertunda begitu internet kembali. */
export function PendingMonitoringSender(){
 const {currentUser,isOnline,notify}=useApp(),waiting=usePending(currentUser.id).filter(p=>!p.error&&!isSending(p)).length;
 useEffect(()=>{
  if(!isOnline||!waiting)return;
  const run=()=>void flushPending(currentUser).then(n=>{if(n)notify(n+' catatan monitoring yang tertunda sudah terkirim.');}).catch(()=>undefined);
  const first=setTimeout(run,1500),again=setInterval(run,60000);return()=>{clearTimeout(first);clearInterval(again);};
 },[isOnline,waiting,currentUser,notify]);
 return null;
}
export function PendingMonitoringCard({areas}:{areas:GrowingArea[]}){
 const {currentUser,isOnline,notify}=useApp(),rows=usePending(currentUser.id).filter(p=>!isSending(p));
 if(!rows.length)return null;
 return <Card className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">{rows.length} catatan belum terkirim</h2><p className="text-sm text-ink-secondary">Tersimpan di perangkat ini dan terkirim sendiri saat internet kembali.</p></div><Button variant="outline" disabled={!isOnline} onClick={()=>void flushPending(currentUser,true).then(n=>notify(n?n+' catatan terkirim.':'Belum ada yang terkirim.',n?'success':'error'))}><RefreshCw className="w-4 h-4"/> Kirim sekarang</Button></div>
  <ul className="divide-y divide-line text-sm">{rows.map(p=><li key={p.input.requestId} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><strong>{areas.find(a=>a.id===p.input.areaId)?.code??'Meja'}</strong> · {formatDateShort(p.input.inspectionDate)} · {p.input.shift==='PAGI'?'Pagi':'Sore'}{p.error&&<><br/><span className="text-status-danger">Ditolak: {p.error}</span></>}</span>{p.error&&<Button size="sm" variant="outline" onClick={async()=>{if(await askConfirm('Buang catatan ini dari perangkat? Isinya tidak bisa dikembalikan.','Buang catatan',true))dropPending(currentUser.id,p.input.requestId);}}>Buang</Button>}</li>)}</ul></Card>;
}
