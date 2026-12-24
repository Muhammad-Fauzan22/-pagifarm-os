import {useMemo,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {monitoringAnalytics,monitoringTotals} from '@/domain/monitoringAnalytics';
import {Card,Select,Button} from '@/components/ui';
import {LineChart,Line,XAxis,YAxis,Tooltip,Legend,ResponsiveContainer} from 'recharts';
import {buildCsv,downloadBlob} from '@/utils/csv';
import {buildExcelReport} from '@/services/reporting/exportExcel';
import {exportToPdf} from '@/services/reporting/exportPdf';
import {useApp} from '@/app/providers/AppContext';
import {SharedTable} from '@/components/ui/SharedTable';
import {Dated} from '@/components/ui/DateMenu';
import {ALL_DATES,inDateRange,monthToDate,rangeLabel,type DateRange} from '@/domain/dateRange';
export function MonitoringAnalyticsPanel({areaFilter='',initialArea=''}:{areaFilter?:string;initialArea?:string}){
 const logs=useLiveQuery(()=>db.monitoringLogs.toArray(),[]),cycles=useLiveQuery(()=>db.plantingCycles.toArray(),[]),harvests=useLiveQuery(()=>db.harvestRecords.toArray(),[]),areas=useLiveQuery(()=>db.areas.toArray(),[]);
 const [area,setArea]=useState(initialArea),[cycle,setCycle]=useState(''),[range,setRange]=useState<DateRange>(()=>monthToDate()),[busy,setBusy]=useState(false);const {notify}=useApp();
 const all=useMemo(()=>monitoringAnalytics(logs??[],cycles??[],harvests??[]),[logs,cycles,harvests]);
 const areaId=areaFilter||area||areas?.find(a=>all.some(r=>r.areaId===a.id))?.id||'',cycleId=cycle&&cycles?.some(c=>c.id===cycle&&c.areaId===areaId)?cycle:'';
 const rowsIn=(range:DateRange)=>all.filter(r=>r.areaId===areaId&&(!cycleId||r.cycleId===cycleId)&&inDateRange(r.date,range)),rows=rowsIn(range);
 const start=cycleId?ALL_DATES:monthToDate();
 const totals=monitoringTotals(rows),label=(id:string|null)=>cycles?.find(c=>c.id===id)?.batchCode??'Tidak terverifikasi';
 const summaryPairs=([['Nutrisi','nutrient'],['pH Up','up'],['pH Down','down']] as const).map(([name,k])=>[name+' (mL)',(totals[k].value??'—')+' • '+totals[k].missing+' belum diukur'] as [string,string]);
 const periodLabel=(cycleId?'Siklus '+label(cycleId)+' · ':'')+rangeLabel(range);
 const columns=['Tanggal','Jam WIB','Siklus','pH awal','pH akhir','PPM awal','PPM akhir','Nutrisi mL','Up mL','Down mL','ΔpH','ΔPPM','pH/jam','PPM/jam','Catatan','Kemungkinan faktor'];
 const round=(n:number|null)=>n==null?'':Number(n.toFixed(3));
 const data=rows.map(r=>[r.date,r.time,label(r.cycleId),r.phBefore??'',r.phAfter??'',r.ppmBefore??'',r.ppmAfter??'',r.nutrient??'',r.up??'',r.down??'',round(r.phDelta),round(r.ppmDelta),round(r.phRate),round(r.ppmRate),r.notes,r.hypotheses]);
 const exportReport=async(kind:'csv'|'xlsx'|'pdf')=>{setBusy(true);try{const title='Monitoring meja '+(areas?.find(a=>a.id===areaId)?.code??'');const filename='pagifarm-monitoring-meja.'+kind;if(kind==='csv')downloadBlob(new Blob([buildCsv(columns,data)],{type:'text/csv;charset=utf-8'}),filename);else if(kind==='xlsx')downloadBlob(await buildExcelReport({filename,title,subtitle:periodLabel,sheetName:'Monitoring',columns:columns.map((header,i)=>({header,key:String(i)})),rows:data.map(r=>Object.fromEntries(r.map((v,i)=>[String(i),v]))),summaryPairs}),filename);else await exportToPdf({filename,title,periodLabel,headers:columns,rows:data,landscape:true,summaryItems:summaryPairs.map(([label,value])=>({label,value}))});}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}};
 return <Card className="space-y-3"><h2 className="font-semibold text-lg">Analisis nutrisi dan kualitas larutan per meja</h2><div className="grid gap-2 sm:grid-cols-2"><Select label="Meja" value={areaId} disabled={!!areaFilter} onChange={e=>{setArea(e.target.value);setCycle('');}} options={[{value:'',label:'Pilih meja'},...(areas??[]).map(a=>({value:a.id,label:a.code}))]}/><Select label="Siklus tanam" value={cycleId} onChange={e=>{setCycle(e.target.value);setRange(e.target.value?ALL_DATES:monthToDate());}} options={[{value:'',label:'Semua siklus / belum terverifikasi'},...(cycles??[]).filter(c=>c.areaId===areaId).map(c=>({value:c.id,label:c.batchCode}))]}/></div><p className="text-sm text-ink-secondary">{periodLabel} · {rows.length} catatan. Siklus hanya diisi bila pasti milik satu siklus tanam.</p><div className="grid gap-2 sm:grid-cols-3">{summaryPairs.map(([name,value])=><div key={name} className="rounded border border-line p-3"><div className="text-sm">{name}</div><div className="font-semibold">{value}</div></div>)}</div>
 {(['ph','ppm'] as const).map(metric=><Dated key={metric+areaId+cycleId} level={3} title={(metric==='ph'?'pH':'PPM')+' sebelum dan sesudah tindakan'} initial={start}>{period=>{const chart=rowsIn(period).map(r=>({...r,label:r.date.slice(5)+' '+r.time}));return chart.length?<div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart}><XAxis dataKey="label" minTickGap={20}/><YAxis domain={['auto','auto']}/><Tooltip/><Legend/><Line dataKey={metric+'Before'} name="Sebelum" stroke="#106e63" connectNulls={false}/><Line dataKey={metric+'After'} name="Sesudah" stroke="#b45309" connectNulls={false}/></LineChart></ResponsiveContainer></div>:<p className="py-8 text-center text-sm text-ink-muted">Belum ada catatan pada tanggal ini.</p>;}}</Dated>)}
 <p className="text-xs text-ink-secondary">Δ menunjukkan perubahan saat tindakan, bukan laju. Perubahan per jam hanya antara pembacaan sesudah inspeksi sebelumnya dan sebelum inspeksi berikutnya pada siklus yang sama dengan jam tercatat. Faktor penyebab adalah hipotesis, bukan diagnosis.</p>
 <div className="overflow-x-auto"><SharedTable name="Analisis per meja" period={{value:range,onChange:setRange}} rows={data.map((cells,i)=>({id:rows[i].id,cells}))} id={r=>r.id} label={r=>r.cells[0]+' '+r.cells[1]} locked={()=>'Tabel ini ringkasan. Ubah angkanya di tabel Monitoring.'}>{tools=><table className="w-full text-xs"><thead><tr>{tools.head}{columns.map(c=><th key={c} className="text-left p-2 whitespace-nowrap">{c}</th>)}{tools.menuHead}</tr></thead><tbody>{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}{r.cells.map((v,j)=><td key={j} className="p-2">{v===''?'—':v}</td>)}{tools.menuCell(r)}</tr>)}</tbody></table>}</SharedTable></div>
 {!rows.length&&<p>Belum ada data untuk pilihan ini.</p>}<div className="flex flex-wrap gap-2">{(['csv','xlsx','pdf'] as const).map(k=><Button key={k} variant="outline" disabled={busy||!rows.length} onClick={()=>void exportReport(k)}>{k.toUpperCase()}</Button>)}</div></Card>;
}
