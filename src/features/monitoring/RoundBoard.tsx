import {CheckCircle2} from 'lucide-react';
import {CONDITIONS,type AreaCondition} from '@/domain/areaCondition';
import {monitoringRound,roundAreas} from '@/domain/monitoringRound';
import {monitoringReadings} from '@/domain/monitoringMeasurements';
import {waterNumber} from '@/domain/waterLimits';
import type {GrowingArea,MonitoringLog,PlantingCycle} from '@/types/entities';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {Button,Card} from '@/components/ui';
import {SharedTable} from '@/components/ui/SharedTable';
import {ConditionBadge} from '@/features/area-detail/AreaConditionBadge';

type Row={area:GrowingArea;crops:string;condition?:AreaCondition;done:boolean;ph:number|null;ppm:number|null;when:string};
/** Satu baris untuk tiap meja yang ada tanamannya. Meja yang belum dicatat tampil lebih dulu, menurut urutan kode. */
export function RoundBoard({areas,cycles,logs,waiting,conditions,shift,onRecord,mayRecord}:{areas:GrowingArea[];cycles:PlantingCycle[];logs:MonitoringLog[];waiting:Pick<MonitoringLog,'areaId'|'inspectionDate'|'shift'>[];conditions:Map<string,AreaCondition>;shift:'PAGI'|'SORE';onRecord:(id:string)=>void;mayRecord:boolean}){
 const today=getJakartaToday(),used=areas.filter(a=>a.occupiedHoles>0),all=[...logs,...waiting],round=monitoringRound(used,all,today,shift,''),done=new Set(all.filter(l=>l.inspectionDate===today&&l.shift===shift).map(l=>l.areaId));
 const rows:Row[]=roundAreas(used).map(area=>{const condition=conditions.get(area.id),log=condition?.last,r=log&&monitoringReadings(log);
  return {area,condition,done:done.has(area.id),ph:r?r.phAfter??r.phBefore??r.legacyPh:null,ppm:r?r.ppmAfter??r.ppmBefore??r.legacyPpm:null,crops:[...new Set(cycles.filter(c=>c.areaId===area.id&&!c.isArchived&&!['SELESAI','GAGAL'].includes(c.status)).map(c=>c.varietyNameSnapshot))].join(', '),when:log?formatDateShort(log.inspectionDate)+(log.shift==='PAGI'?' pagi':log.shift==='SORE'?' sore':''):'Belum pernah'};}).sort((a,b)=>Number(a.done)-Number(b.done));
 const word=shift==='PAGI'?'pagi':'sore',show=(v:number|null,m:'ph'|'ppm')=>v===null?'—':waterNumber(v,m),act=(r:Row)=>r.done?<span className="inline-flex items-center gap-1 text-xs font-medium text-status-success"><CheckCircle2 className="h-4 w-4"/> Sudah {word} ini</span>:mayRecord?<Button size="sm" onClick={()=>onRecord(r.area.id)}>Catat {r.area.code}</Button>:'Belum';
 return <Card padding="none" className="overflow-x-auto">
  <div className="sticky left-0 space-y-2 p-4"><p className="text-sm text-ink"><strong>{round.done} dari {round.total} meja</strong> sudah dicatat {word} ini.</p>
   <div role="progressbar" aria-label="Kemajuan pencatatan" aria-valuemin={0} aria-valuemax={round.total} aria-valuenow={round.done} className="h-2 overflow-hidden rounded-full bg-canvas"><div className="h-full bg-status-success" style={{width:(round.total?round.done/round.total*100:0)+'%'}}/></div>
   {mayRecord&&round.next&&<Button className="w-full min-h-[48px] sm:w-auto" onClick={()=>onRecord(round.next!.id)}>{round.done?'Lanjut catat':'Mulai catat'} {round.next.code}</Button>}</div>
  <SharedTable name="Putaran meja" rows={rows} id={r=>r.area.id} label={r=>'Meja '+r.area.code} open={mayRecord?r=>onRecord(r.area.id):undefined} openOnDouble editable={()=>false}>{tools=><>
   {tools.cards(r=>({title:r.area.code+(r.crops?' · '+r.crops:''),detail:`pH ${show(r.ph,'ph')} · PPM ${show(r.ppm,'ppm')} · ${r.when}${r.condition&&CONDITIONS[r.condition.key].tone!=='success'&&r.condition.key!=='belum_dicatat'?' · '+r.condition.reasons[0]:''}`,badges:r.condition&&<ConditionBadge value={r.condition}/>,action:act(r)}))}
   <table className="w-full text-sm"><thead className="border-b border-line bg-canvas text-xs text-ink-secondary"><tr>{tools.head}{['Meja',shift==='PAGI'?'Pagi ini':'Sore ini','Tanaman','Keadaan','Alasan','pH','PPM','Terakhir dicatat'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(r=><tr key={r.area.id} {...tools.rowProps(r)}>{tools.cell(r)}<td className="px-4 py-2.5 font-semibold">{r.area.code}</td><td className="whitespace-nowrap px-4 py-2.5">{act(r)}</td><td className="px-4 py-2.5">{r.crops||'—'}</td><td className="px-4 py-2.5">{r.condition&&<ConditionBadge value={r.condition}/>}</td><td className="px-4 py-2.5 text-xs text-ink-secondary">{r.condition?.reasons[0]}</td><td className="px-4 py-2.5 tabular-nums">{show(r.ph,'ph')}</td><td className="px-4 py-2.5 tabular-nums">{show(r.ppm,'ppm')}</td><td className="whitespace-nowrap px-4 py-2.5">{r.when}</td>{tools.menuCell(r)}</tr>)}</tbody></table>
  </>}</SharedTable>
 </Card>;
}
