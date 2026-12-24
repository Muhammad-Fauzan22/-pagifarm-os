import {useState} from 'react';
import {Card,Select} from '@/components/ui';
import {COST_GROUPS,type CostGroup,type CropCost} from '@/domain/cropCost';
import type {DateRange} from '@/domain/dateRange';
import {formatCurrency,formatKg,formatNumber} from '@/utils/format';
import {ReportTable} from './ReportTable';

const idr=(n:number)=>formatCurrency(Math.round(n)),perKg=(r:CropCost)=>r.perKgIdr===null?(r.kg>0?'Belum ada biaya':'Belum panen'):idr(r.perKgIdr);
export function CropCostPanel({rows,period}:{rows:CropCost[];period:{value:DateRange;onChange:(r:DateRange)=>void}}){
 const [picked,setPicked]=useState(''),one=rows.find(r=>r.id===picked)??rows[0];
 return <div className="space-y-4">
  <ReportTable<CropCost> name="Modal per komoditas" period={period} rows={rows} title={r=>r.name} amount={r=>perKg(r)+(r.perKgIdr===null?'':' per kg')} detail={r=>`${formatKg(r.kg)} dipanen · total ${idr(r.totalIdr)}`} empty="Belum ada tanaman atau panen pada periode ini." columns={[{label:'Komoditas',show:r=>r.name},{label:'Panen layak jual',right:true,show:r=>formatKg(r.kg)},...(Object.keys(COST_GROUPS) as CostGroup[]).map(g=>({label:COST_GROUPS[g],right:true,show:(r:CropCost)=>idr(r.groups[g])})),{label:'Total modal',right:true,show:r=>idr(r.totalIdr)},{label:'Modal per kg',right:true,show:r=><strong>{perKg(r)}</strong>}]}/>
  {one&&<Card className="space-y-3"><div className="max-w-xs"><Select label="Rincian untuk" value={one.id} onChange={e=>setPicked(e.target.value)} options={rows.map(r=>({value:r.id,label:r.name}))}/></div>
   {one.lines.length?<div className="overflow-x-auto"><table className="w-full text-sm"><thead className="border-b border-line text-xs text-ink-secondary"><tr>{['Biaya','Dibagi menurut','Jumlah','Per kg'].map((h,i)=><th key={h} className={'px-2 py-2 font-medium '+(i>1?'text-right':'text-left')}>{h}</th>)}</tr></thead>
    {(Object.keys(COST_GROUPS) as CostGroup[]).filter(g=>one.lines.some(l=>l.group===g)).map(g=><tbody key={g} className="divide-y divide-line"><tr className="bg-canvas font-semibold"><td className="px-2 py-2" colSpan={2}>{COST_GROUPS[g]}</td><td className="px-2 py-2 text-right tabular-nums">{idr(one.groups[g])}</td><td className="px-2 py-2 text-right tabular-nums">{one.kg>0?idr(one.groups[g]/one.kg):'—'}</td></tr>
     {one.lines.filter(l=>l.group===g).map(l=><tr key={l.label}><td className="px-2 py-2 pl-5">{l.label}</td><td className="px-2 py-2 text-ink-secondary">{l.basis==='kg'?'Berat panen':'Lubang yang dipakai'}</td><td className="px-2 py-2 text-right tabular-nums">{idr(l.amountIdr)}</td><td className="px-2 py-2 text-right tabular-nums">{one.kg>0?idr(l.amountIdr/one.kg):'—'}</td></tr>)}</tbody>)}</table></div>:<p className="text-sm text-ink-secondary">Belum ada uang keluar kebun pada periode ini.</p>}
   <p className="text-sm text-ink-secondary">{one.name} memakai {formatNumber(one.holeDays)} lubang-hari pada periode ini, yaitu jumlah lubang dikali lamanya dipakai. Kemasan, pengiriman, dan pemasaran dibagi menurut berat panen; biaya lain menurut lubang yang dipakai. Ini perkiraan dari Arus Kas, jadi periode yang lebih panjang lebih adil.</p></Card>}
 </div>;
}
