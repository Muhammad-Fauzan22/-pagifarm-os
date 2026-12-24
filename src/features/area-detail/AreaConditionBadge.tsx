import {Badge} from '@/components/ui';
import {CONDITIONS,type AreaCondition} from '@/domain/areaCondition';

export const ConditionBadge=({value}:{value:AreaCondition})=><Badge tone={CONDITIONS[value.key].tone}>{CONDITIONS[value.key].label}</Badge>;
/** Keadaan meja beserta semua alasannya, dari yang terpenting. */
export function ConditionDetail({value}:{value:AreaCondition}){
 const danger=CONDITIONS[value.key].tone==='danger';
 return <section aria-label="Keadaan meja" className={'rounded-input border p-3 '+(danger?'border-red-200 bg-red-50':'border-line bg-canvas')}>
  <ConditionBadge value={value}/>
  {value.reasons.length===1?<p className="mt-1.5 text-sm text-ink">{value.reasons[0]}.</p>:<ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm text-ink">{value.reasons.map(r=><li key={r}>{r}</li>)}</ul>}
 </section>;
}
