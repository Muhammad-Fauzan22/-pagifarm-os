import {useMemo,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {LineChart as ChartIcon} from 'lucide-react';
import {useMonitoringLogs} from './useMonitoringLogs';
import {db} from '@/repositories/local/db';
import {monitoringRecap,recapHint,type MonitoringRecapRow,type RecapGroup} from '@/domain/monitoringRecap';
import {useRowTools} from '@/components/ui/useRowTools';
import {Card,ErrorBanner,Select} from '@/components/ui';
import {formatDateShort,formatNumber} from '@/utils/format';

const show=(n:number|null,digits=0)=>n==null?'—':formatNumber(Number(n.toFixed(digits)),digits);
const signed=(n:number|null)=>n==null?'—':(n>0?'+':'')+show(n);
/** Semua meja berdampingan, meja dengan pH paling cepat berubah di urutan pertama. */
export function MonitoringRecapPanel({range,areaFilter,onOpen}:{range:{start:string;end:string};areaFilter:string;onOpen:(areaId:string)=>void}){
 const {logs,error}=useMonitoringLogs(range.start,range.end),cycles=useLiveQuery(()=>db.plantingCycles.toArray(),[]),harvests=useLiveQuery(()=>db.harvestRecords.toArray(),[]),areas=useLiveQuery(()=>db.areas.toArray(),[]);
 const [group,setGroup]=useState<RecapGroup>('meja');
 const rows=useMemo(()=>monitoringRecap((logs??[]).filter(l=>!areaFilter||l.areaId===areaFilter),cycles??[],harvests??[],group,group==='meja'?range:undefined),[logs,cycles,harvests,group,range,areaFilter]);
 const code=(r:MonitoringRecapRow)=>areas?.find(a=>a.id===r.areaId)?.code??'—',batch=(r:MonitoringRecapRow)=>cycles?.find(c=>c.id===r.cycleId);
 const tools=useRowTools<MonitoringRecapRow>({name:'Rekap monitoring per '+group,rows,id:r=>r.id,label:r=>'Meja '+code(r)+(batch(r)?' · '+batch(r)!.batchCode:''),open:r=>onOpen(r.areaId),editable:()=>false,
  actions:r=>[{label:'Lihat grafik pH dan PPM',icon:<ChartIcon size={16}/>,run:()=>onOpen(r.areaId)}]});
 const total=(t:{value:number|null;missing:number})=>t.value==null?'—':show(t.value,Number.isInteger(t.value)?0:1);
 return <Card padding="none"><div className="flex flex-wrap items-end justify-between gap-3 p-4">
  <div><h2 className="font-semibold text-lg">Rekap semua meja</h2><p className="text-sm text-ink-secondary">{group==='meja'?formatDateShort(range.start)+' sampai '+formatDateShort(range.end):'Seluruh siklus tanam, tanpa batas tanggal'}. Meja dengan pH paling cepat berubah ada di atas. Klik dua kali untuk melihat grafiknya.</p></div>
  <div className="w-44"><Select label="Kelompokkan" value={group} onChange={e=>setGroup(e.target.value as RecapGroup)} options={[{value:'meja',label:'Per meja'},{value:'siklus',label:'Per siklus tanam'}]}/></div></div>
  {error&&<div className="px-4 pb-3"><ErrorBanner message={error}/></div>}
  <div className="overflow-x-auto">{tools.bar}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Meja',...(group==='siklus'?['Siklus']:[]),'Catatan','Nutrisi (mL)','pH Up (mL)','pH Down (mL)','Rentang pH','Perubahan pH per hari','Rentang PPM','Arah PPM per hari','Yang perlu diperiksa'].map(h=><th key={h} className="text-left px-3 py-3 font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}
    <td className="px-3 py-2.5 font-semibold">{code(r)}</td>{group==='siklus'&&<td className="px-3 py-2.5">{batch(r)?.batchCode??'—'}</td>}<td className="px-3 py-2.5">{r.records}</td>
    <td className="px-3 py-2.5">{total(r.nutrient)}</td><td className="px-3 py-2.5">{total(r.up)}</td><td className="px-3 py-2.5">{total(r.down)}</td>
    <td className="px-3 py-2.5">{r.phMin==null?'—':show(r.phMin,2)+' – '+show(r.phMax,2)}</td><td className="px-3 py-2.5 font-semibold">{show(r.phSwingPerDay,2)}</td>
    <td className="px-3 py-2.5">{r.ppmMin==null?'—':show(r.ppmMin)+' – '+show(r.ppmMax)}</td><td className="px-3 py-2.5">{signed(r.ppmTrendPerDay)}</td>
    <td className="px-3 py-2.5"><div className="pf-cell-long">{recapHint(r)}</div></td>{tools.menuCell(r)}</tr>)}
   {!rows.length&&<tr><td colSpan={12} className="p-4 text-ink-secondary">{group==='siklus'?'Belum ada catatan yang pasti milik satu siklus tanam.':'Belum ada catatan pada periode ini.'}</td></tr>}</tbody></table></div>
  <p className="px-4 py-3 text-xs text-ink-secondary">Perubahan dihitung di antara dua pemeriksaan, paling lama 3 hari, sehingga nutrisi dan pH Up/Down yang ditambahkan petugas tidak ikut terhitung. Catatan yang jam atau angkanya kosong dilewati. Kolom terakhir adalah petunjuk, bukan kepastian penyebab.</p>
  {tools.overlay}</Card>;
}
