import { Eye, Pencil } from 'lucide-react';
export function RowActionButton({onClick,editable=true,label}:{onClick:()=>void;editable?:boolean;label:string}){
 const Icon=editable?Pencil:Eye;
 return <button type="button" onClick={onClick} aria-label={(editable?'Edit ':'Detail ')+label} className="mt-1 inline-flex gap-1 items-center rounded-input border border-line text-forest bg-surface px-2 py-1 min-h-[28px] text-xs font-medium hover:bg-forest-surface focus-visible:outline focus-visible:outline-forest"><Icon className="w-3.5 h-3.5"/>{editable?'Edit':'Detail'}</button>;
}
