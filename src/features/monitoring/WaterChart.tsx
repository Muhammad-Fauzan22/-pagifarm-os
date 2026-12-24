import {CartesianGrid,Legend,Line,LineChart,ReferenceArea,ReferenceDot,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {formatDateShort,getJakartaToday,addCalendarDays} from '@/utils/format';
import {FRESH_DAYS,limitState,limitsText,waterNumber,type Limits,type Metric} from '@/domain/waterLimits';
import type {MonitoringAnalyticRow} from '@/domain/monitoringAnalytics';

const STATE={aman:'di dalam batas aman',rendah:'di bawah batas aman',tinggi:'di atas batas aman'};
/** Grafik satu meja: pita hijau adalah batas aman, titik besar adalah pembacaan terakhir. */
export function WaterChart({rows,metric,limits,latestId}:{rows:MonitoringAnalyticRow[];metric:Metric;limits:Limits;latestId?:string}){
 const before=metric==='ph'?'phBefore':'ppmBefore',after=metric==='ph'?'phAfter':'ppmAfter',name=metric==='ph'?'pH':'PPM',show=(v:number)=>waterNumber(v,metric);
 const data=rows.map((r,i)=>({i,when:formatDateShort(r.date)+(r.time?' '+r.time.slice(0,5).replace(':','.'):''),day:formatDateShort(r.date).replace(/ \d{4}$/,''),before:r[before],after:r[after]}));
 const at=data.reduce((last,d)=>d.after!=null||d.before!=null?d.i:last,-1);
 if(at<0)return <p className="py-8 text-center text-sm text-ink-muted">Belum ada catatan {name} pada tanggal ini.</p>;
 const value=(data[at].after??data[at].before)!,row=rows[at],fresh=row.id===latestId&&row.date>=addCalendarDays(getJakartaToday(),-FRESH_DAYS);
 const state=limitState(value,limits),bad=state==='rendah'||state==='tinggi',color=bad?'var(--pf-chart-bad)':'var(--pf-chart-main)',band=limitsText(limits,metric);
 const all=[...data.flatMap(d=>[d.before,d.after]),limits.min,limits.max].filter((v):v is number=>v!=null),lo=Math.min(...all),hi=Math.max(...all),pad=Math.max((hi-lo)*.15,metric==='ph'?.3:50),step=metric==='ph'?.5:100;
 const domain:[number,number]=[Math.max(0,Math.floor((lo-pad)/step)*step),Math.ceil((hi+pad)/step)*step];
 return <div className="space-y-2">
  <p className="text-sm text-ink"><strong style={{color}} className="font-semibold tabular-nums">{fresh?'Sekarang':'Terakhir'} {show(value)}</strong>{state?', '+STATE[state]:''} <span className="text-ink-secondary">({data[at].when})</span></p>
  <div className="h-56" role="img" aria-label={`Grafik ${name}. ${fresh?'Sekarang':'Terakhir'} ${show(value)}${band?`, batas aman ${band}`:''}.`}><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{top:16,right:72,left:-12,bottom:0}}>
   <CartesianGrid vertical={false} stroke="var(--pf-chart-grid)"/>
   {band&&<ReferenceArea y1={limits.min??domain[0]} y2={limits.max??domain[1]} fill="#3D9B65" fillOpacity={.16} stroke="none"/>}
   {limits.min!==null&&<ReferenceLine y={limits.min} stroke="#3D9B65" strokeDasharray="4 3"/>}
   {limits.max!==null&&<ReferenceLine y={limits.max} stroke="#3D9B65" strokeDasharray="4 3"/>}
   <XAxis dataKey="i" tickFormatter={i=>data[i]?.day??''} minTickGap={24} tick={{fontSize:12,fill:'var(--pf-chart-text)'}}/><YAxis domain={domain} allowDataOverflow tickFormatter={v=>show(Number(v))} tick={{fontSize:12,fill:'var(--pf-chart-text)'}}/>
   <Tooltip labelFormatter={i=>data[Number(i)]?.when??''} formatter={v=>show(Number(v))}/><Legend wrapperStyle={{fontSize:12}}/>
   <Line dataKey="before" name="Sebelum ditambah" stroke="var(--pf-chart-warn)" strokeWidth={2} strokeDasharray="5 3" dot={{r:2}} connectNulls={false} isAnimationActive={false}/><Line dataKey="after" name="Sesudah ditambah" stroke="var(--pf-chart-main)" strokeWidth={2} dot={{r:2}} connectNulls={false} isAnimationActive={false}/>
   <ReferenceDot x={at} y={value} r={7} fill={color} stroke="var(--pf-surface)" strokeWidth={2} label={{value:fresh?'Sekarang':'Terakhir',position:'right',fontSize:12,fontWeight:600,fill:color}}/>
  </LineChart></ResponsiveContainer></div>
  {band&&<p className="text-xs text-ink-secondary">Pita hijau adalah batas aman {name}, {band}.</p>}
 </div>;
}
