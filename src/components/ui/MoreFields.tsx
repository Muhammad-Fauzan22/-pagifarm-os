import {useState,type ReactNode} from 'react';

/** Isian yang jarang diubah. Terbuka sendiri bila ada isiannya yang ditolak, supaya pesan salahnya terlihat. */
export function MoreFields({title='Isian tambahan',summary,open:initial=false,children}:{title?:string;summary:ReactNode;open?:boolean;children:ReactNode}){
 const [open,setOpen]=useState(initial);
 return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)} onInvalidCapture={()=>setOpen(true)} className="rounded-input border border-line p-3">
  <summary className="cursor-pointer min-h-[32px] text-sm font-medium text-ink">{title}{!open&&<span className="block text-xs font-normal text-ink-secondary">{summary}</span>}</summary>
  <div className="mt-3 space-y-3">{children}</div>
 </details>;
}
