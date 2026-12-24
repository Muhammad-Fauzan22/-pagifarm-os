import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {Search,X} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {searchEntries,type SearchEntry,type SearchGroup} from '@/domain/globalSearch';
import {dataEntries,menuEntries} from './searchData';

/** Satu pencarian untuk menu, tindakan, dan semua data. Hanya menampilkan yang boleh dibuka akun ini. */
export function GlobalSearch({onClose,onVisit}:{onClose:()=>void;onVisit:(to:string)=>void}){
 const {can,currentUser}=useApp(),[query,setQuery]=useState(''),[at,setAt]=useState(0),list=useRef<HTMLDivElement>(null),close=useRef(onClose);
 useEffect(()=>{close.current=onClose;});
 const data=useLiveQuery(()=>dataEntries(can,currentUser),[can,currentUser]);
 const menus=useMemo(()=>menuEntries(can),[can]);
 const typed=query.trim();
 const groups:SearchGroup[]=useMemo(()=>typed?searchEntries([...menus,...(data??[])],typed):[{kind:'Tindakan',items:menus.filter(m=>m.kind==='Tindakan'),more:0}].filter(g=>g.items.length),[menus,data,typed]);
 const flat=groups.flatMap(g=>g.items),active=Math.min(at,Math.max(0,flat.length-1));
 useEffect(()=>{
  const before=document.activeElement as HTMLElement|null;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close.current();}};
  document.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('keydown',onKey);if(before?.isConnected)before.focus({preventScroll:true});};
 },[]);
 useEffect(()=>{list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({block:'nearest'});},[active,groups]);
 const keys=(e:React.KeyboardEvent)=>{
  if(e.nativeEvent.isComposing||!flat.length)return;
  if(e.key==='ArrowDown'){e.preventDefault();setAt((active+1)%flat.length);}
  if(e.key==='ArrowUp'){e.preventDefault();setAt((active-1+flat.length)%flat.length);}
  if(e.key==='Enter'){e.preventDefault();onVisit(flat[active].to);}
 };
 const option=(i:SearchEntry)=>{const n=flat.indexOf(i),on=n===active;return <div key={i.kind+i.id} id={'hasil-'+n} role="option" aria-selected={on} onMouseMove={()=>{if(!on)setAt(n);}} onClick={()=>onVisit(i.to)}
  className={'min-h-[44px] cursor-pointer rounded-input px-3 py-2 '+(on?'bg-forest-surface':'')}><span className="block text-sm font-medium text-ink break-words">{i.title}</span>{i.detail&&<span className="block text-xs text-ink-secondary break-words">{i.detail}</span>}</div>;};
 return createPortal(<div role="dialog" aria-modal="true" aria-label="Cari di seluruh aplikasi" className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 sm:p-4 sm:pt-[10vh]" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-surface sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-card sm:border sm:border-line sm:shadow-xl">
   <div className="flex items-center gap-2 border-b border-line px-3"><Search className="h-5 w-5 shrink-0 text-ink-muted"/>
    <input autoFocus role="combobox" aria-expanded aria-controls="hasil-cari" aria-activedescendant={flat.length?'hasil-'+active:undefined} aria-label="Cari menu atau data" placeholder="Cari menu, meja, pelanggan, pesanan…" autoComplete="off" enterKeyHint="go" value={query} onChange={e=>{setQuery(e.target.value);setAt(0);}} onKeyDown={keys} className="min-h-[52px] w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-muted focus:outline-none"/>
    <button type="button" onClick={onClose} aria-label="Tutup pencarian" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-input text-ink-secondary hover:bg-canvas"><X className="h-5 w-5"/></button></div>
   <div ref={list} id="hasil-cari" role="listbox" aria-label="Hasil pencarian" className="flex-1 overflow-y-auto overscroll-contain p-2">
    {groups.map(g=><div key={g.kind} role="group" aria-label={g.kind}><p className="px-3 pb-1 pt-2 text-xs font-semibold text-ink-secondary">{g.kind}{g.more>0&&<span className="font-normal"> · {g.more} lagi, ketik lebih lengkap</span>}</p>{g.items.map(option)}</div>)}
    {typed&&!flat.length&&<p role="status" className="px-3 py-8 text-center text-sm text-ink-secondary">{data?'Tidak ada yang cocok dengan “'+typed+'”.':'Mencari…'}</p>}
   </div>
  </div></div>,document.body);
}
