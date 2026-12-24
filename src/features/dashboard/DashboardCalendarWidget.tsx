import {useCanVisit} from '@/app/router/useVisit';
import React,{useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {useLiveQuery} from 'dexie-react-hooks';
import {CalendarDays, ChevronLeft, ChevronRight, Bell, Plus} from 'lucide-react';
import {db} from '@/repositories/local/db';
import {isCloud,cloudCommand} from '@/repositories/cloud/client';
import {useApp} from '@/app/providers/AppContext';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {jakartaDateTime,reminderTime,formatJakartaTimestamp} from '@/domain/coordination';
import {Badge,Button,Card,Input,Modal,Select,Textarea} from '@/components/ui';
import type {AgendaCategory,AgendaEvent} from '@/types/entities';
const labels:Record<AgendaCategory,string>={KEBUN:'Kebun',PERSONAL:'Personal',PELATIHAN:'Pelatihan',PANEN:'Panen',PENGIRIMAN:'Pengiriman',TUGAS:'Tugas'};
const categories=Object.keys(labels) as AgendaCategory[];
const dateKey=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
export const DashboardCalendarWidget:React.FC=()=>{
 const allowed=useCanVisit();
 const {currentUser,can,notify}=useApp();
 const today=getJakartaToday();
 const [month,setMonth]=useState(()=>new Date(today+'T12:00:00'));
 const [selected,setSelected]=useState(today);
 const [allOf,setAllOf]=useState('');
 const [filter,setFilter]=useState<AgendaCategory|'ALL'>('ALL');
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false);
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
 const add=()=>{setForm({title:'',date:selected,time:'',category:can('agenda.manage')?'KEBUN':'PERSONAL',notes:'',reminder:'',useDefault:true});setOpen(true);};
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();setBusy(true);
  try{
   const custom=form.reminder?jakartaDateTime(...form.reminder.split('T') as [string,string]):undefined;
   const defaultAt=defaultLead!=null&&form.useDefault?reminderTime(form.date,form.time||'23:59',defaultLead):undefined;
   const at=custom||(defaultAt&&Date.parse(defaultAt)>Date.now()?defaultAt:undefined);
   if(at&&(Date.parse(at)<=Date.now()||Date.parse(at)>Date.parse(jakartaDateTime(form.date,form.time||'23:59'))))throw new Error('Pengingat harus di masa depan dan tidak melampaui agenda.');
   const r={title:form.title.trim(),date:form.date,time:form.time||undefined,category:form.category,notes:form.notes||undefined,reminderAt:at};
   if(!r.title)throw new Error('Isi judul agenda.');
   if(isCloud)await cloudCommand('saveAgenda',[r]);else await db.agendaEvents.add({...r,id:crypto.randomUUID(),creatorId:currentUser.id});
   setSelected(form.date);setMonth(new Date(form.date+'T12:00:00'));setOpen(false);notify('Agenda tersimpan.');
  }catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}
 };
 const saveConfig=async(e:React.FormEvent)=>{e.preventDefault();try{const v=lead.trim()===''?null:Number(lead)*Number(leadUnit);if(v!==null&&(!Number.isInteger(v)||v<0||v>525600))throw new Error('Pengingat harus 0–525600 menit.');if(isCloud)await cloudCommand('setReminderLead',[v]);else if(settings)await db.settings.update(settings.id,{reminderLeadMinutes:v});setConfigOpen(false);notify('Pengaturan pengingat disimpan.');}catch(e){notify((e as Error).message,'error');}};
 const cancel=async(id:string)=>{if(!window.confirm('Batalkan agenda ini?'))return;try{if(isCloud)await cloudCommand('cancelAgenda',[id]);else await db.agendaEvents.update(id,{cancelledAt:new Date().toISOString()});notify('Agenda dibatalkan.');}catch(e){notify((e as Error).message,'error');}};
 const activeReminder=(e:AgendaEvent)=>{const at=e.reminderAt||(defaultLead!=null?reminderTime(e.date,e.time||'23:59',defaultLead):undefined);return at&&Date.parse(at)<=Date.now()&&Date.parse(jakartaDateTime(e.date,e.time||'23:59'))>=Date.now();};
 return <Card className="space-y-4 min-w-0"><section id="agenda" className="scroll-mt-24 space-y-3">
 <header className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-semibold text-base"><CalendarDays className="w-5 h-5 text-forest"/> Kalender Agenda</h2><div className="flex flex-wrap gap-2">{currentUser.role==='OWNER'&&<Button size="sm" variant="outline" onClick={()=>{setLead(defaultLead==null?'':String(defaultLead));setLeadUnit('1');setConfigOpen(true);}}><Bell className="w-4 h-4"/> Pengingat</Button>}<Button size="sm" onClick={add}><Plus className="w-4 h-4"/> Agenda</Button></div></header>
 <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-1"><Button size="sm" variant="ghost" onClick={()=>chooseMonth(-1)} aria-label="Bulan sebelumnya"><ChevronLeft className="w-4 h-4"/></Button><strong className="text-sm">{month.toLocaleDateString('id-ID',{month:'long',year:'numeric'})}</strong><Button size="sm" variant="ghost" onClick={()=>chooseMonth(1)} aria-label="Bulan berikutnya"><ChevronRight className="w-4 h-4"/></Button></div><Button size="sm" variant="outline" onClick={()=>{setSelected(today);setMonth(new Date(today+'T12:00:00'));}}>Hari ini</Button></div>
 <div className="flex flex-wrap gap-1.5">{(['ALL',...categories] as const).map(c=><button key={c} className={'px-2 py-1.5 rounded-md text-xs border '+(filter===c?'bg-forest text-on-brand border-forest':'border-line text-ink-secondary')} onClick={()=>setFilter(c)}>{c==='ALL'?'Semua':labels[c]}</button>)}</div>
 <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-muted">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d=><span key={d}>{d}</span>)}{cells.map((d,i)=>{const n=all.filter(e=>e.date===d).length;return d?<button key={d} type="button" aria-pressed={selected===d} aria-label={d+', '+n+' agenda'} onClick={()=>setSelected(d)} className={'min-w-0 min-h-[44px] rounded-lg border flex flex-col items-center justify-center text-sm '+(selected===d?'bg-forest text-on-brand border-forest':d===today?'border-forest text-forest':'border-line text-ink hover:bg-canvas')}><span>{Number(d.slice(8))}</span>{n>0&&<span className={'text-[10px] leading-none '+(selected===d?'text-on-brand':'text-forest')}>{n} agenda</span>}</button>:<span key={'empty'+i}/>;})}</div>
 <div className="border-t border-line pt-3"><h3 className="font-semibold text-sm mb-2">{formatDateShort(selected)} · {days.length} agenda</h3>{!days.length?<p className="text-sm text-ink-muted">Belum ada agenda pada tanggal ini.</p>:<div className="divide-y divide-line">{(allOf===selected?days:days.slice(0,5)).map(e=><div key={e.id} className="py-2 flex items-start justify-between gap-2 min-w-0"><div className="min-w-0"><div className="flex flex-wrap gap-1 items-center"><Badge tone="neutral">{labels[e.category]}</Badge>{activeReminder(e)&&<Badge tone="warning">Pengingat</Badge>}<p className="min-w-0 text-sm font-medium break-words">{e.title}</p></div><p className="text-xs text-ink-muted">{e.time?e.time+' WIB':'Sepanjang hari'}{e.reminderAt?' · pengingat '+formatJakartaTimestamp(e.reminderAt):''}</p>{e.notes&&<p className="text-xs break-words">{e.notes}</p>}</div>{e.linkPath&&allowed(e.linkPath)?<Link to={e.linkPath!} className="text-xs text-forest font-medium shrink-0 py-2">Detail →</Link>:!e.source&&e.creatorId&&(e.category==='PERSONAL'?e.creatorId===currentUser.id:can('agenda.manage'))?<Button size="sm" variant="ghost" onClick={()=>cancel(e.id)}>Batalkan</Button>:null}</div>)}{days.length>5&&allOf!==selected&&<button type="button" className="min-h-[40px] w-full pt-2 text-left text-xs font-medium text-forest hover:underline" onClick={()=>setAllOf(selected)}>Lihat semua ({days.length})</button>}</div>}</div>
 </section>
 <Modal open={open} onClose={()=>setOpen(false)} title="Tambah agenda" maxWidth="md"><form onSubmit={save} className="space-y-3"><Input label="Judul agenda" value={form.title} placeholder="Contoh: Pemeriksaan filter tandon" onChange={e=>setForm({...form,title:e.target.value})} required/><Select label="Kategori" value={form.category} onChange={e=>setForm({...form,category:e.target.value as AgendaCategory})} options={(can('agenda.manage')?['KEBUN','PERSONAL','PANEN','PENGIRIMAN']:['PERSONAL']).map(c=>({value:c,label:labels[c as AgendaCategory]}))}/><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Input type="date" label="Tanggal" required value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/><Input type="time" label="Jam (WIB, opsional)" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></div><Textarea label="Catatan" placeholder="Informasi tambahan (opsional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/><Input type="datetime-local" label="Waktu pengingat khusus (WIB, opsional)" value={form.reminder} onChange={e=>setForm({...form,reminder:e.target.value})}/>{defaultLead!=null&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.useDefault} onChange={e=>setForm({...form,useDefault:e.target.checked})}/> Gunakan pengingat default ({defaultLead} menit sebelumnya) jika tidak ada waktu khusus</label>}<p className="text-xs text-ink-muted">Agenda personal hanya dapat dilihat pemilik catatan. Pengingat muncul di aplikasi saat aplikasi terbuka dan terhubung internet.</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setOpen(false)}>Batal</Button><Button type="submit" disabled={busy}>Simpan agenda</Button></div></form></Modal>
 <Modal open={configOpen} onClose={()=>setConfigOpen(false)} title="Pengaturan pengingat Owner" maxWidth="sm"><form onSubmit={saveConfig} className="space-y-3"><p className="text-sm text-ink-secondary">Tentukan jarak waktu pengingat sebelum agenda. Kosongkan untuk menonaktifkan default.</p><div className="grid grid-cols-2 gap-3"><Input type="number" min="0" step="1" label="Jarak waktu" value={lead} placeholder="Contoh: 2" onChange={e=>setLead(e.target.value)}/><Select label="Satuan" value={leadUnit} onChange={e=>setLeadUnit(e.target.value)} options={[{value:'1',label:'Menit'},{value:'60',label:'Jam'},{value:'1440',label:'Hari'}]}/></div><Button type="submit">Simpan pengaturan</Button></form></Modal>
 </Card>;
};
