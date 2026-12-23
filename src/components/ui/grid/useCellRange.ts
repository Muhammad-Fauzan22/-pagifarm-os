import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {GridColumn} from './useGridView';

type Point={row:string;column:number};
export type CellRange={anchor:Point;end:Point};
type Options={table:HTMLTableElement|null;columns:GridColumn[];rows:()=>HTMLElement[]};
const focusable=(td:Element)=>td.querySelector<HTMLElement>('[data-cell]>button')??(td as HTMLElement);

/** Blok sel seperti spreadsheet: seret, Shift+klik, atau Shift+panah. Hanya memilih, tidak mengubah data. */
export function useCellRange({table,columns,rows}:Options){
 const [range,setRange]=useState<CellRange|null>(null);
 const live=useRef({columns,rows,range});live.current={columns,rows,range};
 const td=(tr:Element|undefined,column:number)=>{const c=live.current.columns.find(x=>x.index===column);return c&&tr?.children[c.child-1] as HTMLElement|undefined;};
 const point=(target:EventTarget|null):Point|null=>{
  const cell=target instanceof Element?target.closest('td'):null,tr=cell?.closest('tr[data-row-id]');if(!cell||!tr||!table?.contains(tr))return null;
  const c=live.current.columns.find(x=>x.child===cell.cellIndex+1);return c?{row:tr.getAttribute('data-row-id')!,column:c.index}:null;
 };
 /** Sel di dalam blok, per baris, sesuai urutan dan kolom yang sedang terlihat. */
 const cells=(r:CellRange|null=live.current.range):{tr:HTMLElement;column:GridColumn;td:HTMLElement}[][]=>{
  if(!r)return [];
  const list=live.current.rows(),cols=live.current.columns;
  const y=[r.anchor,r.end].map(p=>list.findIndex(t=>t.dataset.rowId===p.row)).sort((a,b)=>a-b),x=[r.anchor,r.end].map(p=>cols.findIndex(c=>c.index===p.column)).sort((a,b)=>a-b);
  if(y[0]<0||x[0]<0)return [];
  return list.slice(y[0],y[1]+1).map(tr=>cols.slice(x[0],x[1]+1).map(column=>({tr,column,td:td(tr,column.index)!})).filter(c=>c.td));
 };
 const moveTo=(p:Point,extend=false)=>{
  const old=live.current.range;setRange({anchor:extend&&old?old.anchor:p,end:p});
  const cell=td(live.current.rows().find(t=>t.dataset.rowId===p.row),p.column);if(!cell)return;
  const el=focusable(cell);if(el===cell)cell.tabIndex=-1;
  if(!extend)el.focus({preventScroll:true});cell.scrollIntoView?.({block:'nearest',inline:'nearest'});
 };
 /** Pindah dari sel tertentu. Mengembalikan false bila sudah di tepi tabel. */
 const step=(from:EventTarget|null,dx:number,dy:number,extend=false)=>{
  const old=live.current.range,p=extend&&old?old.end:point(from);if(!p)return false;
  const list=live.current.rows(),cols=live.current.columns,y=list.findIndex(t=>t.dataset.rowId===p.row)+dy,x=cols.findIndex(c=>c.index===p.column)+dx;
  if(!list[y]||!cols[x])return false;
  if(extend&&!old)setRange({anchor:p,end:p});
  moveTo({row:list[y].dataset.rowId!,column:cols[x].index},extend);return true;
 };
 const api=useRef({point,moveTo});api.current={point,moveTo};
 useEffect(()=>{
  if(!table)return;
  let dragging=false,moved=false;
  const down=(e:PointerEvent)=>{
   if(e.pointerType==='touch'||!(e.target instanceof Element)||e.target.closest('input,select,textarea,a,label,[data-cell] div button'))return;
   const p=api.current.point(e.target),r=live.current.range;if(!p)return;
   if(e.button===2){if(!r||!cells(r).flat().some(c=>c.td.contains(e.target as Node)))setRange({anchor:p,end:p});return;}
   if(e.button||e.ctrlKey||e.metaKey)return;
   if(e.shiftKey&&r){e.preventDefault();setRange({anchor:r.anchor,end:p});return;}
   dragging=true;moved=false;setRange({anchor:p,end:p});
   const cell=e.target.closest('td')!;if(focusable(cell)===cell){cell.tabIndex=-1;cell.focus({preventScroll:true});}
  };
  const over=(e:PointerEvent)=>{
   if(!dragging)return;const p=api.current.point(e.target),r=live.current.range;
   if(!p||!r||p.row===r.end.row&&p.column===r.end.column)return;
   moved=true;table.style.userSelect='none';window.getSelection()?.removeAllRanges();setRange({anchor:r.anchor,end:p});
  };
  const up=()=>{dragging=false;table.style.userSelect='';};
  // Klik yang menutup seretan tidak boleh ikut membuka baris atau mencentangnya.
  const click=(e:MouseEvent)=>{if(moved){moved=false;e.preventDefault();e.stopPropagation();}};
  const outside=(e:PointerEvent)=>{if(e.target instanceof Element&&!table.contains(e.target)&&!e.target.closest('[role="menu"],[role="toolbar"],[role="dialog"]'))setRange(null);};
  table.addEventListener('pointerdown',down);table.addEventListener('pointerover',over);table.addEventListener('click',click,true);
  document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up);document.addEventListener('pointerdown',outside);
  return()=>{table.removeEventListener('pointerdown',down);table.removeEventListener('pointerover',over);table.removeEventListener('click',click,true);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);document.removeEventListener('pointerdown',outside);};
  // eslint-disable-next-line react-hooks/exhaustive-deps -- isi terbaru dibaca lewat ref
 },[table]);
 // Tanda blok dipasang ulang tiap render karena baris bisa dibuat ulang oleh React.
 useLayoutEffect(()=>{
  if(!table)return;const on=new Set(cells(range).flat().map(c=>c.td));
  table.querySelectorAll('td[data-in-range]').forEach(el=>{if(!on.has(el as HTMLElement))el.removeAttribute('data-in-range');});
  on.forEach(el=>{if(!el.hasAttribute('data-in-range'))el.setAttribute('data-in-range','');});
 });
 return {range,clear:()=>setRange(null),cells,step};
}
