import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import type { monitoringPhaseDailyTrend } from '@/domain/monitoringMeasurements';

export function WaterQualityTrend({ data }: { data: ReturnType<typeof monitoringPhaseDailyTrend> }) {
  const has = data.some(d => [d.phBefore,d.phAfter,d.ppmBefore,d.ppmAfter,d.legacyPh,d.legacyPpm].some(v=>v!==null));
  if (!has) return <div className="h-full flex items-center justify-center text-sm text-ink-muted">Belum ada pengukuran pada periode ini.</div>;
  const line = (key: 'phBefore'|'phAfter'|'ppmBefore'|'ppmAfter'|'legacyPh'|'legacyPpm', name: string, color: string, axis: string, dash?: string) =>
    data.some(d=>d[key]!==null) ? <Line key={key} yAxisId={axis} dataKey={key} name={name} stroke={color} strokeDasharray={dash} strokeWidth={2} dot={{r:2}} connectNulls={false} isAnimationActive={false}/> : null;
  return <ResponsiveContainer width="100%" height="100%">
    <LineChart data={data} margin={{ top:8, right:8, left:-12, bottom:4 }}>
      <CartesianGrid strokeDasharray="3 3" opacity={.25}/>
      <XAxis dataKey="date" tick={{fontSize:10}}/>
      <YAxis yAxisId="ph" domain={[0,14]} tick={{fontSize:10}}/>
      <YAxis yAxisId="ppm" orientation="right" domain={[0,'auto']} tick={{fontSize:10}}/>
      <Tooltip/><Legend wrapperStyle={{fontSize:11}}/>
      {line('phBefore','pH sebelum','#0284c7','ph','5 3')}
      {line('phAfter','pH sesudah','#0369a1','ph')}
      {line('ppmBefore','PPM sebelum','#16a34a','ppm','5 3')}
      {line('ppmAfter','PPM sesudah','#166534','ppm')}
      {line('legacyPh','pH lama (fase tidak tercatat)','#7c3aed','ph','2 3')}
      {line('legacyPpm','PPM lama (fase tidak tercatat)','#b45309','ppm','2 3')}
    </LineChart>
  </ResponsiveContainer>;
}
