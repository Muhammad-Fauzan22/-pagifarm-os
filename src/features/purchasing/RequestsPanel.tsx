import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {Check,Plus,ShoppingCart,X} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {checkRequest} from '@/domain/purchaseRequests';
import type {WorkRow,WorkValues} from '@/domain/worktables';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {Badge,Button,CancelButton,Card,ErrorBanner,Input,Modal} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {formatQty} from '@/domain/stockWork';
import {formatCurrency,formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';

const TONE={Menunggu:'warning',Disetujui:'info',Dibeli:'success',Ditolak:'neutral'} as const;
/** Permintaan belanja dari tim. onBuy hanya diisi di halaman Pembelian. */
export function RequestsPanel({onBuy}:{onBuy?:(row:WorkRow)=>void}){
 const {currentUser,can,notify}=useApp(),settings=useLiveQuery(()=>db.settings.toCollection().first(),[]),staff=useLiveQuery(()=>db.staff.toArray(),[]),items=useLiveQuery(()=>db.inventoryItems.toArray(),[]);
 const [form,setForm]=useState<{id:string;item:string;qty:string;unit:string;reason:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const canDecide=can('purchasing.manage'),purchases=useLiveQuery(()=>canDecide?db.purchases.toArray():[],[canDecide]),actor={id:currentUser.id,canDecide},order=['Menunggu','Disetujui','Dibeli','Ditolak'];
 const rows=(settings?.worktables?.requests??[]).filter(r=>!r.archivedAt).sort((a,b)=>order.indexOf(String(a.values.status))-order.indexOf(String(b.values.status))||String(b.values.date).localeCompare(String(a.values.date)));
 const staffName=(id:unknown)=>staff?.find(s=>s.id===id)?.fullName??'Anggota tim';
 const allowed=(r:WorkRow)=>{try{checkRequest(r,r.values,actor);return true;}catch{return false;}};
 const save=async(r:WorkRow,patch:Partial<Record<string,string|number>>)=>{const values={...r.values,...patch} as WorkValues;checkRequest(r,values,actor);await saveWorkrow('requests',{id:r.id,old:r},values);};
 const decide=async(r:WorkRow,status:string)=>{try{await save(r,{status,decision:currentUser.fullName+', '+formatDateShort(getJakartaToday())});notify('Permintaan '+r.values.item+' '+status.toLowerCase()+'.');}catch(e){notify(e instanceof Error?e.message:'Gagal menyimpan.','error');}};
 const create=()=>{setError('');setForm({id:generateId(),item:'',qty:'',unit:'pcs',reason:''});};
 const tools=useRowTools<WorkRow>({name:'Permintaan belanja',rows,date:r=>String(r.values.date),id:r=>r.id,label:r=>String(r.values.item),create,editable:allowed,
  locked:(r,c)=>['Status','Keputusan','Diminta oleh'].includes(c)?'Status berubah lewat klik kanan, lalu Setujui atau Tolak.':allowed(r)?undefined:'Permintaan ini milik orang lain atau sudah diputuskan.',
  actions:r=>canDecide?[...(r.values.status!=='Disetujui'&&r.values.status!=='Dibeli'?[{label:'Setujui',icon:<Check size={16}/>,run:()=>void decide(r,'Disetujui')}]:[]),...(r.values.status==='Menunggu'||r.values.status==='Disetujui'?[{label:'Tolak',icon:<X size={16}/>,run:()=>void decide(r,'Ditolak')},...(onBuy?[{label:'Beli sekarang',icon:<ShoppingCart size={16}/>,run:()=>onBuy(r)}]:[]),{label:'Tandai sudah dibeli',icon:<ShoppingCart size={16}/>,run:()=>void decide(r,'Dibeli')}]:[])]:[],
  bulk:list=>canDecide&&list.some(r=>r.values.status==='Menunggu')?[{label:'Setujui semua yang dipilih',icon:<Check size={16}/>,run:()=>void (async()=>{for(const r of list.filter(x=>x.values.status==='Menunggu'))await decide(r,'Disetujui');})()}]:[],
  remove:{askReason:false,note:'Permintaan hilang dari daftar. Pembelian yang sudah tercatat tidak berubah.',blocked:r=>allowed(r)?undefined:'Permintaan ini milik orang lain atau sudah diputuskan.',run:r=>saveWorkrow('requests',{id:r.id,old:r},null)}});
 /** Perkiraan dari harga beli terakhir barang yang sama. Kosong bila belum pernah dibeli atau satuannya berbeda. */
 const estimate=(r:WorkRow)=>{const name=String(r.values.item).trim().toLowerCase(),last=(purchases??[]).filter(p=>!p.cancelledAt).sort((a,b)=>b.purchaseDate.localeCompare(a.purchaseDate)).flatMap(p=>p.items).find(i=>i.itemName.trim().toLowerCase()===name&&i.unit===r.values.unit);return last?Math.round(last.unitPriceIdr*Number(r.values.qty)):null;};
 const submit=async(e:FormEvent)=>{
  e.preventDefault();if(!form||busy)return;setBusy(true);setError('');
  try{const values={date:getJakartaToday(),item:form.item,qty:form.qty.trim()?Number(form.qty):NaN,unit:form.unit,reason:form.reason,status:'Menunggu',by:currentUser.id,decision:''};checkRequest(undefined,values,actor);await saveWorkrow('requests',{id:form.id},values);notify('Permintaan terkirim dan menunggu persetujuan.');setForm(null);}
  catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan.');}finally{setBusy(false);}
 };
 const waiting=rows.filter(r=>r.values.status==='Menunggu').length,cell=(r:WorkRow,key:string,label:string,kind:'text'|'number'='text',required=true)=><InlineEditableCell label={label+' '+r.values.item} kind={kind} required={required} min={kind==='number'?0.001:undefined} step={kind==='number'?0.001:undefined} value={r.values[key] as string} editable={allowed(r)} onSave={v=>save(r,{[key]:kind==='number'?Number(v):v})}/>;
 return <Card padding="none" className="overflow-x-auto"><div className="flex flex-wrap items-start justify-between gap-2 p-4 pb-0"><div><h2 className="font-semibold">Permintaan belanja</h2><p className="text-sm text-ink-secondary">{waiting?waiting+' menunggu persetujuan':'Tidak ada yang menunggu'}</p></div><Button variant={onBuy?'outline':'primary'} onClick={create}><Plus className="w-4 h-4"/> Minta Barang</Button></div>
  {(!onBuy||rows.length>0)?<>{tools.bar}{tools.cards(r=>({title:String(r.values.item),amount:formatQty(Number(r.values.qty))+' '+r.values.unit,detail:<>{staffName(r.values.by)} · {formatDateShort(String(r.values.date))}{r.values.reason&&<><br/>{r.values.reason}</>}{canDecide&&estimate(r)!==null&&<><br/>Perkiraan {formatCurrency(estimate(r)!)}</>}</>,badges:<Badge tone={TONE[r.values.status as keyof typeof TONE]}>{r.values.status}</Badge>,action:canDecide&&r.values.status==='Menunggu'?<Button size="sm" variant="outline" onClick={()=>void decide(r,'Disetujui')}>Setujui</Button>:onBuy&&r.values.status==='Disetujui'?<Button size="sm" variant="outline" onClick={()=>onBuy(r)}>Beli</Button>:undefined}))}
  <table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Tanggal','Barang','Jumlah','Satuan','Untuk apa',...(canDecide?['Perkiraan biaya']:[]),'Diminta oleh','Status','Keputusan'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}<td className="px-4 py-2.5">{formatDateShort(String(r.values.date))}</td><td className="px-4 py-2.5 font-medium">{cell(r,'item','Barang')}</td><td className="px-4 py-2.5">{cell(r,'qty','Jumlah','number')}</td><td className="px-4 py-2.5">{cell(r,'unit','Satuan')}</td><td className="px-4 py-2.5">{cell(r,'reason','Untuk apa','text',false)}</td>{canDecide&&<td className="px-4 py-2.5 tabular-nums" title="Dari harga beli terakhir">{estimate(r)===null?'—':formatCurrency(estimate(r)!)}</td>}<td className="px-4 py-2.5">{staffName(r.values.by)}</td><td className="px-4 py-2.5"><Badge tone={TONE[r.values.status as keyof typeof TONE]}>{r.values.status}</Badge></td><td className="px-4 py-2.5">{r.values.decision}</td>{tools.menuCell(r)}</tr>)}{!rows.length&&<tr><td colSpan={11} className="p-5 text-ink-secondary">Belum ada permintaan.</td></tr>}</tbody></table></>:<div className="pb-4"/>}{tools.overlay}
  <Modal open={!!form} title="Minta Barang" onClose={()=>{if(!busy)setForm(null);}}>{form&&<form className="space-y-4" onSubmit={submit}>{error&&<ErrorBanner message={error}/>}
   <Input label="Barang" required minLength={2} maxLength={200} list="pf-barang" disabled={busy} value={form.item} onChange={e=>{const item=e.target.value,known=items?.find(i=>i.isActive&&i.name===item);setForm({...form,item,unit:known?.unit??form.unit});}}/><datalist id="pf-barang">{items?.filter(i=>i.isActive).map(i=><option key={i.id} value={i.name}/>)}</datalist>
   <div className="grid grid-cols-2 gap-3"><Input label="Jumlah" type="number" inputMode="decimal" min="0.001" step="0.001" required disabled={busy} value={form.qty} onChange={e=>setForm({...form,qty:e.target.value})}/><Input label="Satuan" required maxLength={20} disabled={busy} value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}/></div>
   <Input label="Untuk apa (opsional)" maxLength={200} disabled={busy} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/>
   <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setForm(null)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Mengirim…':'Kirim Permintaan'}</Button></div></form>}</Modal>
 </Card>;
}
