import React,{useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Check,X} from 'lucide-react';
import {IntegerInput} from './IntegerInput';
import {isIntegerField} from '@/domain/integerText';
import {CELL_MOVE,CELL_SAVED,registerCell,type CellHandle} from './grid/cellHandles';
type Props={preview?:boolean;label:string;value:string|number;children?:ReactNode;editable:boolean;kind?:'text'|'number'|'date';options?:{value:string;label:string}[];required?:boolean;min?:number;max?:number;step?:number;onSave:(value:string)=>Promise<void>};
/** A keyboard-accessible spreadsheet cell. Explicit Enter/check commits; Escape cancels.
 * No auto-commit on blur: a tap elsewhere cannot accidentally change a saved record.
 */
export function InlineEditableCell({preview,label,value,children,editable,kind='text',options,required=true,min,max,step,onSave}:Props){
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [saved,setSaved]=useState(false);
 useEffect(()=>{if(saved){const id=setTimeout(()=>setSaved(false),2500);return ()=>clearTimeout(id);}},[saved]);
 const field=useRef<HTMLInputElement|HTMLSelectElement|null>(null);
 const baseline=useRef(''),Field=isIntegerField(kind,step)&&step!==undefined?IntegerInput:'input';
 const root=useRef<HTMLDivElement|null>(null),typed=useRef(false),move=useRef<{dx:number;dy:number}|null>(null),refocus=useRef(false),handle=useRef<CellHandle|null>(null);
 const start=(text?:string)=>{if(!editable||busy)return;typed.current=text!==undefined;setSaved(false);baseline.current=String(value??'');setDraft(text??baseline.current);setError('');setEditing(true);};
 useEffect(()=>{if(editing){field.current?.focus();if(!typed.current&&field.current instanceof HTMLInputElement&&field.current.type==='text')field.current.select();}else if(refocus.current){refocus.current=false;root.current?.querySelector('button')?.focus({preventScroll:true});if(move.current)root.current?.dispatchEvent(new CustomEvent(CELL_MOVE,{bubbles:true,detail:move.current}));}move.current=null;},[editing]);
 const check=(text:string)=>{if(required&&!text.trim())return 'Wajib diisi.';if(kind==='number'&&text.trim()){const n=Number(text);if(!Number.isFinite(n)||min!=null&&n<min||max!=null&&n>max)return 'Angka di luar batas.';if(step===1&&!Number.isInteger(n))return 'Gunakan bilangan bulat.';}return '';};
 const validation=()=>check(draft);
 useLayoutEffect(()=>{
  if(!root.current)return;
  const next:CellHandle={label,value:String(value??''),kind,options,required,check,begin:start,save:async text=>{const message=check(text);if(message)throw Error(message);await onSave(text);setSaved(true);}};
  handle.current=Object.assign(handle.current??next,next);registerCell(root.current,handle.current);
 });
 const commit=async()=>{if(busy||!editable)return;const message=validation();if(message){move.current=null;setError(message);return;}if(draft===baseline.current){refocus.current=true;setEditing(false);return;}if(String(value??'')!==baseline.current){setError('Nilai sudah berubah. Batalkan dan buka kembali.');return;}setBusy(true);setError('');try{await onSave(draft);refocus.current=true;setEditing(false);setSaved(true);if(!preview)root.current?.dispatchEvent(new CustomEvent(CELL_SAVED,{bubbles:true,detail:{handle:handle.current,from:baseline.current,to:draft}}));}catch(e){move.current=null;const issue=(e as {issues?:{message:string}[]}|null)?.issues?.[0]?.message;setError('Gagal menyimpan'+(issue?' · '+issue:e instanceof Error?' · '+e.message:'.'));}finally{setBusy(false);}};
 const keys=(e:React.KeyboardEvent)=>{if(e.key!=='Enter'&&e.key!=='Tab')return;e.preventDefault();move.current=e.key==='Enter'?{dx:0,dy:e.shiftKey?-1:1}:{dx:e.shiftKey?-1:1,dy:0};void commit();};
 const cancel=()=>{if(!busy){move.current=null;refocus.current=true;setEditing(false);setError('');}};
 if(!editable&&!editing)return <>{children??(String(value)||'—')}</>;
 return <div ref={root} data-cell="" className={'min-w-0'+(kind==='text'&&!options&&String(value??'').length>32?' pf-cell-long':'')} onClick={e=>e.stopPropagation()} onDoubleClick={e=>{e.stopPropagation();if(!editing)start();}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape')cancel();}}>
  {editing?<div className="min-w-[220px] space-y-1"><div className="flex items-center gap-1">
   {options?<select ref={node=>{field.current=node;}} aria-label={label} className="min-w-0 max-w-full border border-forest rounded-input text-sm p-1 bg-surface" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setError('');}} onKeyDown={keys}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:<Field ref={(node:HTMLInputElement|null)=>{field.current=node;}} aria-label={label} aria-invalid={!!error} type={kind} min={min} max={max} step={step} required={required} className="min-w-0 w-full border border-forest rounded-input text-sm p-1 bg-surface" value={draft} disabled={busy} onChange={e=>{setDraft(e.target.value);setError('');}} onKeyDown={keys}/>}
   <button type="button" onClick={()=>void commit()} disabled={busy} aria-label={'Simpan '+label} className="shrink-0 p-1.5 rounded bg-forest text-on-brand disabled:opacity-50"><Check className="w-4 h-4"/></button><button type="button" onClick={cancel} disabled={busy} aria-label={'Batal '+label} className="shrink-0 p-1.5 rounded border border-line"><X className="w-4 h-4"/></button>{busy&&<span role="status" className="text-xs">{preview?'Mengubah pratinjau…':'Menyimpan…'}</span>}
  </div>{(error||validation())&&<p role="alert" className="text-xs text-status-danger">{error||validation()}</p>}</div>:<button type="button" className="w-full text-inherit [text-align:inherit] cursor-cell rounded-sm focus:outline focus:outline-2 focus:outline-forest py-0.5" aria-label={'Ubah sel '+label} title="Klik dua kali atau tekan Enter untuk mengubah" onClick={e=>{if(e.detail===0||window.matchMedia?.('(pointer: coarse)').matches)start();}}><span className="min-w-0 break-words">{children??(String(value)||'—')}</span></button>}
 {saved&&<span role="status" className="text-xs text-forest">{preview?'Pratinjau diubah':'Tersimpan'}</span>}
 </div>;
}
