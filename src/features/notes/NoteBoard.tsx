import {useState} from 'react';
import {CalendarDays, CheckCircle2, Circle, CircleDashed, Lock, Pencil, Pin, PinOff, Plus, Users} from 'lucide-react';
import {Button} from '@/components/ui';
import {parseLines, toggleLine} from '@/domain/notebook';
import {packCard, STAGES, type Stage} from '@/domain/noteCard';
import type {WorkRow, WorkValues} from '@/domain/worktables';
import {formatDateShort} from '@/utils/format';
import {noteItem, noteTint} from './noteItem';
import {NoteLinks} from './NoteLinks';

const icons = [Circle, CircleDashed, CheckCircle2];
const accents = ['text-ink-secondary', 'text-status-info', 'text-forest'];
type Item=ReturnType<typeof noteItem>;
interface Props {
  items:Item[]; list:boolean; today:string; staffName:(id:unknown)=>string;
  open:(r:WorkRow)=>void; create:(stage:Stage)=>void;
  patch:(r:WorkRow,values:WorkValues,message:string)=>Promise<void>;
  failed:(msg:string)=>void;
}
export function NoteBoard({items,list,today,staffName,open,create,patch,failed}:Props) {
  const [drag,setDrag]=useState<Item|null>(null), [over,setOver]=useState<Stage|null>(null);
  const move=(item:Item,stage:Stage)=>{
    if(stage===item.data.stage)return;
    try{void patch(item.row,{body:packCard({...item.data,stage})},'Kartu dipindahkan ke “'+stage+'”.');}
    catch(e){failed(e instanceof Error?e.message:'Kartu belum bisa dipindahkan.');}
  };
  const card=(item:Item)=>{
    const {row:r,data,name}=item,v=r.values,lines=parseLines(data.body),limit=list?14:5;
    const checks=lines.filter(l=>l.check),done=checks.filter(l=>l.done).length;
    const late=data.due&&data.due<today&&data.stage!==STAGES[2];
    return <li key={r.id} style={noteTint(v.color)} draggable={!list}
      onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',r.id);setDrag(item);}}
      onDragEnd={()=>{setDrag(null);setOver(null);}}
      className={'mb-3 min-w-0 break-inside-avoid rounded-card border border-line p-3 shadow-sm '+(list?'':'sm:cursor-grab active:cursor-grabbing')}>
      <div className="flex items-start gap-1">
        <button type="button" className="min-h-10 min-w-0 flex-1 text-left font-semibold text-ink [overflow-wrap:anywhere]" aria-label={'Buka catatan '+name} onClick={()=>open(r)}>
          {String(v.title)||<span className="font-normal text-ink-secondary">{formatDateShort(String(v.date))}</span>}
        </button>
        <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-canvas" aria-label={(v.pinned===1?'Lepas sematan ':'Sematkan ')+name} onClick={()=>void patch(r,{pinned:v.pinned===1?0:1},'')}>{v.pinned===1?<PinOff size={16}/>:<Pin size={16}/>}</button>
      </div>
      {data.body&&<div className="space-y-0.5 text-sm text-ink [overflow-wrap:anywhere]">
        {lines.slice(0,limit).map((l,i)=>l.check?<label key={i} className="flex min-h-[40px] cursor-pointer items-start gap-2 py-1.5">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={l.done} onChange={()=>void patch(r,{body:toggleLine(String(v.body),i)},'')}/>
          <span className={l.done?'text-ink-muted line-through':''}>{l.text}</span>
        </label>:<p key={i} className="min-h-[1em] whitespace-pre-wrap">{l.text}</p>)}
        {lines.length>limit&&<button type="button" className="min-h-9 text-forest" onClick={()=>open(r)}>Lihat semuanya</button>}
      </div>}
      {!!checks.length&&<div className="mt-2 flex items-center gap-2 text-xs text-ink-secondary">
        <progress className="h-1.5 w-full min-w-0 flex-1 accent-forest" value={done} max={checks.length} aria-label={'Progres '+name}/>
        {done}/{checks.length} selesai
      </div>}
      <NoteLinks links={data.links}/>
      {data.due&&<p className={'mt-3 flex items-center gap-1.5 text-xs font-semibold '+(late?'text-status-danger':'text-ink-secondary')}>
        <CalendarDays size={14}/>{late?'Terlambat · ':data.due===today&&data.stage!==STAGES[2]?'Hari ini · ':'Tenggat '}{formatDateShort(data.due)}
      </p>}
      <p className="my-2 flex flex-wrap items-center gap-1 text-xs text-ink-secondary [overflow-wrap:anywhere]">
        {v.shared===1?<Users size={13}/>:<Lock size={13}/>}{v.shared===1?'Tim · '+staffName(v.by):'Hanya saya'}{!!v.title&&<> · {formatDateShort(String(v.date))}</>}
      </p>
      <div className="flex items-center gap-2 border-t border-line pt-2">
        <select aria-label={'Status '+name} value={data.stage} onChange={e=>move(item,e.target.value as Stage)}
          className="min-h-11 min-w-0 flex-1 rounded-input border border-line bg-surface px-2 text-xs font-medium text-ink sm:min-h-9">
          {STAGES.map(s=><option key={s}>{s}</option>)}
        </select>
        <Button size="sm" variant="secondary" aria-label={'Edit '+name} onClick={()=>open(r)}><Pencil size={14}/> Edit</Button>
      </div>
    </li>;
  };
  if(list)return <ul aria-label="Daftar catatan" className="gap-3 [column-fill:balance] sm:columns-2 xl:columns-3">{items.map(card)}</ul>;
  return <div aria-label="Papan catatan" role="group" className="grid min-w-0 gap-3 lg:grid-cols-3">
    {STAGES.map((stage,i)=>{
      const col=items.filter(x=>x.data.stage===stage),Icon=icons[i];
      return <section key={stage} aria-label={stage}
        onDragOver={e=>{if(drag){e.preventDefault();e.dataTransfer.dropEffect='move';setOver(stage);}}}
        onDrop={e=>{if(drag){e.preventDefault();move(drag,stage);setDrag(null);setOver(null);}}}
        className={'min-w-0 rounded-card border p-2.5 '+(over===stage?'border-forest bg-forest-surface':'border-line bg-surface-subtle')}>
        <div className="mb-2 flex items-center gap-2 px-1">
          <Icon size={17} className={accents[i]}/><h2 className="text-sm font-semibold">{stage}</h2>
          <span className="rounded-full border border-line bg-surface px-2 text-xs text-ink-secondary">{col.length}</span>
          <Button className="ml-auto" variant="ghost" size="sm" aria-label={'Tambah kartu di '+stage} onClick={()=>create(stage)}><Plus size={17}/></Button>
        </div>
        {!!col.length&&<ul>{col.map(card)}</ul>}
        <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-input border border-dashed border-line-strong text-sm font-medium text-forest hover:bg-surface" onClick={()=>create(stage)}><Plus size={15}/> Tambah kartu</button>
      </section>;
    })}
  </div>;
}
