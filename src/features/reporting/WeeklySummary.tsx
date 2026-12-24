import {useLiveQuery} from 'dexie-react-hooks';
import {Link} from 'react-router-dom';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {serverReady} from '@/app/serverReady';
import {useCanVisit,useVisit} from '@/app/router/useVisit';
import {Badge,Card,KpiCard,LoadingState} from '@/components/ui';
import {Dated} from '@/components/ui/DateMenu';
import {calculateOutstandingReceivable} from '@/domain/calculations';
import {withRange} from '@/domain/dateRange';
import {buildOperationalAlerts} from '@/domain/intelligence';
import {periodFigures,previousRange} from '@/domain/ownerReport';
import {addCalendarDays,formatCurrency,formatKg,formatNumber,getJakartaToday} from '@/utils/format';

const RANK={danger:0,warning:1,info:2};
const compare=(now:number,before:number|undefined)=>before===undefined?undefined:before===0?(now===0?'Sama seperti periode sebelumnya':'Periode sebelumnya belum ada'):now===before?'Sama seperti periode sebelumnya':`${now>before?'Naik':'Turun'} ${formatNumber(Math.abs(now-before)/Math.abs(before)*100)}% dari periode sebelumnya`;
export function WeeklySummary(){
 const {can}=useApp(),visit=useVisit(),allowed=useCanVisit(),today=getJakartaToday();
 const d=useLiveQuery(async()=>({harvests:await db.harvestRecords.toArray(),orders:await db.salesOrders.toArray(),transactions:await db.cashTransactions.toArray(),invoices:await db.invoices.toArray(),areas:await db.areas.toArray(),plantingCycles:await db.plantingCycles.toArray(),monitoringLogs:await db.monitoringLogs.toArray(),incidents:await db.incidents.toArray(),tasks:await db.tasks.toArray(),inventoryItems:await db.inventoryItems.toArray(),crops:serverReady?await db.crops.toArray():undefined}),[]);
 if(!d)return <LoadingState/>;
 const late=d.invoices.filter(i=>i.dueDate<today).map(calculateOutstandingReceivable).filter(n=>n>0);
 const urgent=buildOperationalAlerts({todayJakarta:today,...d}).filter(a=>allowed(a.linkPath)).sort((a,b)=>RANK[a.severity]-RANK[b.severity]).slice(0,3);
 return <div className="space-y-6">
  <Dated title="Ringkasan" desc="Dibandingkan dengan periode sama panjang tepat sebelumnya." initial={{start:addCalendarDays(today,-6),end:today}}>{range=>{const now=periodFigures(d,range),prior=previousRange(range),before=prior?periodFigures(d,prior):undefined;return <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
   {can('harvest.view')&&<KpiCard label="Panen layak jual" value={formatKg(now.harvestKg)} sublabel={compare(now.harvestKg,before?.harvestKg)} tone="success" onClick={visit(withRange('/realisasi-panen',range))}/>}
   {can('sales.view')&&<KpiCard label="Penjualan" value={formatCurrency(now.salesIdr)} sublabel={compare(now.salesIdr,before?.salesIdr)} tone="success" onClick={visit(withRange('/penjualan',range))}/>}
   {can('finance.view')&&<KpiCard label="Uang keluar" value={formatCurrency(now.cashOutIdr)} sublabel={compare(now.cashOutIdr,before?.cashOutIdr)} tone="danger" onClick={visit(withRange('/pengeluaran',range))}/>}
   {can('receivables.view')&&<KpiCard label="Piutang lewat tempo hari ini" value={formatCurrency(late.reduce((n,x)=>n+x,0))} sublabel={late.length?late.length+' tagihan':'Tidak ada yang lewat'} tone={late.length?'warning':'success'} onClick={visit('/piutang')}/>}
  </div>;}}</Dated>
  <Card><h2 className="mb-3 text-base font-semibold text-ink">Tiga hal terpenting sekarang</h2>{!urgent.length?<p className="text-sm text-ink-secondary">Tidak ada yang mendesak.</p>:<ol className="divide-y divide-line">{urgent.map(a=><li key={a.id}><Link to={a.linkPath} className="block py-3 hover:bg-canvas"><span className="flex flex-wrap items-center gap-2"><Badge tone={a.severity}>{a.category}</Badge><strong className="text-sm text-ink">{a.title}</strong></span><span className="mt-1 block text-sm text-ink-secondary">{a.detail}</span></Link></li>)}</ol>}</Card>
 </div>;
}
