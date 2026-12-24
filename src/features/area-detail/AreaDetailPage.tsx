import {useLiveQuery} from 'dexie-react-hooks';
import {useNavigate,useParams} from 'react-router-dom';
import {Activity,AlertTriangle,Scissors} from 'lucide-react';
import { cropsWithLimits } from '@/repositories/cropLimits';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {Badge,Button,Card,LoadingState,PageHeader} from '@/components/ui';
import {serverReady} from '@/app/serverReady';
import {FRESH_DAYS,cropsOnArea,lastReading,sharedLimits} from '@/domain/waterLimits';
import {areaConditions} from '@/domain/areaCondition';
import {cycleFlow} from '@/domain/cropFlow';
import {WaterAdvice} from '@/features/monitoring/WaterAdvice';
import {FlowSteps} from '@/features/planting/CropFlow';
import {ConditionDetail} from './AreaConditionBadge';
import {agoText,diffCalendarDays,getJakartaToday,formatDateShort,formatNumber} from '@/utils/format';

/** Halaman yang terbuka saat kode QR di meja dipindai. */
export function AreaDetailPage(){
 const {id=''}=useParams(),{can}=useApp(),navigate=useNavigate();
 const data=useLiveQuery(async()=>{const [crops,area,cycles,logs,incidents,harvests]=await Promise.all([cropsWithLimits(),db.areas.get(id),db.plantingCycles.toArray(),db.monitoringLogs.toArray(),db.incidents.toArray(),db.harvestRecords.toArray()]),today=getJakartaToday(),here=logs.filter(l=>l.areaId===id),reading=serverReady?lastReading(here,id,today):null;
  return {condition:area?areaConditions({areas:[area],cycles,logs:here,incidents,crops:serverReady?crops:undefined},today).get(area.id):undefined,harvests,here,limits:sharedLimits(cropsOnArea(id,cycles,crops)),reading:reading&&diffCalendarDays(reading.log.inspectionDate,today)<=FRESH_DAYS?reading:null,area,cycles:cycles.filter(c=>c.areaId===id&&!c.isArchived&&!['SELESAI','GAGAL'].includes(c.status)),problems:incidents.filter(i=>i.areaId===id&&i.status!=='SELESAI'),
   logs:logs.filter(l=>l.areaId===id).sort((a,b)=>(b.inspectionDate+b.inspectionTime).localeCompare(a.inspectionDate+a.inspectionTime)).slice(0,3)};},[id]);
 if(!data)return <LoadingState/>;
 const {area,cycles,problems,logs,condition,harvests,here,limits,reading}=data;
 if(!area||area.isArchived)return <Card className="space-y-3"><h1 className="font-semibold">Meja tidak ditemukan</h1><p className="text-sm text-ink-secondary">Label ini milik meja yang sudah dihapus atau diganti. Cetak ulang labelnya dari menu Data Kebun.</p><Button onClick={()=>navigate('/')}>Buka Beranda</Button></Card>;
 const go=(path:string)=>()=>navigate(path+'?action=new&area='+encodeURIComponent(area.id)),show=(n?:number|null)=>n==null?'—':formatNumber(n);
 return <div className="space-y-4 max-w-xl">
  <PageHeader title={'Meja '+area.code} subtitle={area.name===area.code?undefined:area.name}/>
  {condition&&<ConditionDetail value={condition}/>}
  {reading&&<WaterAdvice areaId={area.id} ph={reading.ph} ppm={reading.ppm} limits={limits} logs={here}/>}
  <div className="grid gap-2">
   {can('monitoring.record')&&<Button className="w-full min-h-[52px]" disabled={area.verificationStatus==='provisional'} onClick={go('/monitoring')}><Activity className="w-5 h-5"/> Catat monitoring</Button>}
   {can('harvest.record')&&cycles.length>0&&<Button variant="outline" className="w-full min-h-[52px]" onClick={go('/realisasi-panen')}><Scissors className="w-5 h-5"/> Catat panen</Button>}
   {can('incidents.view')&&<Button variant="outline" className="w-full min-h-[52px]" onClick={go('/temuan')}><AlertTriangle className="w-5 h-5"/> Laporkan temuan</Button>}
  </div>
  <Card><h2 className="mb-2 font-semibold">Tanaman di meja ini</h2>{cycles.length?<ul className="divide-y divide-line text-sm">{cycles.map(c=><li key={c.id} className="py-2"><strong>{c.varietyNameSnapshot}</strong><span className="block text-xs text-ink-secondary">{c.batchCode} · perkiraan panen {c.originalEstimatedHarvestDate?formatDateShort(c.originalEstimatedHarvestDate):'belum ada'}</span><div className="mt-2"><FlowSteps flow={cycleFlow(c,harvests,getJakartaToday())}/></div></li>)}</ul>:<p className="text-sm text-ink-secondary">Sedang kosong.</p>}</Card>
  {can('monitoring.record')&&<Card><h2 className="mb-2 font-semibold">Monitoring terakhir</h2>{logs.length?<ul className="divide-y divide-line text-sm">{logs.map(l=><li key={l.id} className="flex justify-between gap-3 py-2"><span>{formatDateShort(l.inspectionDate)}{l.shift!=='TIDAK_TERCATAT'&&' · '+(l.shift==='PAGI'?'pagi':'sore')}</span><span className="tabular-nums">pH {show(l.phAfter??l.phBefore??l.ph)} · PPM {show(l.ppmAfter??l.ppmBefore??l.ppm)}</span></li>)}</ul>:<p className="text-sm text-ink-secondary">Belum pernah dicatat.</p>}</Card>}
  {can('incidents.view')&&problems.length>0&&<Card><h2 className="mb-2 font-semibold">Masalah yang belum selesai</h2><ul className="space-y-2 text-sm">{problems.map(p=><li key={p.id} className="flex items-start justify-between gap-2"><span>{p.title}<span className="block text-xs text-ink-secondary">Diperbarui {agoText(p.updatedAt||p.detectedAt)}</span></span><Badge tone={p.riskLevel==='TINGGI'?'danger':'warning'}>{p.riskLevel==='TINGGI'?'Tinggi':p.riskLevel==='SEDANG'?'Sedang':'Rendah'}</Badge></li>)}</ul></Card>}
 </div>;
}
export default AreaDetailPage;
