import type {AgendaEvent,Customer,FarmTask,GrowingArea,MonitoringLog,PlantingCycle,SalesOrder} from '@/types/entities';
import type {IntelligenceAlert} from './intelligence';
import {monitoringRound} from './monitoringRound';
import {isTaskOverdue} from './coordination';
import {formatDateShort} from '@/utils/format';

export interface WorkItem {id:string;tone:'danger'|'warning'|'info';title:string;detail:string;action:string;to:string}
/** Kata kerja untuk tiap peringatan, supaya tombolnya menyebut apa yang akan dilakukan. */
const ACTIONS:Record<string,string>={'alert-overdue-harvest':'Lihat panen','alert-incomplete-forecast':'Lengkapi','alert-high-incident':'Tangani','alert-water-limits':'Periksa','alert-low-stock':'Lihat stok','alert-overdue-invoices':'Tagih','alert-unverified-areas':'Periksa'};
/** Diganti baris yang lebih jelas di bawah: meja per shift dan tugas satu per satu. */
const REPLACED=new Set(['alert-monitoring-missing','alert-overdue-tasks']);
const TASKS_SHOWN=3;

/** Satu daftar pekerjaan untuk hari ini, dari yang paling mendesak. Halaman yang tidak boleh dibuka tidak ikut tampil. */
export function todayWork(d:{today:string;shift:'PAGI'|'SORE';userId:string;alerts:IntelligenceAlert[];areas:GrowingArea[];logs:Pick<MonitoringLog,'areaId'|'inspectionDate'|'shift'>[];tasks:FarmTask[];allTasks:boolean;cycles:PlantingCycle[];orders:SalesOrder[];customers:Customer[];agenda:AgendaEvent[]},allowed:(to:string)=>boolean,now=Date.now()):WorkItem[]{
 const {today,shift}=d,alert=(a:IntelligenceAlert):WorkItem=>({id:a.id,tone:a.severity,title:a.title,detail:a.detail,action:ACTIONS[a.id]??'Buka',to:a.linkPath});
 const alerts=d.alerts.filter(a=>!REPLACED.has(a.id)),items=alerts.filter(a=>a.severity==='danger').map(alert);
 const code=new Map(d.areas.map(a=>[a.id,a.code]));

 const round=monitoringRound(d.areas.filter(a=>a.occupiedHoles>0),d.logs,today,shift,''),left=round.total-round.done;
 if(left>0&&round.next)items.push({id:'monitoring',tone:'warning',title:`${left} meja belum dicatat ${shift==='PAGI'?'pagi':'sore'} ini`,detail:`${round.done} dari ${round.total} meja sudah. Berikutnya ${round.next.code}.`,action:'Catat',to:'/monitoring?action=new&area='+encodeURIComponent(round.next.id)});

 const ripe=d.cycles.filter(c=>!c.isArchived&&!['SELESAI','GAGAL'].includes(c.status)&&c.originalEstimatedHarvestDate===today);
 if(ripe.length)items.push({id:'harvest',tone:'warning',title:`${ripe.length} tanaman waktunya dipanen hari ini`,detail:ripe.slice(0,3).map(c=>`${code.get(c.areaId)??'Meja'} ${c.varietyNameSnapshot}`).join(' · ')+(ripe.length>3?` · dan ${ripe.length-3} lagi`:''),action:'Lihat panen',to:'/estimasi-panen'});

 const send=d.orders.filter(o=>o.deliveryDate<=today&&!o.inventoryDispatched&&!['DRAFT','DIKIRIM','SELESAI','DIBATALKAN'].includes(o.orderStatus)),names=new Map(d.customers.map(c=>[c.id,c.name])),lateSend=send.filter(o=>o.deliveryDate<today).length;
 if(send.length)items.push({id:'delivery',tone:lateSend?'danger':'warning',title:`${send.length} pesanan perlu dikirim`,detail:[...new Set(send.map(o=>names.get(o.customerId)??o.orderCode))].slice(0,3).join(' · ')+(lateSend?` · ${lateSend} lewat rencana kirim`:''),action:'Lihat pesanan',to:'/penjualan'});

 const due=d.tasks.filter(t=>!['SELESAI','DIBATALKAN'].includes(t.status)&&t.dueDate<=today&&(d.allTasks||t.assignedToId===d.userId)).sort((a,b)=>(a.dueDate+(a.dueTime||'23:59')).localeCompare(b.dueDate+(b.dueTime||'23:59')));
 const shown=due.length>TASKS_SHOWN+1?due.slice(0,TASKS_SHOWN):due;
 for(const t of shown){const late=isTaskOverdue(t,now);items.push({id:'task-'+t.id,tone:late?'danger':'warning',title:t.title,detail:'Tugas, '+(late?'terlambat sejak ':'selesaikan ')+(t.dueDate===today?'hari ini':formatDateShort(t.dueDate))+(t.dueTime?' pukul '+t.dueTime.replace(':','.'):''),action:'Buka tugas',to:'/tugas?buka='+encodeURIComponent(t.id)});}
 if(due.length>shown.length)items.push({id:'tasks-more',tone:'warning',title:`${due.length-shown.length} tugas lain sampai hari ini`,detail:'Lihat semuanya di Tugas Tim.',action:'Buka tugas',to:'/tugas'});

 for(const e of d.agenda.filter(e=>e.date===today&&!e.cancelledAt&&(e.category!=='PERSONAL'||e.creatorId===d.userId)))items.push({id:'agenda-'+e.id,tone:'info',title:e.title,detail:'Agenda, '+(e.time?'pukul '+e.time.replace(':','.'):'sepanjang hari'),action:'Lihat agenda',to:'/?agenda='+today+'#agenda'});
 items.push(...alerts.filter(a=>a.severity!=='danger').map(alert));
 const rank={danger:0,warning:1,info:2};
 return items.filter(i=>allowed(i.to)).map((x,i)=>({x,i})).sort((a,b)=>rank[a.x.tone]-rank[b.x.tone]||a.i-b.i).map(o=>o.x);
}
