import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {useVisit} from '@/app/router/useVisit';
import {KpiCard} from '@/components/ui';
import {calculateOutstandingReceivable} from '@/domain/calculations';
import {ALL_DATES,withRange} from '@/domain/dateRange';
import {monitoringRound} from '@/domain/monitoringRound';
import type {FarmTask,GrowingArea,MonitoringLog} from '@/types/entities';
import {addCalendarDays,currentShift,getJakartaToday,formatCurrency,formatKg} from '@/utils/format';

const getJakartaDay=(iso?:string)=>iso?getJakartaToday(new Date(iso)):'';
/** Angka hari ini, sesudah daftar pekerjaan. */
export function TodayCards({today,areas,logs,tasks}:{today:string;areas:GrowingArea[];logs:MonitoringLog[];tasks:FarmTask[]}){
 const {can,currentUser}=useApp(),visit=useVisit(),range={start:today,end:today},shift=currentShift(),round=monitoringRound(areas.filter(a=>a.occupiedHoles>0),logs,today,shift,'');
 const harvests=useLiveQuery(()=>db.harvestRecords.where('harvestDate').equals(today).toArray().catch(()=>db.harvestRecords.filter(h=>h.harvestDate===today).toArray()),[today])??[];
 const orders=useLiveQuery(()=>db.salesOrders.filter(o=>o.orderDate===today&&o.orderStatus!=='DIBATALKAN').toArray(),[today])??[];
 const late=(useLiveQuery(()=>db.invoices.filter(i=>i.dueDate<today).toArray(),[today])??[]).map(calculateOutstandingReceivable).filter(n=>n>0);
 const mine=tasks.filter(t=>t.assignedToId===currentUser.id&&t.dueDate<=today),left=mine.filter(t=>!['SELESAI','DIBATALKAN'].includes(t.status)).length,finished=mine.filter(t=>t.status==='SELESAI'&&getJakartaDay(t.completedAt)===today).length;
 return <section aria-label="Hari ini"><h2 className="mb-3 text-base font-semibold text-ink">Hari ini</h2><div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
  {can('tasks.view')&&left+finished>0&&<KpiCard label="Tugas saya" value={left?left+' lagi':'Selesai'} sublabel={finished?finished+' selesai hari ini':'Sampai hari ini'} tone={left?'warning':'success'} onClick={visit('/tugas')}/>}
  {can('harvest.view')&&<KpiCard label="Panen" value={formatKg(harvests.reduce((n,h)=>n+h.saleableWeightGrams,0)/1000)} sublabel={harvests.length?harvests.length+' catatan panen':'Belum ada panen dicatat'} tone="success" onClick={visit(withRange('/realisasi-panen',range))}/>}
  {can('sales.view')&&<KpiCard label="Penjualan" value={formatCurrency(orders.reduce((n,o)=>n+o.totalIdr,0))} sublabel={orders.length?orders.length+' pesanan':'Belum ada pesanan'} tone="success" onClick={visit(withRange('/penjualan',range))}/>}
  {can('receivables.view')&&<KpiCard label="Piutang lewat tempo" value={formatCurrency(late.reduce((n,x)=>n+x,0))} sublabel={late.length?late.length+' tagihan':'Tidak ada yang lewat'} tone={late.length?'danger':'success'} onClick={visit(withRange('/piutang',{start:ALL_DATES.start,end:addCalendarDays(today,-1)}))}/>}
  {can('monitoring.record')&&round.total>0&&<KpiCard label="Meja dicatat" value={round.done+' dari '+round.total} sublabel={'Monitoring '+(shift==='PAGI'?'pagi':'sore')+' ini'} tone={round.done===round.total?'success':'warning'} onClick={visit(withRange('/monitoring',range))}/>}
 </div></section>;
}
