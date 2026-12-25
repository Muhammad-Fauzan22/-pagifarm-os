import {askConfirm} from '@/components/ui/confirm';
import {whatsAppShare} from '@/domain/invoicePayment';
import {DataUpdatesCard} from './DataUpdatesCard';
import {useDataUpdates} from './useDataUpdates';
import {PushCard} from './PushCard';
import {useCanVisit} from '@/app/router/useVisit';
import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Megaphone, Send, Clock, CheckCheck, MessageCircle } from 'lucide-react';
import { db } from '@/repositories/local/db';
import { isCloud, cloudCommand } from '@/repositories/cloud/client';
import { createNotificationDirectiveTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { ROLE_LABELS } from '@/domain/constants';
import { formatJakartaTimestamp, isScheduled, isDirective, notificationRead, visibleNotification, jakartaDateTime, notificationText } from '@/domain/coordination';
import { getJakartaToday, getJakartaTime } from '@/utils/format';
import type { AppNotification, UserRole } from '@/types/entities';
import { Badge, Button, Card, Input, LoadingState, PageHeader, Select, Textarea } from '@/components/ui';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const allowed=useCanVisit();
  const [params] = useSearchParams();
  const {currentUser,can,notify}=useApp();
  const updates=useDataUpdates();
  const items=useLiveQuery(()=>db.notifications.toArray(), []);
  const staff=useLiveQuery(()=>db.staff.toArray(), []);
  const [tab,setTab]=useState<'received'|'unread'|'sent'|'scheduled'|'updates'>(params.get('bagian')==='perbarui'?'updates':'received');
  const [compose,setCompose]=useState(params.get('compose')==='1' && can('notifications.create'));
  const [form,setForm]=useState({title:'',message:'',priority:'SEDANG' as 'RENDAH'|'SEDANG'|'TINGGI',targetType:'ALL',targetRole:'OPERATOR' as UserRole,targetUserId:'',linkPath:'/notifikasi',schedule:false,date:getJakartaToday(),time:getJakartaTime().slice(0,5)});
  const [busy,setBusy]=useState(false);
  const [reschedule,setReschedule]=useState<{id:string;date:string;time:string}|null>(null);
  if(!items||!staff)return <LoadingState/>;
  const accessible=items.filter(n=>visibleNotification(n,currentUser,staff,Date.now(),true));
  const received=accessible.filter(n=>!isScheduled(n));
  const unread=received.filter(n=>!notificationRead(n,currentUser.id));
  const pending=accessible.filter(n=>isScheduled(n)&&isDirective(n));
  const list=(tab==='unread'?unread:tab==='sent'?received.filter(n=>n.senderId===currentUser.id):tab==='scheduled'?pending:received).sort((a,b)=>(b.scheduledAt||b.createdAt).localeCompare(a.scheduledAt||a.createdAt));
  const markRead=async(n:AppNotification)=>{
    if(isScheduled(n))return;
    if(isCloud)await cloudCommand('notificationRead',[n.id]);
    else await db.notifications.update(n.id,{readByUserIds:[...new Set([...(n.readByUserIds||[]),currentUser.id])]});
  };
  const send=async(e:React.FormEvent)=>{
    e.preventDefault();setBusy(true);
    try{
      if(form.targetType==='USER'&&!form.targetUserId)throw new Error('Pilih penerima.');
      await createNotificationDirectiveTx({title:form.title,message:form.message,priority:form.priority,targetRole:form.targetType==='ROLE'?form.targetRole:form.targetType==='ALL'?'ALL':undefined,targetUserId:form.targetType==='USER'?form.targetUserId:undefined,linkPath:form.linkPath,scheduledAt:form.schedule?jakartaDateTime(form.date,form.time):undefined},currentUser);
      notify(form.schedule?'Pemberitahuan dijadwalkan.':'Pemberitahuan dikirim.');setForm(f=>({...f,title:'',message:''}));setCompose(false);setTab(form.schedule?'scheduled':'sent');
    }catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}
  };
  const cancel=async(n:AppNotification)=>{
    if(!await askConfirm('Batalkan pengiriman pemberitahuan ini?','Batalkan pengiriman',true))return;
    try{if(isCloud)await cloudCommand('cancelNotification',[n.id]);else await db.notifications.update(n.id,{cancelledAt:new Date().toISOString()});notify('Jadwal dibatalkan.');}catch(e){notify((e as Error).message,'error');}
  };
  const move=async(e:React.FormEvent)=>{
    e.preventDefault();if(!reschedule)return;
    try{const at=jakartaDateTime(reschedule.date,reschedule.time);if(Date.parse(at)<=Date.now())throw new Error('Waktu baru harus di masa depan.');if(isCloud)await cloudCommand('rescheduleNotification',[reschedule.id,at]);else await db.notifications.update(reschedule.id,{scheduledAt:at});setReschedule(null);notify('Jadwal diperbarui.');}catch(e){notify((e as Error).message,'error');}
  };
  return <div className="space-y-4 max-w-4xl mx-auto">
    <PageHeader title="Pemberitahuan" subtitle="Arahan dan pengingat untuk Anda." actions={can('notifications.create')&&<Button onClick={()=>setCompose(!compose)}><Megaphone className="w-4 h-4"/> Tulis pemberitahuan</Button>}/>
    <PushCard/>
    {compose&&can('notifications.create')&&<Card><form onSubmit={send} className="space-y-4">
      <Input label="Judul" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Contoh: Briefing panen besok" maxLength={120} required/>
      <Textarea label="Isi pemberitahuan" value={form.message} onChange={e=>setForm({...form,message:e.target.value})} placeholder="Tuliskan arahan dan informasi yang diperlukan penerima." maxLength={1000} required/>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select label="Penerima" value={form.targetType} onChange={e=>setForm({...form,targetType:e.target.value})} options={[{value:'ALL',label:'Semua tim'},{value:'ROLE',label:'Peran / divisi'},{value:'USER',label:'Satu pegawai'}]}/>
        {form.targetType==='ROLE'&&<Select label="Peran" value={form.targetRole} onChange={e=>setForm({...form,targetRole:e.target.value as UserRole})} options={Object.entries(ROLE_LABELS).map(([value,label])=>({value,label}))}/>}
        {form.targetType==='USER'&&<Select label="Pegawai" value={form.targetUserId} onChange={e=>setForm({...form,targetUserId:e.target.value})} options={[{value:'',label:'Pilih pegawai'},...staff.filter(s=>s.isActive).map(s=>({value:s.id,label:s.fullName}))]}/>}
        <Select label="Prioritas" value={form.priority} onChange={e=>setForm({...form,priority:e.target.value as typeof form.priority})} options={[{value:'RENDAH',label:'Rendah'},{value:'SEDANG',label:'Sedang'},{value:'TINGGI',label:'Tinggi'}]}/>
        <Select label="Tautan modul" value={form.linkPath} onChange={e=>setForm({...form,linkPath:e.target.value})} options={[['/notifikasi','Pemberitahuan'],['/tugas','Tugas tim'],['/monitoring','Monitoring'],['/penanaman','Penanaman'],['/realisasi-panen','Panen'],['/pelatihan','Pelatihan'],['/laporan','Laporan']].map(([value,label])=>({value,label}))}/>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.schedule} onChange={e=>setForm({...form,schedule:e.target.checked})}/> Jadwalkan pengiriman</label>
      {form.schedule&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Input label="Tanggal kirim (WIB)" type="date" required value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/><Input label="Jam kirim (WIB)" type="time" required value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></div>}
      <p className="text-xs text-ink-muted">Atasan yang lebih tinggi dapat melihat arahan bawahan. Pengiriman terjadwal tampil ketika waktu tiba dan aplikasi terhubung ke internet.</p>
      <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={()=>setCompose(false)}>Batal</Button><Button type="submit" disabled={busy}>{form.schedule?<Clock className="w-4 h-4"/>:<Send className="w-4 h-4"/>}{form.schedule?'Jadwalkan':'Kirim sekarang'}</Button></div>
    </form></Card>}
    <div className="flex flex-wrap gap-2">{([['received','Masuk'],['unread','Belum dibaca ('+unread.length+')'],['sent','Terkirim'],['scheduled','Terjadwal ('+pending.length+')'],['updates','Perlu diperbarui ('+updates.length+')']] as const).map(([key,label])=><Button size="sm" key={key} variant={tab===key?'primary':'outline'} onClick={()=>setTab(key)}>{label}</Button>)}
    <Button size="sm" variant="ghost" onClick={async()=>{try{for(const n of unread)await markRead(n);notify('Pemberitahuan ditandai dibaca.');}catch(e){notify((e as Error).message,'error');}}}><CheckCheck className="w-4 h-4"/> Baca semua</Button></div>
    {reschedule&&<Card><form className="space-y-3" onSubmit={move}><h3 className="font-semibold">Ubah waktu kirim</h3><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Input type="date" label="Tanggal (WIB)" value={reschedule.date} onChange={e=>setReschedule({...reschedule,date:e.target.value})}/><Input type="time" label="Jam (WIB)" value={reschedule.time} onChange={e=>setReschedule({...reschedule,time:e.target.value})}/></div><Button type="submit">Simpan jadwal</Button> <Button variant="outline" onClick={()=>setReschedule(null)}>Batal</Button></form></Card>}
    {tab==='updates'?<DataUpdatesCard items={updates}/>:<Card padding="none" className="divide-y divide-line">{list.length===0?<p className="p-5 text-sm text-ink-muted">Belum ada pemberitahuan pada bagian ini.</p>:list.map(n=><div key={n.id} className="p-4 space-y-2">
      <div className="flex items-start justify-between gap-2"><h3 className="font-semibold text-sm break-words">{n.title}</h3><Badge tone={isScheduled(n)?'info':notificationRead(n,currentUser.id)?'neutral':'warning'}>{isScheduled(n)?'Terjadwal':notificationRead(n,currentUser.id)?'Dibaca':'Baru'}</Badge></div>
      <p className="text-sm text-ink-secondary whitespace-pre-wrap break-words">{n.message}</p>
      <p className="text-xs text-ink-muted">{formatJakartaTimestamp(n.scheduledAt||n.createdAt)} · {n.senderName||'Sistem'} · {n.targetUserId?staff.find(s=>s.id===n.targetUserId)?.fullName||'Pegawai':n.targetRole&&n.targetRole!=='ALL'?ROLE_LABELS[n.targetRole]:'Semua tim'}</p>
      <div className="flex flex-wrap gap-2">{isScheduled(n)?(currentUser.role==='OWNER'||n.senderId===currentUser.id)&&<><Button size="sm" variant="outline" onClick={()=>setReschedule({id:n.id,date:getJakartaToday(),time:getJakartaTime().slice(0,5)})}>Ubah jadwal</Button><Button size="sm" variant="ghost" onClick={()=>cancel(n)}>Batalkan</Button></>:<Button size="sm" variant="outline" onClick={async()=>{try{await markRead(n);if(n.linkPath!=='/notifikasi'&&allowed(n.linkPath))navigate(n.linkPath);}catch(e){notify((e as Error).message,'error');}}}>{n.linkPath==='/notifikasi'||!allowed(n.linkPath)?'Tandai dibaca':'Buka detail'}</Button>}<a href={whatsAppShare(notificationText(n,window.location.origin))} target="_blank" rel="noopener noreferrer" aria-label={'Kirim ke WhatsApp: '+n.title} className="inline-flex min-h-9 items-center gap-1.5 rounded-input border border-line px-3 text-xs font-medium text-ink hover:bg-canvas"><MessageCircle className="w-4 h-4"/> Kirim ke WhatsApp</a></div>
    </div>)}</Card>}
  </div>;
};
export default NotificationsPage;
