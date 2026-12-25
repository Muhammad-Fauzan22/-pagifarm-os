import React from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Megaphone, ArrowUpRight } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { Card, Badge } from '@/components/ui';
import { useDataUpdates } from '@/features/notifications/useDataUpdates';
import { db } from '@/repositories/local/db';
import { visibleNotification, isDirective, isScheduled, formatJakartaTimestamp, notificationRead } from '@/domain/coordination';

export const OwnerAnnouncementCard:React.FC=()=>{
 const { currentUser,can }=useApp();
 const updates=useDataUpdates();
 const rows=useLiveQuery(()=>db.notifications.toArray(),[]);
 const staff=useLiveQuery(()=>db.staff.toArray(),[]);
 if(!rows||!staff)return null;
 const announcements=rows.filter(n=>isDirective(n)&&!isScheduled(n)&&visibleNotification(n,currentUser,staff)).sort((a,b)=>(b.scheduledAt||b.createdAt).localeCompare(a.scheduledAt||a.createdAt)).slice(0,3);
 if(!announcements.length&&!updates.length)return null;
 return <Card className="space-y-3">
  <div className="flex flex-wrap justify-between gap-2 items-center"><h2 className="font-semibold text-sm flex items-center gap-2"><Megaphone className="w-5 h-5 text-forest"/> Pemberitahuan tim</h2><div className="flex gap-3 text-xs font-medium text-forest"><Link className="inline-flex min-h-[40px] items-center" to="/notifikasi">Semua <ArrowUpRight className="inline w-3 h-3"/></Link>{can('notifications.create')&&<Link className="inline-flex min-h-[40px] items-center" to="/notifikasi?compose=1">+ Buat</Link>}</div></div>
  {announcements.length?announcements.map(n=><Link to="/notifikasi" key={n.id} className="block rounded-lg border border-line p-3 hover:bg-canvas"><div className="flex justify-between gap-2"><strong className="text-sm break-words">{n.title}</strong>{!notificationRead(n,currentUser.id)&&<Badge tone="warning">Baru</Badge>}</div><p className="text-sm text-ink-secondary mt-1 line-clamp-2">{n.message}</p><p className="text-xs text-ink-muted mt-1">{n.senderName||'Sistem'} · {formatJakartaTimestamp(n.scheduledAt||n.createdAt)}</p></Link>):null}
  {updates.length>0&&<Link to="/notifikasi?bagian=perbarui" className="flex min-h-[48px] items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm hover:bg-canvas"><span><strong>{updates.length} data perlu diperbarui</strong><span className="block text-xs text-ink-secondary">{updates[0].title}{updates.length>1&&', dan lainnya'}</span></span><ArrowUpRight className="h-4 w-4 shrink-0 text-forest"/></Link>}
 </Card>;
};
