import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {Button,CancelButton,ErrorBanner,Input,Modal,Select} from '@/components/ui';
import {auditText} from '@/domain/auditText';
import {columnStats} from '@/domain/gridData';
import {saveCell,type CellHandle} from './cellHandles';

export type CellChange={handle:CellHandle;place:string;from:string;to:string;shown:string;error?:string};
const nominal=(n:number,money:boolean)=>(money?'Rp ':'')+n.toLocaleString('id-ID',{maximumFractionDigits:2});
const time=(s:string)=>new Date(s).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'});

/** Pratinjau sebelum banyak sel berubah. Tiap sel disimpan lewat validasi sel itu sendiri. */
export function CellChangesDialog({title,changes,note,onClose,onDone}:{title:string;changes:CellChange[];note?:string;onClose:()=>void;onDone:(saved:CellChange[])=>void}){
 const [list]=useState(changes),[step,setStep]=useState<number|null>(null),[failed,setFailed]=useState<{change:CellChange;message:string}[]|null>(null),[count,setCount]=useState(0);
 const ready=list.filter(c=>!c.error),bad=list.filter(c=>c.error),busy=step!==null;
 const run=async()=>{
  if(busy)return;const saved:CellChange[]=[],errors:{change:CellChange;message:string}[]=[];
  for(const [i,change] of ready.entries()){setStep(i+1);
   try{if(change.handle.value!==change.from)throw Error('Nilai sudah berubah. Ulangi untuk sel ini.');await saveCell(change.handle,change.to);saved.push(change);}
   catch(e){errors.push({change,message:e instanceof Error?e.message:'Gagal disimpan.'});}}
  setStep(null);setCount(saved.length);onDone(saved);
  if(errors.length)setFailed(errors);else onClose();
 };
 const row=(c:CellChange,extra?:string)=><li key={c.place} className="px-3 py-2"><span className="block text-xs text-ink-secondary">{c.place}</span><span>{c.from||'kosong'} → <strong>{c.shown||'kosong'}</strong></span>{extra&&<span className="block text-xs text-status-danger">{extra}</span>}</li>;
 const box='max-h-64 overflow-y-auto divide-y divide-line rounded-input border border-line text-sm';
 return <Modal open title={title} maxWidth="md" onClose={()=>{if(!busy)onClose();}}><div className="space-y-4">
  {failed?<><ErrorBanner message={(count?count+' sel tersimpan. ':'')+failed.length+' sel gagal dan nilainya tidak berubah.'}/><ul className={box}>{failed.map(f=>row(f.change,f.message))}</ul><div className="flex justify-end"><CancelButton onClick={onClose}>Tutup</CancelButton></div></>
  :<>{note&&<p className="text-sm text-ink-secondary">{note}</p>}
   {ready.length>0&&<ul className={box}>{ready.map(c=>row(c))}</ul>}
   {bad.length>0&&<><p className="text-sm font-medium">{bad.length} sel dilewati:</p><ul className={box}>{bad.map(c=>row(c,c.error))}</ul></>}
   <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>{ready.length?'Batal':'Tutup'}</Button>{ready.length>0&&<Button disabled={busy} onClick={()=>void run()}>{busy?'Menyimpan '+step+' dari '+ready.length+'…':'Simpan '+ready.length+' sel'}</Button>}</div></>}
 </div></Modal>;
}

