import {Link} from 'react-router-dom';
import {AlertCircle} from 'lucide-react';
/** Penjelasan saat pilihan masih kosong karena data induknya belum diisi, dengan tautan ke tempat mengisinya. */
export function MissingData({text,to,label,onClick}:{text:string;to?:string;label?:string;onClick?:()=>void}){
 const look='inline-flex min-h-[32px] items-center font-semibold underline';
 return <div role="status" className="flex items-start gap-2.5 rounded-input border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-status-warning">
  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0"/><span className="flex flex-wrap items-center gap-x-2"><span>{text}</span>{label&&(to?<Link className={look} to={to}>{label}</Link>:onClick&&<button type="button" className={look} onClick={onClick}>{label}</button>)}</span></div>;
}
