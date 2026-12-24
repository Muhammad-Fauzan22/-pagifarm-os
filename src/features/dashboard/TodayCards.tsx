import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {useVisit} from '@/app/router/useVisit';
import {KpiCard} from '@/components/ui';
import {calculateOutstandingReceivable} from '@/domain/calculations';
import {ALL_DATES,withRange} from '@/domain/dateRange';
import {addCalendarDays,formatCurrency,formatKg} from '@/utils/format';

/** Empat hal yang dicari pertama kali saat aplikasi dibuka. */
export function TodayCards({today,problems}:{today:string;problems:number}){
 const {can}=useApp(),visit=useVisit(),range={start:today,end:today};
 const harvests=useLiveQuery(()=>db.harvestRecords.where('harvestDate').equals(today).toArray().catch(()=>db.harvestRecords.filter(h=>h.harvestDate===today).toArray()),[today])??[];
 const orders=useLiveQuery(()=>db.salesOrders.filter(o=>o.orderDate===today&&o.orderStatus!=='DIBATALKAN').toArray(),[today])??[];
 const late=(useLiveQuery(()=>db.invoices.filter(i=>i.dueDate<today).toArray(),[today])??[]).map(calculateOutstandingReceivable).filter(n=>n>0);
 return <section aria-label="Hari ini"><h2 className="mb-3 text-base font-semibold text-ink">Hari ini</h2><div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
  {can('harvest.view')&&<KpiCard label="Panen" value={formatKg(harvests.reduce((n,h)=>n+h.saleableWeightGrams,0)/1000)} sublabel={harvests.length?harvests.length+' catatan panen':'Belum ada panen dicatat'} tone="success" onClick={visit(withRange('/realisasi-panen',range))}/>}
  {can('sales.view')&&<KpiCard label="Penjualan" value={formatCurrency(orders.reduce((n,o)=>n+o.totalIdr,0))} sublabel={orders.length?orders.length+' pesanan':'Belum ada pesanan'} tone="success" onClick={visit(withRange('/penjualan',range))}/>}
  {can('receivables.view')&&<KpiCard label="Piutang lewat tempo" value={formatCurrency(late.reduce((n,x)=>n+x,0))} sublabel={late.length?late.length+' tagihan':'Tidak ada yang lewat'} tone={late.length?'danger':'success'} onClick={visit(withRange('/piutang',{start:ALL_DATES.start,end:addCalendarDays(today,-1)}))}/>}
  <KpiCard label="Perlu perhatian" value={String(problems)} sublabel={problems?'Lihat daftarnya':'Semua baik'} tone={problems?'warning':'success'} onClick={problems?()=>document.getElementById('peringatan')?.scrollIntoView({behavior:'smooth'}):undefined}/>
 </div></section>;
}
