import { Eye, Pencil } from 'lucide-react';
const base='inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-input hover:bg-forest-surface focus-visible:outline focus-visible:outline-forest';
export function RowActionButton({onClick,editable=true,label}:{onClick:()=>void;editable?:boolean;label:string}){
 const Icon=editable?Pencil:Eye;
 return <button type="button" onClick={onClick} title={editable?'Edit':'Lihat detail'} aria-label={(editable?'Edit ':'Detail ')+label} className={base+' text-forest'}><Icon className="w-4 h-4"/></button>;
}
