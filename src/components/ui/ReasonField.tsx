import {Textarea} from '@/components/ui';
import {EDIT_REASONS} from './reasons';

/** Alasan audit. Pilihan cepat cukup sekali ketuk, teks bebas tetap tersedia. */
export function ReasonField({label,value,onChange,options=EDIT_REASONS,disabled}:{label:string;value:string;onChange:(v:string)=>void;options?:string[];disabled?:boolean}){
 return <div className="space-y-2">
  <Textarea label={label} required minLength={5} maxLength={500} rows={2} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}/>
  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Alasan cepat">{options.map(o=><button key={o} type="button" disabled={disabled} aria-pressed={value===o} onClick={()=>onChange(o)} className={'rounded-full border px-3 py-1.5 text-xs font-medium '+(value===o?'bg-forest text-on-brand border-forest':'bg-surface text-ink-secondary border-line hover:bg-canvas')}>{o}</button>)}</div>
 </div>;
}
