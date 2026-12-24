import {ArrowDown,ArrowUp,Plus,Trash2} from 'lucide-react';
import {useId,type ReactNode} from 'react';
import {Button,Input,Select,Textarea} from '@/components/ui';
import {sitePageMeta,sitePages} from '@/domain/websiteCms';
import {moved,type Field,type Row} from './isian';
import {PhotoField} from './Photo';
import {useSite} from './context';
const LINKS=[...sitePages.map(p=>({value:sitePageMeta[p].path,label:'Halaman '+sitePageMeta[p].label})),{value:'lain',label:'Alamat lain…'}];
export function RowButtons({at,count,name,move,remove}:{at:number;count:number;name:string;move:(to:number)=>void;remove?:()=>void}){
 const b='inline-flex h-11 w-11 items-center justify-center rounded-input text-ink-secondary hover:bg-canvas disabled:opacity-30 sm:h-9 sm:w-9 focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest';
 return <span className="flex shrink-0"><button type="button" className={b} disabled={!at} aria-label={'Naikkan '+name} title="Naikkan" onClick={()=>move(at-1)}><ArrowUp className="h-4 w-4"/></button><button type="button" className={b} disabled={at===count-1} aria-label={'Turunkan '+name} title="Turunkan" onClick={()=>move(at+1)}><ArrowDown className="h-4 w-4"/></button>{remove&&<button type="button" className={b} aria-label={'Hapus '+name} title="Hapus" onClick={remove}><Trash2 className="h-4 w-4"/></button>}</span>;
}
function ButtonField({field,value,set}:{field:Field;value?:{label:string;path:string};set:(v:unknown)=>void}){
 if(!value)return <Button size="sm" variant="outline" onClick={()=>set({label:'Selengkapnya',path:'/belanja'})}><Plus className="h-4 w-4"/> Tambah {field.label.toLowerCase()}</Button>;
 const known=LINKS.some(l=>l.value===value.path);
 return <fieldset className="space-y-2 rounded-input border border-line p-3"><legend className="px-1 text-[13px] font-medium text-ink">{field.label}</legend>
  <div className="grid gap-2 sm:grid-cols-2"><Input aria-label={'Tulisan '+field.label.toLowerCase()} maxLength={48} value={value.label} onChange={e=>set({...value,label:e.target.value})}/>
  <Select aria-label={'Tujuan '+field.label.toLowerCase()} options={LINKS} value={known?value.path:'lain'} onChange={e=>set({...value,path:e.target.value==='lain'?'https://':e.target.value})}/></div>
  {!known&&<Input aria-label={'Alamat '+field.label.toLowerCase()} value={value.path} hint="Contoh: /produk/pakcoy atau https://…" onChange={e=>set({...value,path:e.target.value.trim()})}/>}
  <Button size="sm" variant="ghost" onClick={()=>set(undefined)}>Lepas tombol</Button></fieldset>;
}
function Picks({field,value,set}:{field:Field;value:string[];set:(v:unknown)=>void}){
 const {groups}=useSite(),rows=groups[field.from!].filter(r=>r.data.status==='ready');
 return <fieldset className="space-y-1"><legend className="text-[13px] font-medium text-ink">{field.label}</legend>
  <div className="grid gap-x-4 sm:grid-cols-2">{rows.map(r=>{const at=value.indexOf(r.id);return <label key={r.id} className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" checked={at>=0} disabled={at<0&&value.length>=12} onChange={()=>set(at>=0?value.filter(x=>x!==r.id):[...value,r.id])}/><span className="min-w-0 flex-1">{String(r.data.name)}</span>{at>=0&&<span className="text-xs text-ink-secondary">ke-{at+1}</span>}</label>;})}</div>
  <p className="text-xs text-ink-muted">{field.hint}</p></fieldset>;
}
function Items({field,value,set}:{field:Field;value:Row[];set:(v:unknown)=>void}){
 const it=field.item!;
 return <div className="space-y-3">{value.map((row,i)=><fieldset key={i} className="space-y-3 rounded-input border border-line p-3">
   <div className="flex items-center justify-between"><strong className="text-[13px] font-medium text-ink">{it.name} {i+1}</strong><RowButtons at={i} count={value.length} name={it.name.toLowerCase()+' '+(i+1)} move={to=>set(moved(value,i,to))} remove={()=>set(value.filter((_,j)=>j!==i))}/></div>
   <Fields fields={it.fields} value={row} set={next=>set(value.map((r,j)=>j===i?next:r))}/></fieldset>)}
  <Button size="sm" variant="outline" disabled={value.length>=it.max} onClick={()=>set([...value,{...it.empty}])}><Plus className="h-4 w-4"/> Tambah {it.name.toLowerCase()}</Button></div>;
}
export function Fields({fields,value,set}:{fields:Field[];value:Row;set:(v:Row)=>void}):ReactNode{
 const uid=useId();
 const put=(k:string,v:unknown)=>{const next={...value,[k]:v};if(v===undefined)delete next[k];set(next);};
 return fields.map(f=>{const v=value[f.k];
  switch(f.kind){
   case 'area':return <Textarea key={f.k} label={f.label} id={uid+f.k} rows={3} maxLength={f.max} hint={f.hint} value={String(v??'')} onChange={e=>put(f.k,e.target.value)}/>;
   case 'photo':case 'photo?':return <PhotoField key={f.k} label={f.label} optional={f.kind==='photo?'} value={String(v??'')} alt={String(value.alt??'')} onChange={(image,alt)=>set({...value,image,alt})}/>;
   case 'button':return <ButtonField key={f.k} field={f} value={v as {label:string;path:string}|undefined} set={x=>put(f.k,x)}/>;
   case 'number':return <Input key={f.k} id={uid+f.k} label={f.label} type="number" min={1} max={f.max} step={1} value={Number(v??1)} onChange={e=>put(f.k,Math.min(f.max??12,Math.max(1,Number(e.target.value)||1)))}/>;
   case 'choice':return <Select key={f.k} id={uid+f.k} label={f.label} options={f.options} value={String(v)} onChange={e=>put(f.k,e.target.value)}/>;
   case 'picks':return <Picks key={f.k} field={f} value={(v as string[])??[]} set={x=>put(f.k,x)}/>;
   case 'items':return <Items key={f.k} field={f} value={(v as Row[])??[]} set={x=>put(f.k,x)}/>;
   default:return <Input key={f.k} id={uid+f.k} label={f.label} maxLength={f.max} hint={f.hint} placeholder="" value={String(v??'')} onChange={e=>f.k==='meta'&&!e.target.value?put(f.k,undefined):put(f.k,e.target.value)}/>;
  }});
}
