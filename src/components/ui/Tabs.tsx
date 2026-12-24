import {useEffect,useRef,type ReactNode} from 'react';

/** Pilihan bagian halaman. Di HP satu baris yang bisa digeser, dan pilihan yang aktif selalu terlihat. */
export function Tabs<K extends string>({label,value,options,onChange,children}:{label:string;value:K;options:readonly {k:K;l:ReactNode}[];onChange:(key:K)=>void;children?:ReactNode}){
 const box=useRef<HTMLDivElement>(null);
 useEffect(()=>{const el=box.current,on=el?.querySelector<HTMLElement>('[aria-pressed="true"]');if(el&&on&&el.scrollWidth>el.clientWidth)el.scrollLeft=on.offsetLeft-el.offsetLeft-(el.clientWidth-on.offsetWidth)/2;},[value]);
 return <div ref={box} role="group" aria-label={label} className="pf-tabs flex flex-wrap gap-1.5">{options.map(t=><button key={t.k} type="button" aria-pressed={value===t.k} onClick={()=>onChange(t.k)} className={'rounded-input border px-3 min-h-[36px] text-sm font-medium '+(value===t.k?'bg-forest text-on-brand border-forest':'bg-surface text-ink-secondary border-line hover:bg-canvas')}>{t.l}</button>)}{children}</div>;
}
