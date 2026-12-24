import {useState} from 'react';
import {Link} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {CheckCircle2,ChevronRight} from 'lucide-react';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {useCanVisit} from '@/app/router/useVisit';
import {usePending} from '@/features/monitoring/outbox';
import {todayWork} from '@/domain/todayWork';
import type {IntelligenceAlert} from '@/domain/intelligence';
import type {CropVariety,FarmTask,GrowingArea,Incident,MonitoringLog,PlantingCycle} from '@/types/entities';
import {currentShift} from '@/utils/format';
import {Button,Card} from '@/components/ui';

const SHOWN=6,DOT={danger:'bg-status-danger',warning:'bg-status-warning',info:'bg-forest'},WORD={danger:'Mendesak',warning:'Hari ini',info:'Info'};
export function TodayWork({today,alerts,areas,cycles,logs,tasks,incidents,crops}:{today:string;alerts:IntelligenceAlert[];areas:GrowingArea[];cycles:PlantingCycle[];logs:MonitoringLog[];tasks:FarmTask[];incidents:Incident[];crops?:CropVariety[]}){
 const {currentUser,can}=useApp(),allowed=useCanVisit(),[all,setAll]=useState(false),pending=usePending(currentUser.id);
 const orders=useLiveQuery(()=>db.salesOrders.toArray(),[]),customers=useLiveQuery(()=>db.customers.toArray(),[]),agenda=useLiveQuery(()=>db.agendaEvents.where('date').equals(today).toArray(),[today]);
 const items=todayWork({today,incidents,crops,readings:logs,shift:currentShift(),userId:currentUser.id,alerts,areas,cycles,tasks,logs:[...logs,...pending.map(p=>p.input)],allTasks:can('tasks.manage'),orders:orders??[],customers:customers??[],agenda:agenda??[]},allowed);
 return <Card padding="none"><section id="peringatan" aria-label="Kerjakan sekarang" className="scroll-mt-24">
  <h2 className="px-4 pb-2 pt-4 text-base font-semibold text-ink">Kerjakan sekarang{items.length>0&&<span className="font-normal text-ink-secondary"> · {items.length}</span>}</h2>
  {!items.length?<p className="flex items-center gap-2 px-4 pb-4 text-sm text-ink-secondary"><CheckCircle2 className="h-5 w-5 text-status-success"/> Semua pekerjaan hari ini sudah beres.</p>
  :<ul className="divide-y divide-line border-t border-line">{(all?items:items.slice(0,SHOWN)).map(i=><li key={i.id}><Link to={i.to} className="flex min-h-[52px] items-center gap-3 px-4 py-2 hover:bg-canvas">
   <span className={'h-2 w-2 shrink-0 rounded-full '+DOT[i.tone]}><span className="sr-only">{WORD[i.tone]}</span></span>
   <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-ink break-words">{i.title}</span><span className="block text-xs text-ink-secondary break-words">{i.detail}</span></span>
   <span className="flex shrink-0 items-center gap-0.5 text-xs font-medium text-forest">{i.action}<ChevronRight className="h-4 w-4"/></span></Link></li>)}</ul>}
  {items.length>SHOWN&&<div className="border-t border-line px-4 py-2"><Button variant="outline" size="sm" aria-expanded={all} onClick={()=>setAll(!all)}>{all?'Ringkas':`Lihat semua (${items.length})`}</Button></div>}
 </section></Card>;
}
