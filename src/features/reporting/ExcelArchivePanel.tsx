import React, { useState } from 'react';
import { FileSpreadsheet, ChevronLeft, ChevronRight, FolderOpen } from 'lucide-react';
import { Button, Card, Select, Badge, ErrorBanner } from '@/components/ui';
import { cloudCommand } from '@/repositories/cloud/client';

type Sheet = {sheet:string;rows:number};
type Book = {sha:string;name:string;rows:number;sheets:Sheet[]};
type Cell = string|number|boolean|null;
type SourceRow = {row:number;values:Record<string,Cell>;formulas:Record<string,string>};
type Page = {total:number;rows:SourceRow[]};
const PAGE=25;
function columnLabel(n:number):string {let label='';for(let x=n;x>0;x=Math.floor((x-1)/26))label=String.fromCharCode(65+(x-1)%26)+label;return label;}
const cellText=(value:Cell|undefined)=>value==null?'—':typeof value==='boolean'?(value?'TRUE':'FALSE'):String(value);
function category(name:string){
 if (/monitoring/i.test(name)) return 'Produksi & monitoring';
 if (/penjualan/i.test(name)) return 'Komersial';
 if (/pelatihan/i.test(name)) return 'Pelatihan';
 if (/inventory/i.test(name)) return 'Persediaan';
 if (/pengajuan/i.test(name)) return 'Pengajuan pembelian';
 return 'Keuangan & pendukung';
}
export const ExcelArchivePanel:React.FC<{files?:string[]}>=({files})=>{
 const [books,setBooks]=useState<Book[]>([]);
 const [selected,setSelected]=useState('');
 const [sheet,setSheet]=useState('');
 const [page,setPage]=useState<Page|null>(null);
 const [offset,setOffset]=useState(0);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const current=books.find(b=>b.sha===selected);
 const load=async()=>{setBusy(true);setError('');try{const catalog=await cloudCommand<Book[]>('excelArchiveCatalog',[]);const list=(catalog||[]).filter(b=>!files||files.includes(b.name));setBooks(list);if(list?.length){setSelected(list[0].sha);setSheet(list[0].sheets[0]?.sheet||'');setPage(null);}}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const read=async(start:number)=>{if(!selected||!sheet)return;setBusy(true);setError('');try{const data=await cloudCommand<Page>('excelArchiveRows',[selected,sheet,start,PAGE]);setPage(data);setOffset(start);}catch(e){setPage(null);setError((e as Error).message);}finally{setBusy(false);}};
 const cols=Array.from(new Set((page?.rows||[]).flatMap(r=>[...Object.keys(r.values||{}),...Object.keys(r.formulas||{})]))).sort((a,b)=>Number(a)-Number(b));
 return <Card className="space-y-4">
  <div className="flex flex-wrap items-start justify-between gap-2">
   <div className="min-w-0"><h2 className="font-semibold flex items-center gap-2"><FileSpreadsheet className="w-5 h-5 text-forest"/> Arsip Excel Asli</h2><p className="text-sm text-ink-muted mt-1">Baca semua workbook &amp; tab dari staging privat. Hanya Owner. Data sumber tidak otomatis dianggap transaksi atau dihitung sebagai KPI.</p></div>
   <Button size="sm" onClick={load} disabled={busy}><FolderOpen className="w-4 h-4"/>{books.length?'Perbarui daftar':'Buka arsip Excel'}</Button>
  </div>
  {error&&<ErrorBanner message={error}/>}
  {books.length>0&&<>
   <div className="grid grid-cols-3 gap-2 text-center">
    {[['Workbook',books.length],['Tab',books.reduce((a,b)=>a+b.sheets.length,0)],['Baris sumber',books.reduce((a,b)=>a+b.rows,0)]].map(([label,value])=><div className="border border-line rounded-input p-2" key={label}><p className="font-semibold text-base">{Number(value).toLocaleString('id-ID')}</p><p className="text-xs text-ink-muted">{label}</p></div>)}
   </div>
   <div className="grid grid-cols-1 md:grid-cols-2 gap-2">{books.map(b=><button type="button" disabled={busy} key={b.sha} onClick={()=>{setSelected(b.sha);setSheet(b.sheets[0]?.sheet||'');setPage(null);}} className={'text-left border rounded-input p-3 min-w-0 '+(selected===b.sha?'border-forest bg-forest-surface/40':'border-line')}>
   <p className="text-sm font-medium break-words">{b.name}</p><p className="text-xs text-ink-muted mt-1">{b.sheets.length} tab · {b.rows.toLocaleString('id-ID')} baris</p><Badge tone="neutral">{category(b.name)}</Badge></button>)}</div>
   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <Select label="Workbook sumber" value={selected} disabled={busy} options={books.map(b=>({value:b.sha,label:b.name}))} onChange={e=>{setSelected(e.target.value);setSheet(books.find(b=>b.sha===e.target.value)?.sheets[0]?.sheet||'');setPage(null);}}/>
    <Select label="Tab Excel" value={sheet} disabled={busy} options={(current?.sheets||[]).map(s=>({value:s.sheet,label:s.sheet+' ('+s.rows+' baris)'}))} onChange={e=>{setSheet(e.target.value);setPage(null);}}/>
   </div>
   <Button disabled={busy||!sheet} onClick={()=>read(0)}>{busy?'Memuat...':'Tampilkan isi tab'}</Button>
   {page&&<div className="space-y-2">
    <p className="text-xs text-ink-muted">Baris {page.total?offset+1:0}–{offset+page.rows.length} dari {page.total.toLocaleString('id-ID')} · A/B/C mengikuti kolom asli Excel. Rumus ditampilkan sebagai teks; nilai kosong tidak dianggap nol.</p>
    <div className="overflow-auto max-h-[32rem] border border-line rounded-input">
      <table className="text-xs min-w-full"><thead className="sticky top-0 bg-canvas"><tr><th className="p-2 whitespace-nowrap">Baris</th>{cols.map(c=><th className="text-left p-2 min-w-[100px]" key={c}>{columnLabel(Number(c))}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{page.rows.map(r=><tr key={r.row} className="align-top"><th className="p-2 font-medium whitespace-nowrap">{r.row}</th>{cols.map(c=><td key={c} className="p-2 min-w-[100px] max-w-[320px] break-words whitespace-pre-wrap">
      {cellText(r.values?.[c])}{r.formulas?.[c]&&<details className="mt-1 text-ink-muted"><summary className="cursor-pointer">Rumus</summary><code className="break-all">{r.formulas[c]}</code></details>}</td>)}</tr>)}</tbody></table>
    </div>
    <div className="flex gap-2 justify-end"><Button variant="outline" size="sm" disabled={busy||offset===0} onClick={()=>read(Math.max(0,offset-PAGE))}><ChevronLeft className="w-4 h-4"/>Sebelumnya</Button><Button variant="outline" size="sm" disabled={busy||offset+PAGE>=page.total} onClick={()=>read(offset+PAGE)}>Berikutnya<ChevronRight className="w-4 h-4"/></Button></div>
   </div>}
  </>}
 </Card>;
};