export function ColumnFilterDialog({title,values,allowed,onClose,onApply}:{title:string;values:string[];allowed?:ReadonlySet<string>;onClose:()=>void;onApply:(allowed:Set<string>|null)=>void}){
 const [picked,setPicked]=useState(()=>new Set(allowed??values)),[query,setQuery]=useState('');
 const shown=values.filter(v=>v.toLowerCase().includes(query.trim().toLowerCase())),every=shown.length>0&&shown.every(v=>picked.has(v));
 return <Modal open title={'Filter '+title} maxWidth="sm" onClose={onClose}><div className="space-y-3">
  <input aria-label="Cari nilai" placeholder="Cari nilai" className="w-full rounded-input border border-line bg-surface px-3 py-2 text-sm" value={query} onChange={e=>setQuery(e.target.value)}/>
  <label className="flex gap-2 text-sm font-medium"><input type="checkbox" checked={every} onChange={()=>setPicked(old=>{const n=new Set(old);for(const v of shown)if(every)n.delete(v);else n.add(v);return n;})}/>Pilih semua</label>
  <div className="max-h-64 overflow-y-auto space-y-1 rounded-input border border-line p-2">{shown.map(v=><label key={v} className="flex gap-2 py-1 text-sm"><input type="checkbox" checked={picked.has(v)} onChange={()=>setPicked(old=>{const n=new Set(old);if(!n.delete(v))n.add(v);return n;})}/><span className="min-w-0 break-words">{v||'(kosong)'}</span></label>)}</div>
  <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>onApply(null)}>Hapus filter</Button><Button disabled={!picked.size} onClick={()=>onApply(values.every(v=>picked.has(v))?null:picked)}>Terapkan</Button></div>
 </div></Modal>;
}

export function ColumnStatsDialog({title,texts,scope,onClose}:{title:string;texts:string[];scope:string;onClose:()=>void}){
 const s=columnStats(texts),n=s.numeric;
 const pairs:[string,string][]=[['Jumlah baris',String(s.rows)],['Terisi',String(s.filled)],['Nilai berbeda',String(s.unique)],...(n?[['Total',nominal(n.sum,n.money)],['Rata-rata',nominal(n.average,n.money)],['Terkecil',nominal(n.min,n.money)],['Terbesar',nominal(n.max,n.money)]] as [string,string][]:[])];
 return <Modal open title={'Hitung '+title} maxWidth="sm" onClose={onClose}><p className="text-sm text-ink-secondary mb-3">{scope}</p><dl className="divide-y divide-line text-sm">{pairs.map(([k,v])=><div key={k} className="flex justify-between gap-4 py-2"><dt className="text-ink-secondary">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl></Modal>;
}

export function RowHistoryDialog({title,entityId,onClose}:{title:string;entityId:string;onClose:()=>void}){
 const logs=useLiveQuery(async()=>(await db.auditLogs.filter(l=>l.entityId===entityId).toArray()).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,100),[entityId]);
 return <Modal open title={'Riwayat '+title} maxWidth="md" onClose={onClose}>
  {!logs?<p className="text-sm">Memuat…</p>:!logs.length?<p className="text-sm text-ink-secondary">Belum ada perubahan yang tercatat untuk baris ini.</p>
  :<ol className="max-h-96 overflow-y-auto divide-y divide-line text-sm">{logs.map(l=><li key={l.id} className="py-2.5"><p className="[overflow-wrap:anywhere]">{auditText(l)}</p><p className="text-xs text-ink-secondary">{l.actorName} · {time(l.createdAt)}</p></li>)}</ol>}
 </Modal>;
}

export function ReplaceDialog({columns,onClose,onApply}:{columns:{index:number;title:string}[];onClose:()=>void;onApply:(find:string,replacement:string,column:number|null)=>void}){
 const [find,setFind]=useState(''),[replacement,setReplacement]=useState(''),[column,setColumn]=useState('');
 return <Modal open title="Cari dan ganti" maxWidth="sm" onClose={onClose}><form className="space-y-3" onSubmit={e=>{e.preventDefault();onApply(find,replacement,column===''?null:Number(column));}}>
  <Input label="Cari" required autoFocus value={find} onChange={e=>setFind(e.target.value)}/><Input label="Ganti dengan" value={replacement} onChange={e=>setReplacement(e.target.value)}/>
  <Select label="Kolom" value={column} onChange={e=>setColumn(e.target.value)} options={[{value:'',label:'Semua kolom'},...columns.map(c=>({value:String(c.index),label:c.title}))]}/>
  <p className="text-xs text-ink-secondary">Hanya sel yang bisa diedit. Angka, tanggal, dan pilihan diganti bila seluruh isinya sama. Hasilnya diperiksa dulu sebelum disimpan.</p>
  <div className="flex justify-end gap-2"><CancelButton onClick={onClose}>Batal</CancelButton><Button type="submit" disabled={!find.trim()}>Lihat hasil</Button></div></form></Modal>;
}
