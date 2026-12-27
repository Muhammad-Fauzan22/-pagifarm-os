import {askConfirm} from '@/components/ui/confirm';
import {useCanVisit} from '@/app/router/useVisit';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {CalendarDays, ChevronLeft, ChevronRight, Bell} from 'lucide-react';
import {db} from '@/repositories/local/db';
import {isCloud,cloudCommand} from '@/repositories/cloud/client';
import {cancelAgenda,saveAgenda} from '@/repositories/agenda';
import {agendaText,defaultReminder,MANUAL_AGENDA,mayEditAgenda,movedReminder,parseAgendaText} from '@/domain/agenda';
import {usePhone} from '@/components/ui/usePhone';
import {useApp} from '@/app/providers/AppContext';
import {getJakartaToday} from '@/utils/format';
import {jakartaDateTime,reminderTime,formatJakartaTimestamp} from '@/domain/coordination';
import {Badge,Button,CancelButton,Card,Input,Modal,Select,Textarea} from '@/components/ui';
import type {AgendaCategory,AgendaEvent} from '@/types/entities';
const labels:Record<AgendaCategory,string>={KEBUN:'Kebun',PERSONAL:'Personal',PELATIHAN:'Pelatihan',PANEN:'Panen',PENGIRIMAN:'Pengiriman',TUGAS:'Tugas'};
const categories=Object.keys(labels) as AgendaCategory[];
const wibInput=(iso?:string)=>iso?new Date(Date.parse(iso)+7*3600000).toISOString().slice(0,16):'';
const longDay=(d:string)=>new Date(d+'T12:00:00').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const dateKey=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
/** Isian satu baris. Enter atau klik di luar menyimpan, Esc membatalkan, sama seperti sel di tabel. */
function AgendaLine({label,initial='',autoFocus,keep,inputRef,onSave,onClose,className=''}:{label:string;initial?:string;autoFocus?:boolean;keep?:boolean;inputRef?:React.RefObject<HTMLInputElement>;onSave:(text:string)=>Promise<boolean>;onClose?:()=>void;className?:string}){
 const [text,setText]=useState(initial),[busy,setBusy]=useState(false),working=useRef(false);
 const commit=async()=>{
  if(working.current)return;if(!text.trim()||text.trim()===initial.trim()){onClose?.();return;}
  working.current=true;setBusy(true);const ok=await onSave(text);setBusy(false);
  // Isian yang sudah tersimpan akan hilang dari layar; kuncinya dibiarkan agar blur terakhir tidak menyimpan dua kali.
  if(!ok||keep)working.current=false;
  if(ok){if(keep)setText('');onClose?.();}
 };
 return <input ref={inputRef} autoFocus={autoFocus} aria-label={label} readOnly={busy} value={text} maxLength={140} placeholder="Contoh: 08.00 cek filter tandon" enterKeyHint="done"
  className={'w-full min-w-0 rounded border border-forest bg-surface text-ink px-2 text-sm focus:outline-none focus:ring-1 focus:ring-forest '+className}
  onChange={e=>setText(e.target.value)} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()} onBlur={()=>{if(!keep)void commit();}}
  onKeyDown={e=>{e.stopPropagation();if(e.nativeEvent.isComposing)return;if(e.key==='Enter'){e.preventDefault();void commit();}if(e.key==='Escape'){e.preventDefault();working.current=!keep;setText(initial);onClose?.();}}}/>;
}
export const DashboardCalendarWidget:React.FC=()=>{
 const allowed=useCanVisit();
 const {currentUser,can,notify}=useApp();
 const today=getJakartaToday();
 const [month,setMonth]=useState(()=>new Date(today+'T12:00:00'));
 const [selected,setSelected]=useState(today);
 const [allOf,setAllOf]=useState('');
 const [filter,setFilter]=useState<AgendaCategory|'ALL'>('ALL');
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[editing,setEditing]=useState<AgendaEvent|null>(null);
 // Sel yang sedang diisi: tanggalnya, dan agendanya bila sedang diubah.
 const [line,setLine]=useState<{day:string;id?:string;list?:boolean}|null>(null);
 const phone=usePhone(),visit=useNavigate(),quick=useRef<HTMLInputElement>(null),section=useRef<HTMLElement>(null);
 const {hash,search}=useLocation();
 useEffect(()=>{
  if(hash!=='#agenda')return;const day=new URLSearchParams(search).get('agenda');
  if(day&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&!Number.isNaN(Date.parse(day))){setSelected(day);setMonth(new Date(day+'T12:00:00'));}
  section.current?.scrollIntoView?.({block:'start'});
 },[hash,search]);
 const [form,setForm]=useState({title:'',date:today,time:'',category:'PERSONAL' as AgendaCategory,notes:'',reminder:'',useDefault:true});
 const [lead,setLead]=useState(''),[leadUnit,setLeadUnit]=useState('60'),[configOpen,setConfigOpen]=useState(false);
 const entries=useLiveQuery(()=>db.agendaEvents.toArray(),[]);
 const cycles=useLiveQuery(()=>db.plantingCycles.toArray(),[]);
 const sales=useLiveQuery(()=>db.salesOrders.toArray(),[]);
 const tasks=useLiveQuery(()=>db.tasks.toArray(),[]);
 const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const defaultLead=settings?.reminderLeadMinutes;
 const all=useMemo(()=>{
   const list:AgendaEvent[]=(entries||[]).filter(e=>!e.cancelledAt&&(e.category!=='PERSONAL'||e.creatorId===currentUser.id));
   if(can('forecast.view')) for(const c of cycles||[])if(c.originalEstimatedHarvestDate&&!c.isArchived&&!['SELESAI','GAGAL'].includes(c.status))list.push({id:'cycle-'+c.id,date:c.originalEstimatedHarvestDate,title:'Estimasi panen '+c.varietyNameSnapshot+' · '+c.batchCode,category:'PANEN',creatorId:'',linkPath:'/estimasi-panen'});
   if(can('sales.view'))for(const s of sales||[])if(s.deliveryDate&&!['DIBATALKAN','SELESAI'].includes(s.orderStatus))list.push({id:'delivery-'+s.id,date:s.deliveryDate,title:'Pengiriman '+s.orderCode,category:'PENGIRIMAN',creatorId:'',linkPath:'/penjualan'});
   if(can('tasks.view'))for(const t of tasks||[])if(!['SELESAI','DIBATALKAN'].includes(t.status)&&(can('tasks.manage')||t.assignedToId===currentUser.id))list.push({id:'task-'+t.id,date:t.dueDate,time:t.dueTime,title:t.title,category:'TUGAS',creatorId:'',linkPath:'/tugas',reminderAt:t.reminderAt});
   return list.filter(e=>filter==='ALL'||e.category===filter).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
 },[entries,cycles,sales,tasks,currentUser.id,can,filter]);
 const first=new Date(month.getFullYear(),month.getMonth(),1);
 const blanks=(first.getDay()+6)%7;
 const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const cells=Array.from({length:blanks+count},(_,i)=>i<blanks?null:dateKey(new Date(month.getFullYear(),month.getMonth(),i-blanks+1)));
 const days=all.filter(e=>e.date===selected);
 const chooseMonth=(d:number)=>{const m=new Date(month.getFullYear(),month.getMonth()+d,1);setMonth(m);setSelected(dateKey(m));};
 const manage=can('agenda.manage'),kinds:readonly AgendaCategory[]=manage?MANUAL_AGENDA:['PERSONAL'];
 const kind:AgendaCategory=filter!=='ALL'&&kinds.includes(filter)?filter:kinds[0];
 const mayEdit=(e:AgendaEvent)=>mayEditAgenda(e,currentUser,manage);
 const add=()=>{setEditing(null);setForm({title:'',date:selected,time:'',category:kind,notes:'',reminder:'',useDefault:true});setOpen(true);};
 const openForm=(e:AgendaEvent)=>{setEditing(e);setForm({title:e.title,date:e.date,time:e.time??'',category:e.category,notes:e.notes??'',reminder:wibInput(e.reminderAt),useDefault:false});setOpen(true);};
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();if(busy)return;setBusy(true);
  try{
   const same=editing&&form.reminder===wibInput(editing.reminderAt);
   const at=same?movedReminder(editing,form.date,form.time||undefined):form.reminder?jakartaDateTime(...form.reminder.split('T') as [string,string]):undefined;
   await saveAgenda({title:form.title,date:form.date,time:form.time,category:form.category,notes:form.notes,reminderAt:at??(form.useDefault?defaultReminder(form.date,form.time,defaultLead):undefined)},currentUser.id,editing?.id);
   setSelected(form.date);setMonth(new Date(form.date+'T12:00:00'));setOpen(false);notify(editing?'Agenda diperbarui.':'Agenda tersimpan.');
  }catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}
 };
 const saveLine=async(text:string,day:string,old?:AgendaEvent)=>{
  try{
   const {title,time}=parseAgendaText(text);
   await saveAgenda({title,date:day,time,category:old?.category??kind,notes:old?.notes,reminderAt:old?movedReminder(old,day,time):defaultReminder(day,time,defaultLead)},currentUser.id,old?.id);
   notify(old?'Agenda diperbarui.':'Agenda tersimpan.');return true;
  }catch(e){notify((e as Error).message,'error');return false;}
 };
 const write=(day:string)=>{setSelected(day);if(phone)quick.current?.focus();else setLine({day});};
 const edit=(e:AgendaEvent,list=false)=>{
  setSelected(e.date);
  if(mayEdit(e))setLine({day:e.date,id:e.id,list:list||phone});
  else if(e.linkPath&&allowed(e.linkPath))visit(e.linkPath);
  else notify('Agenda ini hanya bisa diubah oleh pembuatnya atau pengelola agenda.','error');
 };
 const saveConfig=async(e:React.FormEvent)=>{e.preventDefault();try{const v=lead.trim()===''?null:Number(lead)*Number(leadUnit);if(v!==null&&(!Number.isInteger(v)||v<0||v>525600))throw new Error('Pengingat harus 0–525600 menit.');if(isCloud)await cloudCommand('setReminderLead',[v]);else if(settings)await db.settings.update(settings.id,{reminderLeadMinutes:v});setConfigOpen(false);notify('Pengaturan pengingat disimpan.');}catch(e){notify((e as Error).message,'error');}};
 const cancel=async(id:string)=>{if(!await askConfirm('Batalkan agenda ini?','Batalkan agenda',true))return;try{await cancelAgenda(id);notify('Agenda dibatalkan.');}catch(e){notify((e as Error).message,'error');}};
 const activeReminder=(e:AgendaEvent)=>{const at=e.reminderAt||(defaultLead!=null?reminderTime(e.date,e.time||'23:59',defaultLead):undefined);return at&&Date.parse(at)<=Date.now()&&Date.parse(jakartaDateTime(e.date,e.time||'23:59'))>=Date.now();};
 const byDay=new Map<string,AgendaEvent[]>();for(const e of all)byDay.set(e.date,[...(byDay.get(e.date)??[]),e]);
 return <Card className="min-w-0"><section ref={section} id="agenda" className="scroll-mt-24 space-y-3">
 <header className="flex flex-wrap items-center justify-between gap-2">
  <h2 className="flex items-center gap-2 font-semibold text-base"><CalendarDays className="w-5 h-5 text-forest"/> Kalender Agenda</h2>
  <div className="flex flex-wrap items-center gap-1.5">
   <Button size="sm" variant="ghost" onClick={()=>chooseMonth(-1)} aria-label="Bulan sebelumnya"><ChevronLeft className="w-4 h-4"/></Button><strong className="text-sm">{month.toLocaleDateString('id-ID',{month:'long',year:'numeric'})}</strong><Button size="sm" variant="ghost" onClick={()=>chooseMonth(1)} aria-label="Bulan berikutnya"><ChevronRight className="w-4 h-4"/></Button>
   <Button size="sm" variant="outline" onClick={()=>{setSelected(today);setMonth(new Date(today+'T12:00:00'));}}>Hari ini</Button>
   <select aria-label="Jenis agenda yang ditampilkan" value={filter} onChange={e=>setFilter(e.target.value as AgendaCategory|'ALL')} className="min-h-[36px] rounded-input border border-line bg-surface px-2 text-xs text-ink"><option value="ALL">Semua jenis</option>{categories.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select>
   {currentUser.role==='OWNER'&&<Button size="sm" variant="outline" onClick={()=>{setLead(defaultLead==null?'':String(defaultLead));setLeadUnit('1');setConfigOpen(true);}}><Bell className="w-4 h-4"/> Pengingat</Button>}
  </div>
 </header>
 <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
 <div className="grid grid-cols-7 gap-1 content-start text-xs">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d=><span key={d} className="text-center text-ink-muted">{d}</span>)}{cells.map((d,i)=>{
  if(!d)return <span key={'empty'+i}/>;
  const found=byDay.get(d)??[],own=(e:AgendaEvent)=>!!e.creatorId&&!e.source;
  // Tulisan tangan didahulukan di kotak supaya tidak tertutup jadwal otomatis.
  const list=[...found.filter(own),...found.filter(e=>!own(e))],active=selected===d,typing=line?.day===d&&!line.list?line:null;
  return <div key={d} data-day={d} onClick={()=>setSelected(d)} onDoubleClick={()=>write(d)}
   className={'relative min-w-0 min-h-[48px] sm:min-h-[60px] touch-manipulation cursor-pointer select-none rounded-lg border p-1 '+(active?'border-forest bg-forest-surface ring-1 ring-forest':d===today?'border-forest':'border-line hover:bg-canvas')}>
   <button type="button" aria-pressed={active} aria-label={longDay(d)+', '+list.length+' agenda'} title="Klik dua kali untuk mengisi agenda" onKeyDown={e=>{if(e.key==='F2'||(e.key==='Enter'&&active)){e.preventDefault();write(d);}}}
    className={'absolute inset-0 !min-w-0 !min-h-0 flex justify-center pt-1 sm:static sm:block sm:w-full sm:pt-0 sm:text-left text-sm leading-5 '+(d===today?'font-bold text-forest':'text-ink')}>{Number(d.slice(8))}</button>
   {list.length>0&&<span aria-hidden="true" className="sm:hidden flex justify-center gap-0.5 pt-6">{list.slice(0,3).map(e=><i key={e.id} className="h-1.5 w-1.5 rounded-full bg-forest"/>)}</span>}
   <div className="hidden sm:block space-y-0.5">{(typing?.id?list.filter((e,n)=>n<1||e.id===typing.id):list.slice(0,list.length>2&&!typing?1:2)).map(e=>typing?.id===e.id?<AgendaLine key={e.id} autoFocus label={'Ubah agenda '+e.title} initial={agendaText(e)} className="h-7 text-xs" onSave={t=>saveLine(t,d,e)} onClose={()=>setLine(null)}/>:
     <div key={e.id} title={agendaText(e)} onDoubleClick={x=>{if(mayEdit(e)){x.stopPropagation();edit(e);}}} className="truncate rounded bg-canvas px-1 text-xs leading-5 text-ink">{agendaText(e)}</div>)}
    {list.length>2&&!typing&&<div className="px-1 text-xs text-ink-muted">+{list.length-1} lagi</div>}
    {typing&&!typing.id&&<AgendaLine autoFocus label={'Agenda baru '+longDay(d)} className="h-7 text-xs" onSave={t=>saveLine(t,d)} onClose={()=>setLine(null)}/>}</div>
  </div>;})}</div>
 <div className="min-w-0 space-y-2 border-t border-line pt-3 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0"><h3 className="font-semibold text-sm">{longDay(selected)}</h3>
  <AgendaLine keep inputRef={quick} label={'Tambah agenda '+longDay(selected)} className="h-11 sm:h-9 border-line" onSave={t=>saveLine(t,selected)}/>
  <p className="text-xs text-ink-secondary">Tekan Enter untuk menyimpan sebagai {labels[kind]}. <button type="button" className="font-medium text-forest underline" onClick={add}>Isi lengkap</button></p>
  {!days.length?<p className="text-sm text-ink-muted">Belum ada agenda pada tanggal ini.</p>:<div className="divide-y divide-line">{(allOf===selected?days:days.slice(0,3)).map(e=><div key={e.id} className="py-2 min-w-0 touch-manipulation" onDoubleClick={()=>edit(e,true)}>
   {line?.list&&line.id===e.id?<AgendaLine autoFocus label={'Ubah agenda '+e.title} initial={agendaText(e)} className="h-11 sm:h-9" onSave={t=>saveLine(t,e.date,e)} onClose={()=>setLine(null)}/>:<p className="text-sm font-medium break-words">{e.title}</p>}
   <p className="text-xs text-ink-muted">{labels[e.category]} · {e.time?e.time.replace(':','.')+' WIB':'Sepanjang hari'}{e.reminderAt?' · pengingat '+formatJakartaTimestamp(e.reminderAt):''}</p>{activeReminder(e)&&<Badge tone="warning">Pengingat</Badge>}{e.notes&&<p className="text-xs break-words">{e.notes}</p>}
   {mayEdit(e)?<div className="flex gap-4 text-xs font-medium"><button type="button" className="min-h-[36px] text-forest hover:underline" onClick={()=>openForm(e)}>Ubah</button><button type="button" className="min-h-[36px] text-status-danger hover:underline" onClick={()=>cancel(e.id)}>Batalkan</button></div>
    :e.linkPath&&allowed(e.linkPath)?<Link to={e.linkPath} className="inline-flex min-h-[36px] items-center text-xs text-forest font-medium hover:underline">Buka halamannya</Link>:null}</div>)}{days.length>3&&allOf!==selected&&<button type="button" className="min-h-[40px] w-full pt-2 text-left text-xs font-medium text-forest hover:underline" onClick={()=>setAllOf(selected)}>Lihat semua ({days.length})</button>}</div>}</div>
 </div></section>
 <Modal open={open} onClose={()=>setOpen(false)} title={editing?'Ubah agenda':'Tambah agenda'} maxWidth="md"><form onSubmit={save} className="space-y-3"><Input label="Judul agenda" value={form.title} placeholder="Contoh: Pemeriksaan filter tandon" onChange={e=>setForm({...form,title:e.target.value})} required/><Select label="Kategori" value={form.category} onChange={e=>setForm({...form,category:e.target.value as AgendaCategory})} options={kinds.map(c=>({value:c,label:labels[c]}))}/><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Input type="date" label="Tanggal" required value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/><Input type="time" label="Jam (WIB, opsional)" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></div><Textarea label="Catatan" placeholder="Informasi tambahan (opsional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/><Input type="datetime-local" label="Waktu pengingat khusus (WIB, opsional)" value={form.reminder} onChange={e=>setForm({...form,reminder:e.target.value})}/>{defaultLead!=null&&!form.reminder&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.useDefault} onChange={e=>setForm({...form,useDefault:e.target.checked})}/> Ingatkan {defaultLead} menit sebelumnya</label>}<p className="text-xs text-ink-muted">Agenda personal hanya dapat dilihat pemilik catatan. Pengingat muncul di aplikasi saat aplikasi terbuka dan terhubung internet.</p><div className="flex justify-end gap-2"><CancelButton onClick={()=>setOpen(false)}>Batal</CancelButton><Button type="submit" disabled={busy}>Simpan agenda</Button></div></form></Modal>
 <Modal open={configOpen} onClose={()=>setConfigOpen(false)} title="Pengaturan pengingat" maxWidth="sm"><form onSubmit={saveConfig} className="space-y-3"><p className="text-sm text-ink-secondary">Tentukan jarak waktu pengingat sebelum agenda. Kosongkan bila tidak perlu pengingat otomatis.</p><div className="grid grid-cols-2 gap-3"><Input type="number" min="0" step="1" label="Jarak waktu" value={lead} placeholder="Contoh: 2" onChange={e=>setLead(e.target.value)}/><Select label="Satuan" value={leadUnit} onChange={e=>setLeadUnit(e.target.value)} options={[{value:'1',label:'Menit'},{value:'60',label:'Jam'},{value:'1440',label:'Hari'}]}/></div><Button type="submit">Simpan pengaturan</Button></form></Modal>
 </Card>;
};
