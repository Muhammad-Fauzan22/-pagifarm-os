import React from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Megaphone, ArrowUpRight } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { Card, Badge } from '@/components/ui';
import { db } from '@/repositories/local/db';
import { visibleNotification, isDirective, isScheduled, formatJakartaTimestamp, notificationRead } from '@/domain/coordination';

export const OwnerAnnouncementCard:React.FC=()=>{
 const { currentUser,can }=useApp();
 const rows=useLiveQuery(()=>db.notifications.toArray(),[]);
 const staff=useLiveQuery(()=>db.staff.toArray(),[]);
 if(!rows||!staff)return null;
 const announcements=rows.filter(n=>isDirective(n)&&!isScheduled(n)&&visibleNotification(n,currentUser,staff)).sort((a,b)=>(b.scheduledAt||b.createdAt).localeCompare(a.scheduledAt||a.createdAt)).slice(0,3);
 if(!announcements.length)return null;
 return <Card className="space-y-3">
  <div className="flex flex-wrap justify-between gap-2 items-center"><h2 className="font-semibold text-sm flex items-center gap-2"><Megaphone className="w-5 h-5 text-forest"/> Pemberitahuan tim</h2><div className="flex gap-3 text-xs font-medium text-forest"><Link className="inline-flex min-h-[40px] items-center" to="/notifikasi">Semua <ArrowUpRight className="inline w-3 h-3"/></Link>{can('notifications.create')&&<Link className="inline-flex min-h-[40px] items-center" to="/notifikasi?compose=1">+ Buat</Link>}</div></div>
  {announcements.length?announcements.map(n=><Link to="/notifikasi" key={n.id} className="block rounded-lg border border-line p-3 hover:bg-canvas"><div className="flex justify-between gap-2"><strong className="text-sm break-words">{n.title}</strong>{!notificationRead(n,currentUser.id)&&<Badge tone="warning">Baru</Badge>}</div><p className="text-sm text-ink-secondary mt-1 line-clamp-2">{n.message}</p><p className="text-xs text-ink-muted mt-1">{n.senderName||'Sistem'} · {formatJakartaTimestamp(n.scheduledAt||n.createdAt)}</p></Link>):<p className="text-sm text-ink-muted">Belum ada pemberitahuan aktif.</p>}
 </Card>;
};
