import { historyRows, historyMetric, historyMonthly, type HistoryDataset } from '@/domain/moduleHistory';
import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, RefreshCw } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts';
import { useApp } from '@/app/providers/AppContext';
import { cloudCommand } from '@/repositories/cloud/client';
import { Button, Card, Input, Select, ErrorBanner, KpiCard } from '@/components/ui';
import { formatCurrency, formatNumber } from '@/utils/format';
import { ExcelArchivePanel } from './ExcelArchivePanel';

export type HistoryModule = 'finance'|'sales'|'inventory'|'purchasing'|'training'|'receivables'|'harvest'|'nursery'|'monitoring';
const files:Record<HistoryModule,string[]> = {
 finance:['Laporan Keuangan Overall.xlsx','Weekly financial report.xlsx','TOTALAN.xlsx'],
 sales:['Laporan PenjualanPagi Farm 2026.xlsx','TOTALAN.xlsx'],
 inventory:['Pagifarm Inventory Management.xlsx','TOTALAN.xlsx'],
 purchasing:['Pengajuan kebutuhan kebun 20_08_2026.xlsx','Pagifarm Inventory Management.xlsx'],
 training:['Pagi Farm Bisdev Pelatihan.xlsx','Laporan PenjualanPagi Farm 2026.xlsx','Pengajuan kebutuhan kebun 20_08_2026.xlsx'],
 receivables:['Weekly financial report.xlsx','Laporan PenjualanPagi Farm 2026.xlsx'],
 harvest:['Rekap Monitoring Kebun HARIAN.xlsx','Worksheet Monitoring Kebun Pagi Farm V2.xlsx'],
 nursery:['Rekap Monitoring Kebun HARIAN.xlsx','Worksheet Monitoring Kebun Pagi Farm V2.xlsx'],
 monitoring:['Rekap Monitoring Kebun HARIAN.xlsx','Worksheet Monitoring Kebun Pagi Farm V2.xlsx'],
};
const preferred:Partial<Record<HistoryModule,string>>={finance:'weekly',sales:'vegetables',inventory:'nutrient',purchasing:'requests',training:'actual',receivables:'debt',harvest:'historic',nursery:'historic'};
const PAGE=30;
export const ModuleHistoryPanel:React.FC<{module:HistoryModule;onlyCodes?:string[];defaultCode?:string;hideArchive?:boolean}>=({module,onlyCodes,defaultCode,hideArchive=false})=>{
 const {dataMode,currentUser}=useApp();
 const allowed=dataMode==='supabase'&&currentUser?.role==='OWNER';
 const [datasets,setDatasets]=useState<HistoryDataset[]>([]),[choice,setChoice]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [start,setStart]=useState(''),[end,setEnd]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(0);
 useEffect(()=>{if(!allowed||module==='monitoring')return;let active=true;setLoading(true);setError('');cloudCommand<HistoryDataset[]>('moduleHistory',[module]).then(data=>{if(active)setDatasets(data||[]);}).catch(e=>{if(active)setError((e as Error).message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[allowed,module,retry]);
 const list=datasets.filter(d=>!onlyCodes||onlyCodes.includes(d.code));
 const d=list.find(d=>d.code===choice)||list.find(d=>d.code===(defaultCode||preferred[module]))||list[0];
 const filtered=useMemo(()=>d?historyRows(d,start,end,search):[],[d,start,end,search]);
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE)), p=Math.min(page,pages-1);
 const chart=d&&d.dateColumn>=0&&d.metrics.length?historyMonthly(filtered,d.dateColumn,d.metrics[0]):[];
 if(!allowed)return null;
 return <div className="space-y-2 min-w-0">
 {module!=='monitoring'&&<Card className="space-y-3 min-w-0">
  <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold flex items-center gap-2"><FileSpreadsheet className="w-5 h-5 text-forest"/> Data historis PagiFarm</h2><p className="text-sm text-ink-secondary">Data asli Excel · terpisah dari transaksi baru untuk mencegah penghitungan ganda.</p></div><Button size="sm" variant="outline" disabled={loading} onClick={()=>setRetry(n=>n+1)}><RefreshCw className="w-4 h-4"/> Muat ulang</Button></div>
  {error&&<ErrorBanner message={error}/>}
  {loading&&<p className="text-sm text-ink-secondary">Memuat data asli...</p>}
  {!loading&&!error&&!d&&<p className="text-sm">Tidak ada proyeksi data untuk tab ini.</p>}
  {d&&<>
   {list.length>1&&<Select label="Jenis data historis" value={d.code} options={list.map(x=>({value:x.code,label:x.title+' ('+x.rows.length+')'}))} onChange={e=>{setChoice(e.target.value);setStart('');setEnd('');setSearch('');setPage(0);}}/>}
   <h3 className="font-medium">{d.title}</h3><p className="text-xs text-ink-secondary">{d.description}</p>
   <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
    {d.dateColumn>=0&&<><Input label="Dari tanggal" type="date" value={start} onChange={e=>{setStart(e.target.value);setPage(0);}}/><Input label="Sampai tanggal" type="date" value={end} min={start||undefined} onChange={e=>{setEnd(e.target.value);setPage(0);}}/></>}
    <Input label="Cari data" placeholder="Cari nama, item, nota..." value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
   </div>
   {(start||end||search)&&<Button size="sm" variant="outline" onClick={()=>{setStart('');setEnd('');setSearch('');setPage(0);}}>Tampilkan semua</Button>}
   <div className="grid grid-cols-2 lg:grid-cols-4 gap-2"><KpiCard label="Baris sumber" value={formatNumber(filtered.length)} sublabel={'dari '+d.rows.length}/>{d.metrics.map(idx=>{const m=historyMetric(filtered,idx);return <KpiCard key={idx} label={'Total sumber: '+d.columns[idx]} value={m.count?(d.columns[idx].includes('(Rp)')?formatCurrency(m.total):formatNumber(m.total,3)):'—'} sublabel={m.count+' nilai tercatat; tidak termasuk kas/stock aktif'}/>;})}</div>
   {chart.length>0&&<div className="h-[180px] w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month"/><YAxis tickFormatter={v=>Number(v).toLocaleString('id-ID',{notation:'compact'})}/><Tooltip formatter={(v:number)=>d.columns[d.metrics[0]].includes('(Rp)')?formatCurrency(v):formatNumber(v,3)}/><Bar dataKey="total" name={d.columns[d.metrics[0]]+' (sumber)'} fill="#187b70" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div>}
   <div className="overflow-auto max-h-[35rem] border border-line rounded-input" tabIndex={0} aria-label="Tabel data historis">
    <table className="min-w-full text-xs"><thead className="sticky top-0 bg-canvas"><tr>{d.columns.map((c,i)=><th key={i} className="p-2 text-left min-w-[105px] font-semibold whitespace-normal">{c}</th>)}<th className="p-2 text-left min-w-[150px]">Sumber</th></tr></thead>
     <tbody className="divide-y divide-line">{filtered.slice(p*PAGE,(p+1)*PAGE).map((r,i)=><tr className="hover:bg-canvas/50 align-top" key={r.file+'|'+r.source+'|'+r.row+'|'+i}>{r.values.map((v,j)=><td key={j} className="px-2 py-2 max-w-[270px] min-w-[90px] break-words whitespace-pre-wrap">{v==null?'—':typeof v==='boolean'?(v?'Ya':'Tidak'):typeof v==='number'?(d.columns[j]?.includes('(Rp)')?formatCurrency(v):formatNumber(v,3)):v}</td>)}<td className="p-2 text-ink-secondary">{r.source} · #{r.row}<details><summary>File</summary>{r.file}</details></td></tr>)}</tbody>
    </table>{!filtered.length&&<p className="p-4 text-center">Tidak ada data dalam filter ini.</p>}
   </div>
   <div className="flex flex-wrap justify-between items-center gap-2"><span className="text-xs text-ink-secondary">{filtered.length? p*PAGE+1:0}–{Math.min((p+1)*PAGE,filtered.length)} dari {filtered.length}</span><div className="flex gap-1"><Button size="sm" variant="outline" disabled={p===0} onClick={()=>setPage(p-1)}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={p+1>=pages} onClick={()=>setPage(p+1)}>Berikutnya</Button></div></div>
  </>}
 </Card>}
 {!hideArchive&&<details className="border border-line bg-surface rounded-card p-3"><summary className="font-medium cursor-pointer text-sm">Semua worksheet terkait modul ini</summary><div className="mt-3"><ExcelArchivePanel files={files[module]}/></div></details>}
 </div>;
};
