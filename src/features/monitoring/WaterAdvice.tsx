import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {SOP_CASES,lastHandled,outsideCases,readSop} from '@/domain/waterSop';
import {RESEARCH_SOP} from '@/domain/researchLimits';
import type {WaterStandard} from '@/domain/waterLimits';
import type {MonitoringLog} from '@/types/entities';

/** Apa yang perlu dilakukan saat angka di luar batas: langkah milik kebun, lalu catatan terakhir di meja yang sama. */
export function WaterAdvice({areaId,ph,ppm,limits,logs}:{areaId:string;ph:number|null;ppm:number|null;limits:WaterStandard;logs:MonitoringLog[]}){
 const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]),cases=outsideCases(ph,ppm,limits);
 if(!cases.length)return null;const sop=readSop(settings?.pageGuides);
 return <section aria-label="Yang perlu dilakukan" className="space-y-2 rounded-input border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
  {cases.map(k=>{const past=lastHandled(logs,areaId,k,limits);return <div key={k}>
   <p className="font-semibold">{SOP_CASES.find(c=>c[0]===k)![1]}</p>
   <p className="whitespace-pre-line [overflow-wrap:anywhere]">{sop[k]||RESEARCH_SOP[k]}</p>
   {!sop[k]&&<p className="mt-0.5 text-xs">Langkah sementara dari riset. Bila ragu, tanyakan ke penanggung jawab kebun.</p>}
   {past&&<p className="mt-0.5 text-xs">{past}</p>}
  </div>;})}
 </section>;
}
