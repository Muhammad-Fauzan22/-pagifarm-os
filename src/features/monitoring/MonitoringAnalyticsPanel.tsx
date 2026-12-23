import {useMemo,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {monitoringAnalytics,monitoringTotals} from '@/domain/monitoringAnalytics';
import {Card,Select,Button} from '@/components/ui';
import {LineChart,Line,XAxis,YAxis,Tooltip,Legend,ResponsiveContainer} from 'recharts';
import {buildCsv,downloadBlob} from '@/utils/csv';
import {buildExcelReport} from '@/services/reporting/exportExcel';
import {exportToPdf} from '@/services/reporting/exportPdf';
import {useMonitoringLogs} from './useMonitoringLogs';
import {useApp} from '@/app/providers/AppContext';
export function MonitoringAnalyticsPanel({range,areaFilter='',initialArea=''}:{range:{start:string;end:string};areaFilter?:string;initialArea?:string}){
 const {logs,error:oldError}=useMonitoringLogs(range.start,range.end),cycles=useLiveQuery(()=>db.plantingCycles.toArray(),[]),harvests=useLiveQuery(()=>db.harvestRecords.toArray(),[]),areas=useLiveQuery(()=>db.areas.toArray(),[]);
 const [area,setArea]=useState(initialArea),[cycle,setCycle]=useState(''),[mode,setMode]=useState('period'),[busy,setBusy]=useState(false);const {notify}=useApp();
 const all=useMemo(()=>monitoringAnalytics(logs??[],cycles??[],harvests??[]),[logs,cycles,harvests]);
 const areaId=areaFilter||area||areas?.find(a=>all.some(r=>r.areaId===a.id))?.id||'',cycleId=cycle&&cycles?.some(c=>c.id===cycle&&c.areaId===areaId)?cycle:'';
 const rows=all.filter(r=>r.areaId===areaId&&(!cycleId||r.cycleId===cycleId)&&(mode==='cycle'&&cycleId?true:r.date>=range.start&&r.date<=range.end));
 const totals=monitoringTotals(rows),label=(id:string|null)=>cycles?.find(c=>c.id===id)?.batchCode??'Tidak terverifikasi';
 const summaryPairs=([['Nutrisi','nutrient'],['pH Up','up'],['pH Down','down']] as const).map(([name,k])=>[name+' (mL)',(totals[k].value??'—')+' • '+totals[k].missing+' belum diukur'] as [string,string]);
 const periodLabel=mode==='cycle'&&cycleId?'Seluruh siklus '+label(cycleId):range.start+' – '+range.end;
 const columns=['Tanggal','Jam WIB','Siklus','pH awal','pH akhir','PPM awal','PPM akhir','Nutrisi mL','Up mL','Down mL','ΔpH','ΔPPM','pH/jam','PPM/jam','Catatan','Kemungkinan faktor'];
 const round=(n:number|null)=>n==null?'':Number(n.toFixed(3));
 const data=rows.map(r=>[r.date,r.time,label(r.cycleId),r.phBefore??'',r.phAfter??'',r.ppmBefore??'',r.ppmAfter??'',r.nutrient??'',r.up??'',r.down??'',round(r.phDelta),round(r.ppmDelta),round(r.phRate),round(r.ppmRate),r.notes,r.hypotheses]);
 const exportReport=async(kind:'csv'|'xlsx'|'pdf')=>{setBusy(true);try{const title='Monitoring meja '+(areas?.find(a=>a.id===areaId)?.code??'');const filename='pagifarm-monitoring-meja.'+kind;if(kind==='csv')downloadBlob(new Blob([buildCsv(columns,data)],{type:'text/csv;charset=utf-8'}),filename);else if(kind==='xlsx')downloadBlob(await buildExcelReport({filename,title,subtitle:periodLabel,sheetName:'Monitoring',columns:columns.map((header,i)=>({header,key:String(i)})),rows:data.map(r=>Object.fromEntries(r.map((v,i)=>[String(i),v]))),summaryPairs}),filename);else await exportToPdf({filename,title,periodLabel,headers:columns,rows:data,landscape:true,summaryItems:summaryPairs.map(([label,value])=>({label,value}))});}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}};
 const chart=rows.map(r=>({...r,label:r.date.slice(5)+' '+r.time}));
 return <Card className="space-y-3"><h2 className="font-semibold text-lg">Analisis nutrisi dan kualitas larutan per meja</h2><div className="grid gap-2 sm:grid-cols-3"><Select label="Meja" value={areaId} disabled={!!areaFilter} onChange={e=>{setArea(e.target.value);setCycle('');}} options={[{value:'',label:'Pilih meja'},...(areas??[]).map(a=>({value:a.id,label:a.code}))]}/><Select label="Siklus tanam" value={cycleId} onChange={e=>{setCycle(e.target.value);if(!e.target.value)setMode('period');}} options={[{value:'',label:'Semua siklus / belum terverifikasi'},...(cycles??[]).filter(c=>c.areaId===areaId).map(c=>({value:c.id,label:c.batchCode}))]}/><Select label="Cakupan" value={mode} onChange={e=>setMode(e.target.value)} options={[{value:'period',label:'Periode laporan'},...(cycleId?[{value:'cycle',label:'Seluruh siklus'}]:[])]}/></div><p className="text-sm text-ink-secondary">{periodLabel} · {rows.length} catatan. Siklus hanya diisi bila pasti milik satu siklus tanam.</p><div className="grid gap-2 sm:grid-cols-3">{summaryPairs.map(([name,value])=><div key={name} className="rounded border border-line p-3"><div className="text-sm">{name}</div><div className="font-semibold">{value}</div></div>)}</div>
 {rows.length>0&&(['ph','ppm'] as const).map(metric=><div key={metric}><h3 className="font-medium">{metric==='ph'?'pH':'PPM'} sebelum dan sesudah tindakan</h3><div className="h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart}><XAxis dataKey="label" minTickGap={20}/><YAxis domain={['auto','auto']}/><Tooltip/><Legend/><Line dataKey={metric+'Before'} name="Sebelum" stroke="#106e63" connectNulls={false}/><Line dataKey={metric+'After'} name="Sesudah" stroke="#b45309" connectNulls={false}/></LineChart></ResponsiveContainer></div></div>)}
 <p className="text-xs text-ink-secondary">Δ menunjukkan perubahan saat tindakan, bukan laju. Perubahan per jam hanya antara pembacaan sesudah inspeksi sebelumnya dan sebelum inspeksi berikutnya pada siklus yang sama dengan jam tercatat. Faktor penyebab adalah hipotesis, bukan diagnosis.</p>
 <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr>{columns.map(c=><th key={c} className="text-left p-2 whitespace-nowrap">{c}</th>)}</tr></thead><tbody>{data.map((r,i)=><tr key={rows[i].id} className="border-t border-line">{r.map((v,j)=><td key={j} className="p-2">{v===''?'—':v}</td>)}</tr>)}</tbody></table></div>
 {!rows.length&&<p>Belum ada data untuk pilihan ini.</p>}<div className="flex flex-wrap gap-2">{(['csv','xlsx','pdf'] as const).map(k=><Button key={k} variant="outline" disabled={busy||!rows.length} onClick={()=>void exportReport(k)}>{k.toUpperCase()}</Button>)}</div></Card>;
}
