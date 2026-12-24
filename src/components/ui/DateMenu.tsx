import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {ArrowUpRight,CalendarDays,ChevronDown} from 'lucide-react';
import {Link} from 'react-router-dom';
import {datePresets,isAllDates,isValidDateRange,monthToDate,rangeFromUrl,rangeLabel,withRange,type DateRange} from '@/domain/dateRange';
import {useCanVisit} from '@/app/router/useVisit';
import {Button,Input} from './index';

/** Pilihan tanggal kecil yang menempel di satu grafik atau tabel. */
export function DateMenu({name,value,onChange,all=true,future=false}:{name:string;value:DateRange;onChange:(range:DateRange)=>void;all?:boolean;future?:boolean}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(value),[error,setError]=useState('');
 const button=useRef<HTMLButtonElement>(null),box=useRef<HTMLDivElement>(null);
 const presets=datePresets(undefined,future).filter(p=>all||!isAllDates(p.range)),same=(r:DateRange)=>r.start===value.start&&r.end===value.end,current=presets.find(p=>same(p.range));
 const close=(refocus=true)=>{setOpen(false);if(refocus)button.current?.focus({preventScroll:true});};
 const pick=(range:DateRange)=>{onChange(range);close();};
 useLayoutEffect(()=>{
  if(!open||!box.current||!button.current)return;const b=button.current.getBoundingClientRect(),r=box.current.getBoundingClientRect();
  box.current.style.left=Math.max(8,Math.min(b.left,window.innerWidth-r.width-8))+'px';
  box.current.style.top=Math.max(8,b.bottom+4+r.height>window.innerHeight-8?b.top-r.height-4:b.bottom+4)+'px';
  box.current.querySelector<HTMLElement>('button')?.focus({preventScroll:true});
 },[open]);
 useEffect(()=>{
  if(!open)return;const outside=(e:Event)=>{if(e.target instanceof Node&&!box.current?.contains(e.target)&&!button.current?.contains(e.target))setOpen(false);};
  document.addEventListener('pointerdown',outside,true);return()=>document.removeEventListener('pointerdown',outside,true);
 },[open]);
 return <>
  <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={'Tanggal '+name+': '+(current?.label??rangeLabel(value))} onClick={()=>{setDraft(isAllDates(value)?monthToDate():value);setError('');setOpen(o=>!o);}}
   className="inline-flex shrink-0 items-center gap-1.5 rounded-input border border-line bg-surface px-2.5 min-h-[40px] sm:min-h-[32px] text-xs font-medium text-ink whitespace-nowrap hover:bg-forest-surface"><CalendarDays size={14} className="text-forest"/>{current?.label??rangeLabel(value)}<ChevronDown size={14}/></button>
  {open&&createPortal(<div ref={box} role="dialog" aria-label={'Pilih tanggal '+name} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close();}}} className="fixed z-[60] w-72 max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-y-auto rounded-card border border-line bg-surface p-3 shadow-xl space-y-3" style={{left:8,top:8}}>
   <div className="grid grid-cols-2 gap-1.5">{presets.map(p=><button key={p.label} type="button" aria-pressed={same(p.range)} onClick={()=>pick(p.range)} className={'rounded-input border px-2 min-h-[40px] sm:min-h-[32px] text-xs font-medium '+(same(p.range)?'bg-forest text-on-brand border-forest':'border-line text-ink hover:bg-canvas')}>{p.label}</button>)}</div>
   <form className="space-y-2 border-t border-line pt-3" onSubmit={e=>{e.preventDefault();if(!isValidDateRange(draft)){setError('Tanggal awal harus sebelum atau sama dengan tanggal akhir.');return;}pick(draft);}}>
    <Input label="Dari tanggal" type="date" value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})} required/>
    <Input label="Sampai tanggal" type="date" value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})} required/>
    {error&&<p role="alert" className="text-xs text-status-danger">{error}</p>}
    <Button type="submit" className="w-full">Terapkan</Button>
   </form>
  </div>,document.body)}
 </>;
}

/** Grafik atau ringkasan dengan tanggalnya sendiri. Isi dihitung ulang hanya untuk bagian ini. */
export function Dated({title,desc,to,initial,all,level=2,className='',children}:{title:string;desc?:ReactNode;to?:string;initial?:DateRange;all?:boolean;level?:2|3;className?:string;children:(range:DateRange)=>ReactNode}){
 const [range,setRange]=useState(()=>rangeFromUrl()??initial??monthToDate()),allowed=useCanVisit(),Title=level===2?'h2':'h3';
 return <div className={className}>
  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
   <div className="min-w-0"><Title className="text-base font-semibold text-ink">{to&&allowed(to)?<Link to={withRange(to,range)} className="hover:underline">{title} <ArrowUpRight aria-hidden className="inline h-4 w-4 text-forest"/></Link>:title}</Title>{desc&&<p className="text-xs text-ink-muted">{desc}</p>}</div>
   <DateMenu name={title} value={range} onChange={setRange} all={all}/>
  </div>
  {children(range)}
 </div>;
}
