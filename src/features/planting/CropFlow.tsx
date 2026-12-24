import {Link} from 'react-router-dom';
import {Check} from 'lucide-react';
import type {CropFlow,StepState} from '@/domain/cropFlow';
import {Badge,Card} from '@/components/ui';

const DOT:Record<StepState,string>={selesai:'border-forest bg-forest text-on-brand',berjalan:'border-forest bg-surface text-forest ring-2 ring-forest-soft',terlambat:'border-status-danger bg-status-danger text-white',belum:'border-line bg-surface text-ink-muted'},WORD:Record<StepState,string>={selesai:'selesai',berjalan:'sedang berjalan',terlambat:'terlambat',belum:'belum'};
export function FlowSteps({flow}:{flow:CropFlow}){
 return <ol className="grid grid-cols-4" aria-label={'Perjalanan '+flow.code}>{flow.steps.map((s,i)=><li key={s.key} className="relative min-w-0 px-0.5 text-center">
  {i>0&&<span aria-hidden className={'absolute right-1/2 top-3 h-0.5 w-full '+(s.state==='belum'?'bg-line':'bg-forest')}/>}
  <span className={'relative z-[1] mx-auto flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold '+DOT[s.state]}>{s.state==='selesai'?<Check className="h-3.5 w-3.5"/>:i+1}</span>
  <span className="mt-1 block text-xs font-medium text-ink">{s.label}<span className="sr-only">, {WORD[s.state]}</span></span><span className="block text-xs text-ink-secondary [overflow-wrap:anywhere]">{s.text}</span></li>)}</ol>;
}
export function CropFlowBoard({flows,cropName,areaCode,mayPlant,mayHarvest}:{flows:CropFlow[];cropName:(id:string)=>string;areaCode:(id:string)=>string;mayPlant:boolean;mayHarvest:boolean}){
 if(!flows.length)return <Card><p className="text-sm text-ink-secondary">Belum ada tanaman yang sedang berjalan.</p></Card>;
 return <Card padding="none"><ul className="divide-y divide-line">{flows.map(f=><li key={f.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_11rem] lg:items-center">
  <div className="min-w-0"><p className="font-semibold text-ink">{areaCode(f.areaId)} · {cropName(f.cropVarietyId)}</p><p className="text-xs text-ink-secondary">{f.code}</p><p className="mt-1">{f.urgent?<Badge tone="danger">{f.now}</Badge>:<span className="text-sm text-ink">{f.now}</span>}</p></div>
  <FlowSteps flow={f}/>
  {f.next&&(f.next.kind==='tanam'?mayPlant:mayHarvest)?<Link to={f.next.to} className="inline-flex min-h-[44px] items-center justify-center rounded-input border border-line px-3 text-sm font-medium text-forest hover:bg-canvas">{f.next.label}</Link>:<span/>}
 </li>)}</ul></Card>;
}
