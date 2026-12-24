import type {ReactNode} from 'react';
import {Card} from '@/components/ui';
import {useRowTools} from '@/components/ui/useRowTools';
import type {DateRange} from '@/domain/dateRange';

export interface Column<T> {label:string;right?:boolean;show:(row:T)=>ReactNode}
/** Tabel laporan: hanya dibaca, dengan menu, unduhan, dan kartu HP yang sama seperti tabel lain. */
export function ReportTable<T extends {id:string}>({name,rows,columns,title,amount,detail,empty,period}:{name:string;rows:T[];columns:Column<T>[];title:(row:T)=>string;amount?:(row:T)=>string;detail:(row:T)=>string;empty:string;period?:{value:DateRange;onChange:(r:DateRange)=>void}}){
 const tools=useRowTools<T>({name,rows,id:r=>r.id,label:title,period});
 return <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(r=>({title:title(r),amount:amount?.(r),detail:detail(r)}))}
  <table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{columns.map(c=><th key={c.label} className={'px-4 py-3 font-medium '+(c.right?'text-right':'text-left')}>{c.label}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{!rows.length&&<tr><td colSpan={columns.length+2} className="p-5 text-ink-secondary">{empty}</td></tr>}
    {tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}{columns.map(c=><td key={c.label} className={'px-4 py-2.5 '+(c.right?'text-right tabular-nums':'')}>{c.show(r)}</td>)}{tools.menuCell(r)}</tr>)}</tbody></table>
 {tools.overlay}</Card>;
}
