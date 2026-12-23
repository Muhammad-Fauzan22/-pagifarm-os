import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Check,X,Pencil} from 'lucide-react';
type Props={preview?:boolean;label:string;value:string|number;children?:ReactNode;editable:boolean;kind?:'text'|'number'|'date';options?:{value:string;label:string}[];required?:boolean;min?:number;max?:number;step?:number;onSave:(value:string)=>Promise<void>};
/** A keyboard-accessible spreadsheet cell. Explicit Enter/check commits; Escape cancels.
 * No auto-commit on blur: a tap elsewhere cannot accidentally change a saved record.
 */
export function InlineEditableCell({preview,label,value,children,editable,kind='text',options,required=true,min,max,step,onSave}:Props){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [saved,setSaved]=useState(false);
 useEffect(()=>{if(saved){const id=setTimeout(()=>setSaved(false),2500);return ()=>clearTimeout(id);}},[saved]);
 const field=useRef<HTMLInputElement|HTMLSelectElement|null>(null);
 const baseline=useRef('');
 const start=()=>{if(!editable||busy)return;setSaved(false);baseline.current=String(value??'');setDraft(baseline.current);setError('');setEditing(true);};
 useEffect(()=>{if(editing){field.current?.focus();if(field.current instanceof HTMLInputElement&&field.current.type==='text')field.current.select();}},[editing]);
 const validation=()=>{if(required&&!draft.trim())return 'Wajib diisi.';if(kind==='number'&&draft.trim()){const n=Number(draft);if(!Number.isFinite(n)||min!=null&&n<min||max!=null&&n>max)return 'Angka di luar batas.';if(step===1&&!Number.isInteger(n))return 'Gunakan bilangan bulat.';}return '';};
 const commit=async()=>{if(busy||!editable)return;const message=validation();if(message){setError(message);return;}if(draft===baseline.current){setEditing(false);return;}if(String(value??'')!==baseline.current){setError('Nilai sudah berubah. Batalkan dan buka kembali.');return;}setBusy(true);setError('');try{await onSave(draft);setEditing(false);setSaved(true);}catch(e){setError('Gagal menyimpan'+(e instanceof Error?' · '+e.message:'.'));}finally{setBusy(false);}};
 const cancel=()=>{if(!busy){setEditing(false);setError('');}};
 if(!editable&&!editing)return <>{children??(String(value)||'—')}</>;
 return <div className="min-w-0" onClick={e=>e.stopPropagation()} onDoubleClick={e=>{e.stopPropagation();if(!editing)start();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape')cancel();}}>
  {editing?<div className="min-w-[130px] space-y-1"><div className="flex flex-wrap items-center gap-1">
   {options?<select ref={node=>{field.current=node;}} aria-label={label} className="min-w-0 max-w-full border border-forest rounded-input text-sm p-1 bg-surface" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void commit();}}}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:<input ref={node=>{field.current=node;}} aria-label={label} aria-invalid={!!error} type={kind} min={min} max={max} step={step} required={required} className="min-w-0 w-full border border-forest rounded-input text-sm p-1 bg-surface" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void commit();}}}/>}
   <button type="button" onClick={()=>void commit()} disabled={busy} aria-label={'Simpan '+label} className="p-1.5 rounded bg-forest text-on-brand disabled:opacity-50"><Check className="w-4 h-4"/></button><button type="button" onClick={cancel} disabled={busy} aria-label={'Batal '+label} className="p-1.5 rounded border border-line"><X className="w-4 h-4"/></button>{busy&&<span role="status" className="text-xs">{preview?'Mengubah pratinjau…':'Menyimpan…'}</span>}
  </div>{(error||validation())&&<p role="alert" className="text-xs text-status-danger">{error||validation()}</p>}</div>:<button type="button" className="w-full text-left group flex items-center gap-1 rounded hover:bg-forest-surface focus-visible:outline focus-visible:outline-forest py-0.5" aria-label={'Ubah sel '+label} title="Klik dua kali untuk edit; tekan Enter atau ikon pensil" onClick={e=>{if(e.detail===0||window.matchMedia('(pointer: coarse)').matches)start();}}><span className="min-w-0 break-words flex-1">{children??(String(value)||'—')}</span><Pencil className="w-3 h-3 text-ink-muted shrink-0" onClick={e=>{e.stopPropagation();start();}}/></button>}
 {saved&&<span role="status" className="text-xs text-forest">{preview?'Pratinjau diubah':'Tersimpan'}</span>}
 </div>;
}
