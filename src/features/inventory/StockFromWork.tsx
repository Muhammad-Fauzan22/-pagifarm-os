import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {PackageMinus,Plus,Trash2} from 'lucide-react';
import {db} from '@/repositories/local/db';
import {recordInventoryMovementTx} from '@/repositories/local/store';
import {useApp} from '@/app/providers/AppContext';
import {Button,Card,ErrorBanner,Input,Modal,Select} from '@/components/ui';
import {convertUse,pendingUse,suggestItems,workKey,workNote,workText,type UseSource} from '@/domain/stockFromWork';
import {activeMovements,formatQty,stepFor,stockQuantity} from '@/domain/stockWork';
import type {InventoryItem,InventoryMovement,MonitoringLog} from '@/types/entities';
import {formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';

const SPLIT='pf_nutrisi_ab';
const readSplit=()=>{try{const v=localStorage.getItem(SPLIT);return v==='sama'||v==='dua'?v:'';}catch{return '';}};

/** Bahan yang sudah dipakai menurut Monitoring dan Persemaian, tetapi belum dikurangi dari stok. */
export function StockFromWork({items,movements,logs}:{items:InventoryItem[];movements?:InventoryMovement[];logs?:MonitoringLog[]}){
 const nursery=useLiveQuery(()=>db.nurseryBatches.toArray(),[]),crops=useLiveQuery(()=>db.crops.toArray(),[]);
 const [open,setOpen]=useState<UseSource|null>(null),[all,setAll]=useState(false);
 if(!movements||!logs||!nursery||!crops)return null;
 const rows=pendingUse({logs,nursery,crops,movements},getJakartaToday());
 if(!rows.length&&!open)return null;
 return <Card className="space-y-2"><div><h2 className="font-semibold">Belum dikurangi dari stok</h2><p className="text-sm text-ink-secondary">Dari catatan Monitoring dan Persemaian 14 hari terakhir. Stok baru berkurang setelah Anda menyimpannya.</p></div>
  <ul className="divide-y divide-line text-sm">{(all?rows:rows.slice(0,4)).map(s=><li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><strong>{workText(s)}</strong> · {formatDateShort(s.date)}</span><Button size="sm" variant="outline" aria-label={'Kurangi stok: '+workText(s)+' '+formatDateShort(s.date)} onClick={()=>setOpen(s)}><PackageMinus className="w-4 h-4"/> Kurangi stok</Button></li>)}</ul>
  {rows.length>4&&<Button size="sm" variant="ghost" onClick={()=>setAll(!all)}>{all?'Tampilkan sedikit':'Lihat semua ('+rows.length+')'}</Button>}
  {open&&<UseDialog key={open.id+open.round} source={open} items={items} movements={movements} onClose={()=>setOpen(null)}/>}
 </Card>;
}
type Line={key:string;itemId:string;quantity:string};
function UseDialog({source,items,movements,onClose}:{source:UseSource;items:InventoryItem[];movements:InventoryMovement[];onClose:()=>void}){
 const {currentUser,notify}=useApp(),ready=items.filter(i=>i.isActive&&!i.stockInitializationPending),byId=new Map(ready.map(i=>[i.id,i]));
 const fill=(item:InventoryItem|undefined,part:number)=>{const n=item?convertUse(source.left*part,source.unit,item.unit):null;return n===null||!n?'':String(Math.round(n*1000)/1000);};
 const suggested=suggestItems(source,items),pair=source.categories.includes('NUTRISI_A')&&suggested.length===2;
 const make=(how:string):Line[]=>suggested.length?suggested.map(i=>({key:generateId(),itemId:i.id,quantity:pair&&!how?'':fill(i,pair&&how==='dua'?.5:1)})):[{key:generateId(),itemId:'',quantity:''}];
 const [split,setSplit]=useState(readSplit),[lines,setLines]=useState(()=>make(split)),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const edit=(key:string,patch:Partial<Line>)=>setLines(l=>l.map(x=>x.key===key?{...x,...patch}:x));
 const choose=(how:string)=>{setSplit(how);setLines(make(how));try{localStorage.setItem(SPLIT,how);}catch{/* pilihan hanya untuk kali ini */}};
 const manual=activeMovements(movements).filter(m=>m.type==='OPERATIONAL_USE'&&m.movementDate===source.date&&!m.idempotencyKey?.startsWith('kerja|')&&lines.some(l=>l.itemId===m.itemId));
 const save=async(e:FormEvent)=>{e.preventDefault();if(busy)return;setError('');let done=0;
  try{
   const chosen=lines.map(l=>{const item=byId.get(l.itemId);if(!item)throw new Error('Pilih barangnya dulu.');return {item,amount:stockQuantity(l.quantity,item)};});
   if(new Set(chosen.map(l=>l.item.id)).size<chosen.length)throw new Error('Ada barang yang ditulis dua kali. Gabungkan jumlahnya.');
   setBusy(true);let differs=false;
   const saved=new Set(movements.map(m=>m.idempotencyKey));
   // Saldo semua barang diperiksa sebelum barang pertama disimpan. Barang yang sudah tersimpan pada percobaan sebelumnya dilewati.
   for(const [i,l] of chosen.entries())if(!saved.has(workKey(source,i+1))&&l.amount>l.item.currentStock)throw new Error('Stok '+l.item.name+' tinggal '+formatQty(l.item.currentStock)+' '+l.item.unit+'.');
   for(const [i,l] of chosen.entries()){const m=await recordInventoryMovementTx({itemId:l.item.id,movementDate:source.date,type:'OPERATIONAL_USE',direction:'OUT',quantity:l.amount,notes:workNote(source,i+1,chosen.length),idempotencyKey:workKey(source,i+1)},currentUser);done++;if(m&&(m.itemId!==l.item.id||m.quantity!==l.amount))differs=true;}
   if(differs)notify('Pekerjaan ini sudah lebih dulu dikurangi dengan jumlah atau barang lain. Periksa di Riwayat Stok.','error');else notify('Stok '+chosen.map(l=>l.item.name).join(' dan ')+' dikurangi.');
   onClose();
  }catch(err){setError((done?done+' barang sudah tersimpan. Tekan simpan lagi untuk sisanya: ':'')+(err instanceof Error?err.message:'Gagal menyimpan.'));}finally{setBusy(false);}};
 return <Modal open onClose={()=>{if(!busy)onClose();}} title="Kurangi stok"><form className="space-y-4" onSubmit={save}>
  {error&&<ErrorBanner message={error}/>}
  <p className="rounded-input bg-canvas p-3 text-sm text-ink"><strong>{workText(source)}</strong> tercatat pada {formatDateShort(source.date)} dan belum dikurangi dari stok.</p>
  {pair&&<div role="group" aria-label="Pembagian A dan B" className="flex flex-wrap gap-1.5">{([['sama','A dan B masing-masing '+formatQty(source.left)+' ml'],['dua','Dibagi dua, masing-masing '+formatQty(source.left/2)+' ml']] as const).map(([k,label])=><button key={k} type="button" disabled={busy} aria-pressed={split===k} onClick={()=>choose(k)} className={'min-h-11 rounded-input border px-3 text-sm font-medium '+(split===k?'bg-forest text-on-brand border-forest':'border-line text-ink')}>{label}</button>)}</div>}
  {lines.map((l,i)=>{const item=byId.get(l.itemId),n=Number(l.quantity.replace(',','.')),rest=item&&l.quantity&&Number.isFinite(n)?Math.round((item.currentStock-n)*1000)/1000:null;return <div key={l.key} className="space-y-1.5 border-b border-line pb-3"><div className="flex items-end gap-2">
   <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_9rem]">
    <Select label={'Barang '+(i+1)} required disabled={busy} value={l.itemId} onChange={e=>edit(l.key,{itemId:e.target.value,quantity:fill(byId.get(e.target.value),1)})} options={[{value:'',label:'Pilih barang'},...ready.map(x=>({value:x.id,label:x.name+' (sisa '+formatQty(x.currentStock)+' '+x.unit+')'}))]}/>
    <Input label={'Jumlah'+(item?' ('+item.unit+')':'')} type="number" inputMode="decimal" required disabled={busy} min={item?stepFor(item.unit):0.001} step={item?stepFor(item.unit):0.001} value={l.quantity} onChange={e=>edit(l.key,{quantity:e.target.value})}/>
   </div>
   {lines.length>1&&<Button variant="ghost" type="button" disabled={busy} aria-label={'Hapus barang '+(i+1)} onClick={()=>setLines(x=>x.filter(y=>y.key!==l.key))}><Trash2 className="w-4 h-4"/></Button>}</div>
   {item&&rest!==null&&<p className={'text-xs '+(rest<0?'text-status-danger':'text-ink-secondary')}>{rest<0?'Stok tidak cukup.':'Sisa sesudahnya '+formatQty(rest)+' '+item.unit+'.'}</p>}
  </div>;})}
  <Button type="button" variant="outline" disabled={busy||lines.length>=5} onClick={()=>setLines(x=>[...x,{key:generateId(),itemId:'',quantity:''}])}><Plus className="w-4 h-4"/> Barang lain</Button>
  {manual.length>0&&<p className="rounded-input border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Pada tanggal ini sudah ada pemakaian yang dicatat sendiri: {manual.map(m=>(byId.get(m.itemId)?.name??'Barang')+' '+formatQty(m.quantity)+' '+(byId.get(m.itemId)?.unit??'')).join(', ')}. Pastikan bukan bahan yang sama.</p>}
  <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Kurangi stok'}</Button></div>
 </form></Modal>;
}
