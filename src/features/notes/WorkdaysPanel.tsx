import {useState} from 'react';
import {MessageCircle,Plus} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {sameWorker,workSpan,workTotals,type WorkerTotal} from '@/domain/notebook';
import {whatsAppShare} from '@/domain/invoicePayment';
import type {WorkRow,WorkValues} from '@/domain/worktables';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {Button,CancelButton,Card,ErrorBanner,Input,Modal} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
import type {Who} from './NotesPage';

const days=(n:number)=>n.toLocaleString('id-ID',{maximumFractionDigits:1})+' hari';
const range=(a:string,b:string)=>a===b?formatDateShort(a):formatDateShort(a)+' sampai '+formatDateShort(b);
interface Draft {id:string;old?:WorkRow;date:string;until:string;worker:string;days:string;job:string;by:string}
/** Hari kerja tukang dan pekerja lepas. Totalnya mengikuti tanggal dan pencarian yang dipilih di tabel. */
export function WorkdaysPanel({rows,staffName,who}:{rows:WorkRow[];staffName:(id:unknown)=>string;who:Who}){
 const {notify}=useApp(),today=getJakartaToday(),[draft,setDraft]=useState<Draft|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const known=workTotals(rows),mayEdit=(r:WorkRow)=>r.values.by===who.id||who.can('tasks.manage');
 const store=(id:string,old:WorkRow|undefined,values:WorkValues|null)=>saveWorkrow('workdays',{id,old},values,who);
 const create=(worker='',job='')=>{setError('');setDraft({id:generateId(),date:today,until:today,worker,days:'1',job,by:who.id});};
 const open=(r:WorkRow)=>{const v=r.values;setError('');setDraft({id:r.id,old:r,date:String(v.date),until:String(v.until),worker:String(v.worker),days:String(v.days),job:String(v.job),by:String(v.by)});};
 const quick=async(t:WorkerTotal,n:number)=>{try{const last=rows.filter(r=>sameWorker(r.values.worker,t.worker)).sort((a,b)=>String(b.values.until).localeCompare(String(a.values.until)))[0];await store(generateId(),undefined,{date:today,until:today,worker:t.worker,days:n,job:String(last?.values.job??''),by:who.id});notify(t.worker+' dicatat '+(n===1?'masuk':'setengah hari')+' hari ini.');}catch(e){notify(e instanceof Error?e.message:'Gagal menyimpan.','error');}};
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!draft||busy)return;setBusy(true);setError('');
  try{await store(draft.id,draft.old,{date:draft.date,until:draft.until,worker:draft.worker.trim().replace(/\s+/g,' '),days:draft.days.trim()?Number(draft.days):NaN,job:draft.job,by:draft.by});notify('Hari kerja disimpan.');setDraft(null);}
  catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan.');}finally{setBusy(false);}};
 // Jumlah hari mengikuti rentang tanggal, kecuali sudah diketik sendiri.
 const dates=(d:Draft,date:string,until:string):Draft=>{const to=until<date?date:until,auto=Number(d.days)===workSpan(d.date,d.until);return {...d,date,until:to,days:auto||workSpan(date,to)<Number(d.days)?String(workSpan(date,to)||''):d.days};};
 const cell=(r:WorkRow,key:string,label:string,kind:'text'|'date'|'number'='text',required=true)=><InlineEditableCell label={label+' '+r.values.worker+' '+r.values.date} kind={kind} required={required} min={kind==='number'?0.5:undefined} step={kind==='number'?0.5:undefined} value={r.values[key] as string} editable={mayEdit(r)} onSave={v=>store(r.id,r,{...r.values,[key]:kind==='number'?Number(v):v})}>{kind==='date'?formatDateShort(String(r.values[key])):kind==='number'?days(Number(r.values[key])):undefined}</InlineEditableCell>;
 const tools=useRowTools<WorkRow>({name:'Hari kerja',rows:rows.slice().sort((a,b)=>String(b.values.date).localeCompare(String(a.values.date))),date:r=>String(r.values.date),id:r=>r.id,label:r=>r.values.worker+' '+formatDateShort(String(r.values.date)),open:r=>{if(mayEdit(r))open(r);else notify('Dicatat oleh '+staffName(r.values.by)+'.');},create:()=>create(),editable:mayEdit,
  locked:(r,c)=>c==='Dicatat oleh'?'Terisi otomatis.':mayEdit(r)?undefined:'Dicatat oleh orang lain.',
  remove:{askReason:false,note:'Hari kerja ini tidak ikut dihitung lagi.',blocked:r=>mayEdit(r)?undefined:'Dicatat oleh orang lain.',run:r=>store(r.id,r,null)}});
 const totals=workTotals(tools.dated),worksToday=(t:WorkerTotal)=>rows.some(r=>sameWorker(r.values.worker,t.worker)&&String(r.values.date)<=today&&String(r.values.until)>=today);
 const share=(t:WorkerTotal)=>whatsAppShare(t.worker+' sudah kerja '+days(t.days)+', '+range(t.first,t.last)+'.'+(t.jobs.length?' Pekerjaan: '+t.jobs.join(', ')+'.':''));
 return <div className="space-y-4">
  <Card padding="none"><div className="flex flex-wrap items-center justify-between gap-2 p-4"><div><h2 className="font-semibold">Sudah kerja berapa hari?</h2><p className="text-sm text-ink-secondary">Totalnya mengikuti tanggal yang dipilih di tabel bawah.</p></div><Button onClick={()=>create()}><Plus className="h-4 w-4"/> Catat hari kerja</Button></div>
   {!totals.length?<p className="border-t border-line p-4 text-sm text-ink-secondary">{rows.length?'Tidak ada hari kerja pada tanggal ini.':'Belum ada yang dicatat. Tekan Catat hari kerja, lalu isi nama dan tanggalnya.'}</p>
   :<ul aria-label="Total hari kerja" className="divide-y divide-line border-t border-line">{totals.map(t=><li key={t.worker} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"><div className="min-w-[10rem] flex-1"><p className="font-semibold text-ink [overflow-wrap:anywhere]">{t.worker}: {days(t.days)}</p><p className="text-xs text-ink-secondary [overflow-wrap:anywhere]">{range(t.first,t.last)}{t.jobs.length>0&&' · '+t.jobs.slice(0,3).join(', ')}</p></div>
    {worksToday(t)?<span className="text-sm text-ink-secondary">Hari ini sudah dicatat</span>:<><Button size="sm" variant="outline" aria-label={t.worker+' masuk hari ini'} onClick={()=>void quick(t,1)}>Masuk hari ini</Button><Button size="sm" variant="ghost" aria-label={t.worker+' setengah hari ini'} onClick={()=>void quick(t,.5)}>½ hari</Button></>}
    <a className="inline-flex h-10 w-10 items-center justify-center rounded-full text-forest hover:bg-canvas" aria-label={'Kirim total '+t.worker+' ke WhatsApp'} target="_blank" rel="noreferrer" href={share(t)}><MessageCircle size={18}/></a></li>)}</ul>}</Card>
  <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(r=>({title:String(r.values.worker),amount:days(Number(r.values.days)),detail:<>{range(String(r.values.date),String(r.values.until))}{r.values.job&&<> · {r.values.job}</>}</>}))}
   <table className="w-full text-sm"><thead className="border-b border-line bg-canvas text-xs text-ink-secondary"><tr>{tools.head}{['Nama pekerja','Dari','Sampai','Jumlah hari','Pekerjaan','Dicatat oleh'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
    <tbody className="divide-y divide-line">{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}<td className="px-4 py-3">{cell(r,'worker','Nama')}</td><td className="px-4 py-3">{cell(r,'date','Dari','date')}</td><td className="px-4 py-3">{cell(r,'until','Sampai','date')}</td><td className="px-4 py-3">{cell(r,'days','Jumlah hari','number')}</td><td className="px-4 py-3">{cell(r,'job','Pekerjaan','text',false)}</td><td className="px-4 py-3">{staffName(r.values.by)}</td>{tools.menuCell(r)}</tr>)}{!rows.length&&<tr><td colSpan={8} className="p-4 text-ink-secondary">Belum ada hari kerja.</td></tr>}</tbody></table></Card>{tools.overlay}
  <Modal open={!!draft} title={draft?.old?'Ubah hari kerja':'Catat hari kerja'} onClose={()=>{if(!busy)setDraft(null);}}>{draft&&<form className="space-y-3" onSubmit={e=>void save(e)}>{error&&<ErrorBanner message={error}/>}
   <Input label="Nama pekerja" required maxLength={200} list="nama-pekerja" placeholder="Contoh: Pak Asep, tukang" value={draft.worker} onChange={e=>setDraft({...draft,worker:e.target.value})}/><datalist id="nama-pekerja">{known.map(t=><option key={t.worker} value={t.worker}/>)}</datalist>
   <div className="grid grid-cols-2 gap-3"><Input label="Dari" type="date" required max={today} value={draft.date} onChange={e=>setDraft(dates(draft,e.target.value,draft.date===draft.until?e.target.value:draft.until))}/><Input label="Sampai" type="date" required min={draft.date} max={today} value={draft.until} onChange={e=>setDraft(dates(draft,draft.date,e.target.value))}/></div>
   <Input label="Jumlah hari" type="number" required min={0.5} step={0.5} max={workSpan(draft.date,draft.until)||undefined} value={draft.days} onChange={e=>setDraft({...draft,days:e.target.value})} hint="Kurangi hari libur. Setengah hari ditulis 0,5."/>
   <Input label="Pekerjaan (boleh kosong)" maxLength={200} placeholder="Contoh: pasang rangka meja" value={draft.job} onChange={e=>setDraft({...draft,job:e.target.value})}/>
   <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setDraft(null)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
  </form>}</Modal>
 </div>;
}
