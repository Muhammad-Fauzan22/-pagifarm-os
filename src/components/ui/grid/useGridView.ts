import {useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {compareCells} from '@/domain/gridData';

export type GridColumn={index:number;child:number;title:string};
type Sort={column:number;direction:1|-1};
type Prefs={hidden:string[];compact:boolean;freeze:boolean;widths:Record<string,number>};
const TOOL='.pf-select-cell,.pf-row-actions';
const NO_PREFS:Prefs={hidden:[],compact:false,freeze:false,widths:{}};
const clean=(s:string)=>s.replace(/\s+/g,' ').trim();
/** Teks yang terlihat di sel, tanpa pemberitahuan sementara seperti "Tersimpan". */
export function cellText(node:Element):string{
 const walk=(el:Element):string=>Array.from(el.childNodes).map(c=>c.nodeType===Node.TEXT_NODE?c.textContent??'':c instanceof Element&&!c.matches('[role="status"],[role="alert"],.sr-only,svg')?' '+walk(c)+' ':'').join('');
 return clean(walk(node));
}
export const dataCells=(row:Element)=>Array.from(row.children).filter(c=>c.matches('td')&&!c.matches(TOOL));
/** Kolom yang awalnya disembunyikan hanya di layar laptop. Di HP dipakai kartu, dan di layar lebar semuanya muat. */
const firstView=(hidden:string[]=[]):Prefs=>hidden.length&&window.innerWidth>=640&&window.innerWidth<1536?{...NO_PREFS,hidden}:NO_PREFS;
const load=(name:string,hidden?:string[]):Prefs=>{try{const v=JSON.parse(localStorage.getItem('pf-grid:'+name)??'null') as Partial<Prefs>|null;if(!v)return firstView(hidden);return {hidden:Array.isArray(v?.hidden)?v.hidden.filter(x=>typeof x==='string'):[],compact:v?.compact===true,freeze:v?.freeze===true,widths:v?.widths&&typeof v.widths==='object'?Object.fromEntries(Object.entries(v.widths).filter(([,w])=>typeof w==='number'&&w>=48&&w<=900)):{}};}catch{return NO_PREFS;}};

/** Urut, filter, cari, dan sembunyikan kolom. Hanya mengubah tampilan, tidak pernah mengubah data. */
export function useGridView<T>(name:string,rows:T[],id:(row:T)=>string,hiddenAtFirst?:string[]){
 const uid=useId().replace(/[^a-zA-Z0-9]/g,'');
 const [table,setTable]=useState<HTMLTableElement|null>(null);
 const headRef=useCallback((el:HTMLElement|null)=>setTable(el?.closest('table')??null),[]);
 // Tinggi menu dibaca langsung supaya judul kolom menempel tepat di bawahnya, juga saat menu bertambah baris.
 const watcher=useRef<ResizeObserver|null>(null);
 const barRef=useCallback((el:HTMLElement|null)=>{
  watcher.current?.disconnect();if(!el||typeof ResizeObserver==='undefined')return;
  watcher.current=new ResizeObserver(()=>el.parentElement?.style.setProperty('--pf-grid-bar',el.offsetHeight+'px'));watcher.current.observe(el);
 },[]);
 const [columns,setColumns]=useState<GridColumn[]>([]);
 const [sort,setSort]=useState<Sort|null>(null),[query,setQuery]=useState(()=>new URLSearchParams(window.location.search).get('cari')??''),[filters,setFilters]=useState<ReadonlyMap<number,ReadonlySet<string>>>(new Map());
 const [prefs,setPrefs]=useState<Prefs>(()=>load(name,hiddenAtFirst));
 const [texts,setTexts]=useState<ReadonlyMap<string,string[]>>(new Map());
 const cache=useRef(texts);
 const active=!!sort||!!query.trim()||filters.size>0;
 const updatePrefs=(next:Partial<Prefs>)=>setPrefs(old=>{const v={...old,...next};try{localStorage.setItem('pf-grid:'+name,JSON.stringify(v));}catch{/* Penyimpanan penuh: pilihan tampilan berlaku sampai halaman ditutup. */}return v;});

 /** Membaca isi baris. Sel yang sedang diedit memakai isi terakhir agar baris tidak hilang saat mengetik. */
 const read=useCallback(()=>{
  const out=new Map<string,string[]>();
  for(const tr of Array.from(table?.querySelectorAll('tbody>tr[data-row-id]')??[])){
   const key=tr.getAttribute('data-row-id')!,old=cache.current.get(key);
   out.set(key,dataCells(tr).map((td,i)=>td.querySelector('[data-cell] input,[data-cell] select')&&old?old[i]:cellText(td)));
  }
  return out;
 },[table]);
 // Tanpa daftar dependensi: isi tabel bisa berubah pada render mana pun. setState hanya dipanggil bila isinya benar-benar berbeda.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useLayoutEffect(()=>{
  if(!table)return;
  table.dataset.grid=uid;
  const heads=Array.from(table.querySelectorAll('thead>tr:last-child>th')).filter(th=>!th.matches(TOOL)) as HTMLTableCellElement[];
  const next=heads.map((th,index)=>({index,child:th.cellIndex+1,title:cellText(th)||'Kolom '+(index+1)}));
  if(JSON.stringify(next)!==JSON.stringify(columns))setColumns(next);
  heads.forEach((th,i)=>{const on=sort?.column===i;if(on)th.setAttribute('aria-sort',sort.direction===1?'ascending':'descending');else th.removeAttribute('aria-sort');th.toggleAttribute('data-filtered',filters.has(i));});
  if(!active)return;
  const fresh=read();
  if(JSON.stringify([...fresh].sort())!==JSON.stringify([...cache.current].sort())){cache.current=fresh;setTexts(fresh);}
 });
 useEffect(()=>{if(!active&&cache.current.size){cache.current=new Map();setTexts(cache.current);}},[active]);

 const view=useMemo(()=>{
  if(!sort)return rows;
  const at=(r:T)=>texts.get(id(r))?.[sort.column]??'';
  return rows.map((r,i)=>({r,i})).sort((a,b)=>compareCells(at(a.r),at(b.r),sort.direction)||a.i-b.i).map(x=>x.r);
 },[rows,texts,sort,id]);
 const words=query.trim().toLowerCase();
 const shows=(row:T)=>{
  const cells=active?texts.get(id(row)):undefined;if(!cells)return true;
  if(words&&!cells.join(' ').toLowerCase().includes(words))return false;
  for(const [i,allowed] of filters)if(!allowed.has(cells[i]??''))return false;
  return true;
 };
 const setFilter=(column:number,allowed:ReadonlySet<string>|null)=>setFilters(old=>{const n=new Map(old);if(allowed)n.set(column,allowed);else n.delete(column);return n;});
 const isHidden=(c:GridColumn)=>prefs.hidden.includes(c.title);
 const scope='[data-grid="'+uid+'"]';
 const css=[
  ...columns.filter(isHidden).map(c=>scope+'>*>tr>:nth-child('+c.child+'):not([colspan]){display:none}'),
  // Sel yang sedang diedit tidak dipotong agar tombol simpannya tetap terlihat.
  ...columns.filter(c=>prefs.widths[c.title]).map(c=>{const w=prefs.widths[c.title]+'px',cell=scope+'>*>tr>:nth-child('+c.child+'):not([colspan])';return cell+'{width:'+w+';min-width:'+w+'}'+cell+':not(:has(input,select)){max-width:'+w+';overflow:hidden;text-overflow:ellipsis}'+cell+' .pf-cell-long{min-width:0}';}),
  prefs.compact?scope+'>tbody>tr>td{padding-top:.125rem!important;padding-bottom:.125rem!important}':'',
  prefs.freeze&&columns.length?scope+'>*>tr>:nth-child('+(columns.find(c=>!isHidden(c))?.child??2)+'):not([colspan]){position:sticky;left:0;z-index:2;background:var(--pf-surface,#fff);box-shadow:1px 0 0 var(--pf-line,#dde4df)}':'',
 ].join('');
 return {table,headRef,barRef,columns,view:view as T[],visible:view.filter(shows),shows,active,read,css,
  sort,setSort,query,setQuery,filters,setFilter,prefs,updatePrefs,isHidden,
  setWidth:(c:GridColumn,width:number|null)=>{const widths={...prefs.widths};if(width===null)delete widths[c.title];else widths[c.title]=Math.round(Math.min(900,Math.max(48,width)));updatePrefs({widths});},
  toggleColumn:(c:GridColumn)=>updatePrefs({hidden:isHidden(c)?prefs.hidden.filter(t=>t!==c.title):[...prefs.hidden,c.title]}),
  reset:()=>{setSort(null);setQuery('');setFilters(new Map());}};
}
