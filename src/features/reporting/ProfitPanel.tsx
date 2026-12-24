import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {Button,LoadingState} from '@/components/ui';
import {monthToDate,rangeFromUrl,type DateRange} from '@/domain/dateRange';
import {areaProfits,costPerKg,customerProfits,trainingProfits,type AreaProfit,type CustomerProfit,type TrainingProfit} from '@/domain/ownerReport';
import {formatCurrency,formatDateShort,formatKg,formatNumber,getJakartaToday} from '@/utils/format';
import {ReportTable} from './ReportTable';
import {CropCostPanel} from './CropCostPanel';
import {costPool,cropCosts} from '@/domain/cropCost';
import {INVENTORY_CATEGORY_LABELS} from '@/domain/constants';

const money=(n:number|null)=>n===null?<span className="text-ink-muted">Belum bisa dihitung</span>:<strong className={n<0?'text-status-danger':'text-ink'}>{formatCurrency(n)}</strong>;
const plain=(n:number|null)=>n===null?'Belum bisa dihitung':formatCurrency(n);
export function ProfitPanel(){
 const {can}=useApp(),[range,setRange]=useState<DateRange>(()=>rangeFromUrl()??monthToDate());
 const views=[{k:'komoditas',l:'Modal per komoditas',ok:can('finance.view')&&can('harvest.view')},{k:'pelanggan',l:'Pelanggan',ok:can('sales.view')},{k:'meja',l:'Meja',ok:can('harvest.view')},{k:'pelatihan',l:'Pelatihan',ok:can('training.view')}].filter(v=>v.ok),[view,setView]=useState(views[0]?.k);
 const d=useLiveQuery(async()=>({harvests:await db.harvestRecords.toArray(),orders:await db.salesOrders.toArray(),transactions:await db.cashTransactions.toArray(),invoices:await db.invoices.toArray(),areas:await db.areas.toArray(),customers:await db.customers.toArray(),varieties:await db.crops.toArray(),cycles:await db.plantingCycles.toArray(),purchases:await db.purchases.toArray(),items:await db.inventoryItems.toArray(),events:await db.trainingEvents.toArray()}),[]);
 if(!d)return <LoadingState/>;
 const cost=costPerKg(d.transactions,d.harvests,range),period={value:range,onChange:setRange};
 return <div className="space-y-4">
  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Untung menurut">{views.map(v=><Button key={v.k} size="sm" variant={view===v.k?'primary':'outline'} aria-pressed={view===v.k} onClick={()=>setView(v.k)}>{v.l}</Button>)}</div>
  {view!=='pelatihan'&&view!=='komoditas'&&<p className="text-sm text-ink-secondary">{cost===null?'Untung belum bisa dihitung karena belum ada panen atau pengeluaran pada periode ini.':<>Perkiraan modal <strong className="text-ink">{formatCurrency(Math.round(cost))} per kg</strong>, yaitu semua uang keluar kebun dibagi panen layak jual pada periode ini. Pembelian besar membuat angka satu bulan naik, jadi periode lebih panjang lebih adil.</>}</p>}
  {view==='komoditas'&&<CropCostPanel rows={cropCosts(d,costPool(d,range,INVENTORY_CATEGORY_LABELS),range,getJakartaToday())} period={period}/>}
  {view==='pelanggan'&&<ReportTable<CustomerProfit> name="Untung per pelanggan" period={period} rows={customerProfits(d,range,cost)} title={r=>r.name} amount={r=>formatCurrency(r.salesIdr)} detail={r=>`${r.orders} pesanan · ${formatKg(r.kg)} · untung ${plain(r.profitIdr)}`} empty="Belum ada penjualan pada periode ini." columns={[{label:'Pelanggan',show:r=>r.name},{label:'Pesanan',right:true,show:r=>r.orders},{label:'Berat',right:true,show:r=>formatKg(r.kg)},{label:'Penjualan tanpa ongkir',right:true,show:r=>formatCurrency(r.salesIdr)},{label:'Perkiraan untung',right:true,show:r=>money(r.profitIdr)},{label:'Belum dibayar',right:true,show:r=>formatCurrency(r.unpaidIdr)}]}/>}
  {view==='meja'&&<ReportTable<AreaProfit> name="Untung per meja" period={period} rows={areaProfits(d,range,cost)} title={r=>'Meja '+r.code} amount={r=>formatKg(r.kg)} detail={r=>`${r.harvests} kali panen · nilai ${plain(r.valueIdr)} · untung ${plain(r.profitIdr)}`} empty="Belum ada panen pada periode ini." columns={[{label:'Meja',show:r=>r.code},{label:'Kali panen',right:true,show:r=>r.harvests},{label:'Layak jual',right:true,show:r=>formatKg(r.kg)},{label:'Gram per lubang',right:true,show:r=>r.gramsPerHole===null?'—':formatNumber(r.gramsPerHole)},{label:'Nilai dengan harga rata-rata',right:true,show:r=>money(r.valueIdr)},{label:'Perkiraan untung',right:true,show:r=>money(r.profitIdr)}]}/>}
  {view==='pelatihan'&&<ReportTable<TrainingProfit> name="Untung per pelatihan" period={period} rows={trainingProfits(d.events,range)} title={r=>r.title} amount={r=>formatCurrency(r.profitIdr)} detail={r=>`${formatDateShort(r.date)} · ${r.participants} peserta · biaya ${formatCurrency(r.costIdr)}`} empty="Belum ada pelatihan yang terlaksana pada periode ini." columns={[{label:'Pelatihan',show:r=>r.title},{label:'Tanggal',show:r=>formatDateShort(r.date)},{label:'Peserta',right:true,show:r=>r.participants},{label:'Pendapatan',right:true,show:r=>formatCurrency(r.incomeIdr)},{label:'Biaya',right:true,show:r=>formatCurrency(r.costIdr)},{label:'Untung',right:true,show:r=>money(r.profitIdr)}]}/>}
 </div>;
}
