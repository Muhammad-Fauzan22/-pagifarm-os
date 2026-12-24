import {useState} from 'react';
import {CheckCheck,Coins} from 'lucide-react';
import {MoreFields} from '@/components/ui/MoreFields';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {saveBookingTx,finishBookingTx,setTrainingPackageTx} from '@/repositories/local/store';
import {useApp} from '@/app/providers/AppContext';
import {facilities,bookingTotal,type BookingInput,type TrainingPackage} from '@/domain/commercialWorkflow';
import {Button,Card,Input,Select,Textarea,Modal,ErrorBanner,Badge} from '@/components/ui';
import {addCalendarDays,formatCurrency,formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
import type {TrainingEvent} from '@/types/entities';
import {printInvoice} from '@/services/reporting/printInvoice';
import type {TrainingInvoiceKind} from '@/domain/invoiceDocument';
type Facility=typeof facilities[number];
function FacilityChecks({chosen,onChange}:{chosen:Facility[];onChange:(a:Facility[])=>void}){
 return <fieldset className="space-y-2"><legend className="font-medium">Fasilitas & materi invoice</legend><div className="grid sm:grid-cols-2 gap-2">{facilities.map(f=><label key={f} className="flex gap-2 text-sm items-center"><input type="checkbox" checked={chosen.includes(f)} onChange={e=>onChange(e.target.checked?[...chosen,f]:chosen.filter(x=>x!==f))}/>{f}</label>)}</div></fieldset>;
}
const blank=():BookingInput=>({id:generateId(),expectedUpdatedAt:null,customerId:'',packageId:null,title:'',syllabus:'',bookingDate:getJakartaToday(),eventDate:'',participants:1,companions:0,basis:'peserta',priceIdr:0,facilities:[],dpRequiredIdr:0,dpDueDate:'',dueDate:''});
/** Tenggat DP seminggu sebelum acara dan pelunasan di hari acara, kecuali sudah diubah sendiri. */
const deadlines=(booking:string,event:string)=>{const week=event?addCalendarDays(event,-7):'';return {dpDueDate:week&&week<booking?booking:week,dueDate:event};};
const withEventDate=(f:BookingInput,eventDate:string):BookingInput=>{const auto=deadlines(f.bookingDate,f.eventDate),next=deadlines(f.bookingDate,eventDate);
 return {...f,eventDate,dpDueDate:!f.dpDueDate||f.dpDueDate===auto.dpDueDate?next.dpDueDate:f.dpDueDate,dueDate:!f.dueDate||f.dueDate===auto.dueDate?next.dueDate:f.dueDate};};
export function TrainingMaster(){
 const {currentUser,can,notify}=useApp();const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [pkg,setPkg]=useState<TrainingPackage|null>(null),[stamp,setStamp]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const open=(p:TrainingPackage)=>{setPkg(p);setStamp(settings?.updatedAt??'');setError('');};
 const packages=settings?.trainingPackages??[];
 const save=async(p:TrainingPackage)=>{const now=await db.settings.toCollection().first();await setTrainingPackageTx({expectedUpdatedAt:now?.updatedAt??'',pkg:p},currentUser);};
 const create=()=>open({id:generateId(),name:'',syllabus:'',basis:'peserta',priceIdr:0,facilities:[],active:true});
 const tools=useRowTools<TrainingPackage>({name:'Paket pelatihan',rows:packages,id:p=>p.id,label:p=>p.name,open,create,duplicate:p=>open({...p,id:generateId(),name:p.name+' (salinan)'}),
  remove:{verb:'Arsipkan',askReason:false,note:'Paket tidak bisa dipilih lagi pada booking baru. Booking lama tidak berubah.',blocked:p=>p.active?undefined:'Sudah diarsipkan.',run:p=>save({...p,active:false})}});
 if(!can('training.manage'))return null;
 return <><Card padding="none"><div className="flex justify-between gap-2 items-center p-4"><h2 className="font-semibold">Master Paket Pelatihan</h2><Button disabled={!settings} onClick={create}>Tambah paket</Button></div>
 <div className="overflow-x-auto">{tools.bar}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Nama paket','Harga','Tarif','Fasilitas','Status'].map(h=><th key={h} className="text-left px-4 py-3 font-medium">{h}</th>)}{tools.menuHead}</tr></thead><tbody className="divide-y divide-line">{tools.view.map(p=><tr key={p.id} {...tools.rowProps(p)}>{tools.cell(p)}
  <td className="px-4 py-3"><InlineEditableCell label={'Nama paket '+p.name} value={p.name} editable onSave={v=>save({...p,name:v.trim()})}/></td>
  <td className="px-4 py-3"><InlineEditableCell label={'Harga '+p.name} value={p.priceIdr} kind="number" min={0} step={1} editable onSave={v=>save({...p,priceIdr:Number(v)})}>{formatCurrency(p.priceIdr)}</InlineEditableCell></td>
  <td className="px-4 py-3"><InlineEditableCell label={'Tarif '+p.name} value={p.basis} options={[{value:'peserta',label:'Per peserta'},{value:'paket',label:'Per paket'}]} editable onSave={v=>save({...p,basis:v as TrainingPackage['basis']})}>{p.basis==='peserta'?'Per peserta':'Per paket'}</InlineEditableCell></td>
  <td className="px-4 py-3">{p.facilities.length?p.facilities.length+' pilihan':'—'}</td>
  <td className="px-4 py-3"><InlineEditableCell label={'Status '+p.name} value={p.active?'1':'0'} options={[{value:'1',label:'Aktif'},{value:'0',label:'Arsip'}]} editable onSave={v=>save({...p,active:v==='1'})}>{p.active?'Aktif':'Arsip'}</InlineEditableCell></td>{tools.menuCell(p)}</tr>)}{!packages.length&&<tr><td colSpan={7} className="p-4 text-ink-secondary">Belum ada paket.</td></tr>}</tbody></table></div></Card>{tools.overlay}
 <Modal open={!!pkg} onClose={()=>{if(!busy)setPkg(null);}} title="Master paket">{pkg&&<form className="space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await setTrainingPackageTx({expectedUpdatedAt:stamp,pkg},currentUser);notify('Master paket tersimpan.');setPkg(null);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{error&&<ErrorBanner message={error}/>}<Input label="Nama paket" required value={pkg.name} onChange={e=>setPkg({...pkg,name:e.target.value})}/><Textarea label="Silabus" value={pkg.syllabus} onChange={e=>setPkg({...pkg,syllabus:e.target.value})}/><Select label="Tarif" value={pkg.basis} options={[{value:'peserta',label:'Per peserta'},{value:'paket',label:'Per paket'}]} onChange={e=>setPkg({...pkg,basis:e.target.value as TrainingPackage['basis']})}/><Input label="Harga (Rp)" type="number" min="0" step="1" required value={pkg.priceIdr} onChange={e=>setPkg({...pkg,priceIdr:Number(e.target.value)})}/><FacilityChecks chosen={pkg.facilities} onChange={facilities=>setPkg({...pkg,facilities})}/><label className="flex gap-2"><input type="checkbox" checked={pkg.active} onChange={e=>setPkg({...pkg,active:e.target.checked})}/> Aktif (hapus centang untuk arsip)</label><Button type="submit" disabled={busy}>Simpan paket</Button></form>}</Modal></>;
}
export function BookingPanel(){
 const {currentUser,can,notify}=useApp();
 const events=useLiveQuery(()=>db.trainingEvents.toArray(),[])??[],customers=useLiveQuery(()=>db.customers.toArray(),[])??[],invoices=useLiveQuery(()=>db.invoices.toArray(),[])??[],settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [form,setForm]=useState<BookingInput|null>(null),[close,setClose]=useState<{event:TrainingEvent;cancel:boolean;reason:string;expenseIdr:number;teamFeeIdr:number;marketingBudgetIdr:number;primarySharePct:number}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const active=events.filter(e=>e.booking&&!e.archivedAt).sort((a,b)=>a.eventDate.localeCompare(b.eventDate));
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(!form||busy)return;setBusy(true);setError('');try{await saveBookingTx(form,currentUser);setForm(null);notify('Booking, faktur dan agenda tersimpan.');}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const manage=can('training.manage'),invoiceOf=(e:TrainingEvent)=>invoices.find(i=>i.id===e.booking!.invoiceId);
 const fieldsOf=(e:TrainingEvent):BookingInput=>{const {invoiceId,status,...fields}=e.booking!;void invoiceId;void status;return {...fields,expectedUpdatedAt:e.updatedAt??''};};
 const saveCell=async(e:TrainingEvent,patch:Partial<BookingInput>)=>{await saveBookingTx({...fieldsOf(e),...patch},currentUser);};
 const openClose=(e:TrainingEvent)=>{setError('');setClose({event:e,cancel:false,reason:'',expenseIdr:e.expenseIdr??0,teamFeeIdr:e.teamFeeIdr??0,marketingBudgetIdr:e.marketingBudgetIdr??0,primarySharePct:e.booking!.status==='COMPLETED'?e.primarySharePct:60});};
 const create=()=>{setError('');setForm(blank());};
 const tools=useRowTools<TrainingEvent>({name:'Booking pelatihan', date:e=>e.eventDate, future:true,rows:active,id:e=>e.id,label:e=>e.title,
  open:manage?e=>{if(e.booking!.status==='BOOKED'){setError('');setForm(fieldsOf(e));}else if(e.booking!.status==='COMPLETED')openClose(e);else notify('Booking ini sudah dibatalkan.','info');}:undefined,
  create:manage?create:undefined,duplicate:manage?e=>{setError('');setForm({...fieldsOf(e),id:generateId(),expectedUpdatedAt:null,bookingDate:getJakartaToday(),eventDate:'',dpDueDate:'',dueDate:''});}:undefined,
  actions:e=>manage&&e.booking!.status==='BOOKED'?[{label:'Tandai sudah terlaksana…',icon:<CheckCheck size={16}/>,run:()=>openClose(e)}]:manage&&e.booking!.status==='COMPLETED'?[{label:'Koreksi biaya…',icon:<Coins size={16}/>,run:()=>openClose(e)}]:[],
  remove:manage?{verb:'Batalkan',note:'Tagihan dan jadwalnya di agenda ikut dibatalkan. Riwayat tetap tersimpan.',
   blocked:e=>e.booking!.status==='COMPLETED'?'Pelatihan sudah terlaksana.':e.booking!.status==='CANCELLED'?'Sudah dibatalkan.':invoiceOf(e)?.paidAmountIdr?{text:'Booking ini sudah dibayar. Batalkan dulu pembayarannya di Riwayat Pembayaran.',to:'/piutang',toLabel:'Buka Piutang'}:undefined,
   run:(e,reason)=>finishBookingTx({id:e.id,expectedUpdatedAt:e.updatedAt??'',cancel:true,reason,expenseIdr:0,teamFeeIdr:0,marketingBudgetIdr:0,primarySharePct:60},currentUser)}:undefined});
 return <div className="space-y-4"><Card padding="none"><div className="flex justify-between gap-2 items-center p-4 pb-1"><h2 className="font-semibold">Booking & agenda pelatihan</h2>{manage&&<Button onClick={create}>Booking baru</Button>}</div><p className="text-xs text-ink-secondary px-4 pb-3">Pembayaran DP dan pelunasan dicatat di menu Piutang. Setelah pelatihan selesai, klik kanan lalu pilih "Tandai sudah terlaksana".</p>
 <div className="overflow-x-auto">{tools.bar}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Kegiatan','Invoice','Tanggal','Pelanggan','Peserta','Pendamping','Tagihan','DP','Tenggat DP','Dibayar','Status'].map(h=><th key={h} className="text-left px-3 py-3 font-medium">{h}</th>)}{tools.menuHead}</tr></thead><tbody className="divide-y divide-line">{tools.view.map(e=>{const b=e.booking!,inv=invoiceOf(e),c=customers.find(x=>x.id===b.customerId),edit=manage&&b.status==='BOOKED';return <tr key={e.id} {...tools.rowProps(e)}>{tools.cell(e)}
  <td className="px-3 py-2"><InlineEditableCell label={'Kegiatan '+e.title} value={e.title} editable={edit} onSave={v=>saveCell(e,{title:v.trim()})}/></td>
  <td className="px-3 py-2"><div className="flex gap-1">{inv&&([['PEMESANAN','Booking'],...(b.dpRequiredIdr?[['DP','DP']]:[]),['PELUNASAN','Pelunasan']] as [TrainingInvoiceKind,string][]).map(([kind,text])=><Button key={kind} size="sm" variant="outline" aria-label={'Unduh invoice '+text+' '+e.title} title={'Unduh invoice '+text+' (PDF)'} onClick={()=>void printInvoice({invoice:inv,customer:c,event:e,kind}).catch(err=>notify(err.message,'error'))}>{text}</Button>)}</div></td>
  <td className="px-3 py-2"><InlineEditableCell label={'Tanggal '+e.title} value={e.eventDate} kind="date" editable={edit} onSave={v=>saveCell(e,{eventDate:v})}>{formatDateShort(e.eventDate)}</InlineEditableCell></td>
  <td className="px-3 py-2">{c?.name??'—'}</td>
  <td className="px-3 py-2"><InlineEditableCell label={'Peserta '+e.title} value={b.participants} kind="number" min={1} step={1} editable={edit} onSave={v=>saveCell(e,{participants:Number(v)})}/></td>
  <td className="px-3 py-2"><InlineEditableCell label={'Pendamping '+e.title} value={b.companions} kind="number" min={0} step={1} editable={edit} onSave={v=>saveCell(e,{companions:Number(v)})}/></td>
  <td className="px-3 py-2">{formatCurrency(inv?.originalAmountIdr??bookingTotal(b))}</td>
  <td className="px-3 py-2"><InlineEditableCell label={'DP '+e.title} value={b.dpRequiredIdr} kind="number" min={0} step={1} editable={edit} onSave={v=>saveCell(e,{dpRequiredIdr:Number(v)})}>{formatCurrency(b.dpRequiredIdr)}</InlineEditableCell></td>
  <td className="px-3 py-2"><InlineEditableCell label={'Tenggat DP '+e.title} value={b.dpDueDate} kind="date" editable={edit} onSave={v=>saveCell(e,{dpDueDate:v})}>{formatDateShort(b.dpDueDate)}</InlineEditableCell></td>
  <td className="px-3 py-2">{formatCurrency(inv?.paidAmountIdr??0)}</td>
  <td className="px-3 py-2"><Badge tone={b.status==='COMPLETED'?'success':'info'}>{b.status==='BOOKED'?'Booking':b.status==='COMPLETED'?'Terlaksana':'Dibatalkan'}</Badge></td>{tools.menuCell(e)}</tr>;})}{!active.length&&<tr><td colSpan={13} className="p-4 text-ink-secondary">Belum ada booking.</td></tr>}</tbody></table></div>
 </Card>{tools.overlay}
 <Modal open={!!form} title="Booking pelatihan" onClose={()=>{if(!busy)setForm(null);}} maxWidth="lg">{form&&<form onSubmit={submit} className="space-y-3">{error&&<ErrorBanner message={error}/>}<Select label="Instansi / pelanggan" required value={form.customerId} options={[{value:'',label:'Pilih pelanggan'},...customers.filter(c=>c.isActive).map(c=>({value:c.id,label:c.name}))]} onChange={e=>setForm({...form,customerId:e.target.value})}/><Select label="Paket pelatihan" value={form.packageId??''} options={[{value:'',label:'Kustom'},...(settings?.trainingPackages??[]).filter(p=>p.active).map(p=>({value:p.id,label:p.name}))]} onChange={e=>{const p=settings?.trainingPackages?.find(x=>x.id===e.target.value);setForm({...form,packageId:p?.id??null,...(p?{title:p.name,syllabus:p.syllabus,basis:p.basis,priceIdr:p.priceIdr,facilities:p.facilities}:{})});}}/>
 {!form.packageId&&<Input label="Nama kegiatan" required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>}
 <div className="grid grid-cols-2 gap-3"><Input label="Tanggal kegiatan" type="date" required min={form.bookingDate} value={form.eventDate} onChange={e=>setForm(withEventDate(form,e.target.value))}/>{(['participants','priceIdr','dpRequiredIdr'] as const).map((k,i)=><Input key={k} label={['Peserta',form.basis==='peserta'?'Tarif per peserta (Rp)':'Tarif per paket (Rp)','DP wajib (Rp)'][i]} type="number" min={k==='dpRequiredIdr'?0:1} step="1" required value={form[k]||(k==='dpRequiredIdr'?0:'')} onChange={e=>setForm({...form,[k]:Number(e.target.value)})}/>)}</div>
 <MoreFields key={form.id} summary={form.eventDate?'Tenggat DP '+formatDateShort(form.dpDueDate)+', pelunasan '+formatDateShort(form.dueDate)+', '+form.facilities.length+' fasilitas':'Silabus, pendamping, tenggat, dan fasilitas'}>
  {form.packageId&&<Input label="Nama kegiatan" required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>}
  <Textarea label="Silabus" value={form.syllabus} onChange={e=>setForm({...form,syllabus:e.target.value})}/>
  <div className="grid grid-cols-2 gap-3">{(['bookingDate','dpDueDate','dueDate'] as const).map((k,i)=><Input key={k} label={['Tanggal booking','Tenggat DP','Jatuh tempo pelunasan'][i]} type="date" required value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/>)}<Input label="Pendamping" type="number" min={0} step="1" required value={form.companions} onChange={e=>setForm({...form,companions:Number(e.target.value)})}/><Select label="Basis tarif" value={form.basis} options={[{value:'peserta',label:'Per peserta'},{value:'paket',label:'Per paket'}]} onChange={e=>setForm({...form,basis:e.target.value as BookingInput['basis']})}/></div>
  <FacilityChecks chosen={form.facilities} onChange={facilities=>setForm({...form,facilities})}/>
 </MoreFields><p className="font-medium">Total tagihan {formatCurrency(bookingTotal(form))} · DP {formatCurrency(form.dpRequiredIdr)}</p><Button type="submit" disabled={busy}>Simpan booking & faktur</Button></form>}</Modal>
 <Modal open={!!close} title={close?.cancel?'Batalkan booking':'Konfirmasi pelatihan terlaksana'} onClose={()=>{if(!busy)setClose(null);}}>{close&&<form className="space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);try{const {event,...fields}=close;await finishBookingTx({...fields,id:event.id,expectedUpdatedAt:event.updatedAt??''},currentUser);setClose(null);notify('Status booking diperbarui.');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{error&&<ErrorBanner message={error}/>}<p>{close.event.title}. {close.cancel?'Tagihan dan agenda dibatalkan setelah pembayaran direkonsiliasi.':'Pendapatan kontrak masuk rekap pelatihan. Kas tetap mengikuti pembayaran aktual.'}</p>{!close.cancel&&(['expenseIdr','teamFeeIdr','marketingBudgetIdr','primarySharePct'] as const).map((k,i)=><Input key={k} label={['Biaya operasional (Rp)','Team fee (Rp)','Marketing (Rp)','Bagi hasil utama (%)'][i]} type="number" min="0" step="1" required value={close[k]} onChange={e=>setClose({...close,[k]:Number(e.target.value)})}/>)}<Textarea label="Alasan / catatan" minLength={5} required value={close.reason} onChange={e=>setClose({...close,reason:e.target.value})}/><Button type="submit" disabled={busy}>{close.cancel?'Konfirmasi pembatalan':'Konfirmasi selesai'}</Button></form>}</Modal>
 </div>;
}
