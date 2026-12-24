import {formatDateShort,formatNumber} from '@/utils/format';
import {MoreFields} from '@/components/ui/MoreFields';
import {useLocation} from 'react-router-dom';
import {limitsText} from '@/domain/waterLimits';
import {useMemo,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import { cropsWithLimits } from '@/repositories/cropLimits';
import {db} from '@/repositories/local/db';
import {monitoringAnalytics,monitoringTotals} from '@/domain/monitoringAnalytics';
import {Card,Select,Button} from '@/components/ui';
import {SafeLimits} from './SafeLimits';
import {WaterChart} from './WaterChart';
import {WaterSopEditor} from './WaterSopEditor';
import {serverReady} from '@/app/serverReady';
import {cropsOnArea,sharedLimits} from '@/domain/waterLimits';
import {buildCsv,downloadBlob} from '@/utils/csv';
import {buildExcelReport} from '@/services/reporting/exportExcel';
import {exportToPdf} from '@/services/reporting/exportPdf';
import {useApp} from '@/app/providers/AppContext';
import {SharedTable} from '@/components/ui/SharedTable';
import {Dated} from '@/components/ui/DateMenu';
import {ALL_DATES,inDateRange,monthToDate,rangeLabel,type DateRange} from '@/domain/dateRange';
const koma=(v:unknown)=>v===''||v==null?'—':Number(v).toLocaleString('id-ID',{maximumFractionDigits:2});
export function MonitoringAnalyticsPanel({areaFilter='',initialArea=''}:{areaFilter?:string;initialArea?:string}){
 const logs=useLiveQuery(()=>db.monitoringLogs.toArray(),[]),cycles=useLiveQuery(()=>db.plantingCycles.toArray(),[]),harvests=useLiveQuery(()=>db.harvestRecords.toArray(),[]),areas=useLiveQuery(()=>db.areas.toArray(),[]),crops=useLiveQuery(()=>cropsWithLimits(),[]);
 const [area,setArea]=useState(initialArea),[cycle,setCycle]=useState(''),[range,setRange]=useState<DateRange>(()=>monthToDate()),[busy,setBusy]=useState(false);const {notify}=useApp();
 const all=useMemo(()=>monitoringAnalytics(logs??[],cycles??[],harvests??[]),[logs,cycles,harvests]);
 const areaId=areaFilter||area||areas?.find(a=>all.some(r=>r.areaId===a.id))?.id||'',cycleId=cycle&&cycles?.some(c=>c.id===cycle&&c.areaId===areaId)?cycle:'';
 const rowsIn=(range:DateRange)=>all.filter(r=>r.areaId===areaId&&(!cycleId||r.cycleId===cycleId)&&inDateRange(r.date,range)),rows=rowsIn(range);
 const growing=cropsOnArea(areaId,cycles??[],crops??[],cycleId||undefined),limits=sharedLimits(growing);
 const latestId=all.filter(r=>r.areaId===areaId&&(r.phAfter??r.phBefore??r.ppmAfter??r.ppmBefore)!=null).at(-1)?.id;
 const {hash}=useLocation(),limitSummary=[['pH',limitsText(limits.ph,'ph')],['PPM',limitsText(limits.ppm,'ppm')]].filter(x=>x[1]).map(x=>x.join(' ')).join(' · ');
 const start=cycleId?ALL_DATES:monthToDate();
 const totals=monitoringTotals(rows),label=(id:string|null)=>cycles?.find(c=>c.id===id)?.batchCode??'Tidak terverifikasi';
 const summaryPairs=([['Nutrisi','nutrient'],['pH Up','up'],['pH Down','down']] as const).map(([name,k])=>[name+' (mL)',(totals[k].value??'—')+' • '+totals[k].missing+' belum diukur'] as [string,string]);
 const periodLabel=(cycleId?'Siklus '+label(cycleId)+' · ':'')+rangeLabel(range);
 const columns=['Tanggal','Jam WIB','Siklus','pH awal','pH akhir','PPM awal','PPM akhir','Nutrisi mL','Up mL','Down mL','Naik/turun pH','Naik/turun PPM','pH/jam','PPM/jam','Catatan','Kemungkinan penyebab'];
 const round=(n:number|null)=>n==null?'':Number(n.toFixed(3));
 const data=rows.map(r=>[r.date,r.time,label(r.cycleId),r.phBefore??'',r.phAfter??'',r.ppmBefore??'',r.ppmAfter??'',r.nutrient??'',r.up??'',r.down??'',round(r.phDelta),round(r.ppmDelta),round(r.phRate),round(r.ppmRate),r.notes,r.hypotheses]);
 const exportReport=async(kind:'csv'|'xlsx'|'pdf')=>{setBusy(true);try{const title='Monitoring meja '+(areas?.find(a=>a.id===areaId)?.code??'');const filename='pagifarm-monitoring-meja.'+kind;if(kind==='csv')downloadBlob(new Blob([buildCsv(columns,data)],{type:'text/csv;charset=utf-8'}),filename);else if(kind==='xlsx')downloadBlob(await buildExcelReport({filename,title,subtitle:periodLabel,sheetName:'Monitoring',columns:columns.map((header,i)=>({header,key:String(i)})),rows:data.map(r=>Object.fromEntries(r.map((v,i)=>[String(i),v]))),summaryPairs}),filename);else await exportToPdf({filename,title,periodLabel,headers:columns,rows:data,landscape:true,summaryItems:summaryPairs.map(([label,value])=>({label,value}))});}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}};
 return <Card className="space-y-3"><h2 className="font-semibold text-lg">Grafik pH dan PPM per meja</h2><div className="grid gap-2 sm:grid-cols-2"><Select label="Meja" value={areaId} disabled={!!areaFilter} onChange={e=>{setArea(e.target.value);setCycle('');}} options={[{value:'',label:'Pilih meja'},...(areas??[]).map(a=>({value:a.id,label:a.code}))]}/><Select label="Penanaman" value={cycleId} onChange={e=>{setCycle(e.target.value);setRange(e.target.value?ALL_DATES:monthToDate());}} options={[{value:'',label:'Semua penanaman'},...(cycles??[]).filter(c=>c.areaId===areaId).map(c=>({value:c.id,label:c.batchCode}))]}/></div><p className="text-sm text-ink-secondary">{periodLabel} · {rows.length} catatan</p>
 <div className="grid gap-4 lg:grid-cols-2">{(['ph','ppm'] as const).map(metric=><Dated key={metric+areaId+cycleId} level={3} title={(metric==='ph'?'pH':'PPM')+' sebelum dan sesudah tindakan'} initial={start}>{period=><WaterChart rows={rowsIn(period)} metric={metric} limits={limits[metric]} latestId={latestId}/>}</Dated>)}</div>
 <div className="grid grid-cols-3 gap-2">{([['Nutrisi','nutrient'],['pH Up','up'],['pH Down','down']] as const).map(([name,k])=><div key={name} className="rounded border border-line p-2 sm:p-3"><div className="text-sm text-ink-secondary">{name}</div><div className="font-semibold tabular-nums">{totals[k].value==null?'—':formatNumber(totals[k].value!)+' mL'}</div>{totals[k].missing>0&&<div className="text-xs text-ink-secondary">{totals[k].missing} belum diukur</div>}</div>)}</div>
 {areaId&&crops&&<MoreFields title="Batas aman dan langkah saat di luar batas" summary={growing.length?limitSummary||'Batas aman belum diisi':'Tidak ada tanaman aktif di meja ini'} open={hash==='#langkah'}><SafeLimits crops={growing}/>{serverReady&&<WaterSopEditor/>}</MoreFields>}
 <p className="text-xs text-ink-secondary">Kolom “Naik/turun” adalah perubahan setelah nutrisi atau pH ditambah. Kolom “per jam” adalah perubahan sejak pemeriksaan sebelumnya. Kemungkinan penyebab hanya perkiraan, periksa lagi di kebun.</p>
 <div className="overflow-x-auto"><SharedTable name="Analisis per meja" period={{value:range,onChange:setRange}} rows={data.map((cells,i)=>({id:rows[i].id,cells})).reverse()} id={r=>r.id} label={r=>r.cells[0]+' '+r.cells[1]} locked={()=>'Tabel ini ringkasan. Ubah angkanya di tabel Monitoring.'}>{tools=><>{tools.cards(r=>({title:formatDateShort(String(r.cells[0]))+' · '+(r.cells[1]||'jam kosong'),detail:<>pH {koma(r.cells[3])} menjadi {koma(r.cells[4])} · PPM {koma(r.cells[5])} menjadi {koma(r.cells[6])}<br/>{r.cells[15]}</>}))}<table className="w-full text-xs"><thead><tr>{tools.head}{columns.map(c=><th key={c} className="text-left p-2 whitespace-nowrap">{c}</th>)}{tools.menuHead}</tr></thead><tbody>{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}{r.cells.map((v,j)=><td key={j} className="p-2">{v===''?'—':v}</td>)}{tools.menuCell(r)}</tr>)}</tbody></table></>}</SharedTable></div>
 {!rows.length&&<p>Belum ada data untuk pilihan ini.</p>}<div className="flex flex-wrap gap-2">{(['csv','xlsx','pdf'] as const).map(k=><Button key={k} variant="outline" disabled={busy||!rows.length} onClick={()=>void exportReport(k)}>{k.toUpperCase()}</Button>)}</div></Card>;
}
