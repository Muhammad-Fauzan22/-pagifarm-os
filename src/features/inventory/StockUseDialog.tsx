import {useState,type FormEvent} from 'react';
import {Plus,RotateCcw,Trash2} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {recordInventoryMovementTx} from '@/repositories/local/store';
import {Button,ErrorBanner,Input,Modal,Select} from '@/components/ui';
import {formatQty,lastUse,stepFor,stockQuantity} from '@/domain/stockWork';
import type {InventoryItem,InventoryMovement,MonitoringLog} from '@/types/entities';
import {formatNumber,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';

export type UseKind='USE'|'LOSS'|'IN';
const KINDS={USE:{label:'Dipakai',title:'Catat Pemakaian',type:'OPERATIONAL_USE',direction:'OUT',note:'Dipakai untuk (opsional)',presets:['Semua meja','Persemaian','Pengemasan','Perawatan']},LOSS:{label:'Rusak atau hilang',title:'Catat Barang Rusak atau Hilang',type:'DISPOSAL',direction:'OUT',note:'Penyebab',presets:['Kedaluwarsa','Rusak','Hilang','Tumpah']},IN:{label:'Barang masuk',title:'Catat Barang Masuk',type:'STOCK_ADJUSTMENT',direction:'IN',note:'Asal barang',presets:['Sisa pemakaian dikembalikan','Pemberian','Lupa dicatat']}} as const;
const line=()=>({key:generateId(),itemId:'',quantity:''});

export function StockUseDialog({items,movements,monitoring=[],start,onClose}:{items:InventoryItem[];movements:InventoryMovement[];monitoring?:MonitoringLog[];start:{kind:UseKind;itemIds?:string[]};onClose:()=>void}){
 const {currentUser,notify}=useApp();
 const [kind,setKind]=useState(start.kind),[date,setDate]=useState(getJakartaToday()),[notes,setNotes]=useState(''),[lines,setLines]=useState(()=>start.itemIds?.length?start.itemIds.map(itemId=>({...line(),itemId})):[line()]);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const k=KINDS[kind],ready=items.filter(i=>i.isActive&&!i.stockInitializationPending),byId=new Map(ready.map(i=>[i.id,i])),waiting=items.filter(i=>i.isActive&&i.stockInitializationPending).length;
 const edit=(key:string,patch:object)=>setLines(l=>l.map(x=>x.key===key?{...x,...patch}:x));
 const previous=kind==='USE'?lastUse(movements,items):[];
 const logs=kind==='USE'?monitoring.filter(m=>m.inspectionDate===date):[],sum=(f:'nutrientAddedMl'|'phUpAddedMl'|'phDownAddedMl')=>logs.reduce((n,m)=>n+(m[f]??0),0);
 const added=([['nutrisi','nutrientAddedMl'],['pH up','phUpAddedMl'],['pH down','phDownAddedMl']] as const).filter(([,f])=>sum(f)>0).map(([label,f])=>label+' '+formatNumber(sum(f))+' ml');
 const save=async(e:FormEvent)=>{
  e.preventDefault();if(busy)return;setError('');
  let done=0;
  try{
   const chosen=lines.map(l=>{const item=byId.get(l.itemId);if(!item)throw new Error('Pilih barangnya dulu.');return {...l,item,amount:stockQuantity(l.quantity,item)};});
   if(new Set(chosen.map(l=>l.itemId)).size<chosen.length)throw new Error('Ada barang yang ditulis dua kali. Gabungkan jumlahnya.');
   if(kind!=='USE'&&!notes.trim())throw new Error(k.note+' wajib diisi.');
   // Semua saldo diperiksa sebelum baris pertama disimpan.
   for(const l of chosen)if(k.direction==='OUT'&&l.amount>l.item.currentStock)throw new Error('Stok '+l.item.name+' tinggal '+formatQty(l.item.currentStock)+' '+l.item.unit+'.');
   setBusy(true);
   for(const l of chosen){await recordInventoryMovementTx({itemId:l.itemId,movementDate:date,type:k.type,direction:k.direction,quantity:l.amount,notes:notes.trim()||undefined,idempotencyKey:'stok:'+l.key},currentUser);done++;setLines(x=>x.length>1?x.filter(y=>y.key!==l.key):x);}
   notify(done===1?'Stok '+chosen[0].item.name+' diperbarui.':'Stok '+done+' barang diperbarui.');onClose();
  }catch(err){setError((done?done+' barang sudah tersimpan. Sisanya belum: ':'')+(err instanceof Error?err.message:'Gagal menyimpan.'));}finally{setBusy(false);}
 };
 return <Modal open onClose={()=>{if(!busy)onClose();}} title={k.title}><form className="space-y-4" onSubmit={save}>
  {error&&<ErrorBanner message={error}/>}
  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jenis catatan">{(Object.keys(KINDS) as UseKind[]).map(x=><button key={x} type="button" disabled={busy} aria-pressed={x===kind} onClick={()=>{setKind(x);setNotes('');setError('');}} className={'min-h-11 rounded-input border px-3 text-sm font-medium '+(x===kind?'bg-forest text-on-brand border-forest':'border-line text-ink')}>{KINDS[x].label}</button>)}</div>
  <Input label="Tanggal" type="date" required disabled={busy} max={getJakartaToday()} value={date} onChange={e=>setDate(e.target.value)}/>
  {added.length>0&&<p className="rounded-input bg-canvas p-3 text-sm text-ink-secondary">Monitoring tanggal ini mencatat tambahan {added.join(', ')}. Untuk bahan itu pakai “Kurangi stok” di halaman Persediaan, supaya tidak tercatat dua kali.</p>}
  {lines.map((l,i)=>{const item=byId.get(l.itemId);return <div key={l.key} className="grid grid-cols-[1fr_auto] gap-2 items-end border-b border-line pb-3">
   <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
    <Select label={'Barang '+(i+1)} required disabled={busy} value={l.itemId} onChange={e=>edit(l.key,{itemId:e.target.value})} options={[{value:'',label:'Pilih barang'},...ready.map(x=>({value:x.id,label:x.name+' (sisa '+formatQty(x.currentStock)+' '+x.unit+')'}))]}/>
    <Input label={'Jumlah'+(item?' ('+item.unit+')':'')} type="number" inputMode="decimal" required disabled={busy} min={item?stepFor(item.unit):0.001} step={item?stepFor(item.unit):0.001} value={l.quantity} onChange={e=>edit(l.key,{quantity:e.target.value})}/>
   </div>
   <Button variant="ghost" type="button" disabled={busy||lines.length===1} aria-label={'Hapus barang '+(i+1)} onClick={()=>setLines(x=>x.filter(y=>y.key!==l.key))}><Trash2 className="w-4 h-4"/></Button>
  </div>;})}
  <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy||lines.length>=30} onClick={()=>setLines(x=>[...x,line()])}><Plus className="w-4 h-4"/> Barang lain</Button>
   {previous.length>0&&lines.every(l=>!l.itemId&&!l.quantity)&&<Button type="button" variant="outline" disabled={busy} onClick={()=>setLines(previous.map(p=>({...line(),...p})))}><RotateCcw className="w-4 h-4"/> Isi seperti terakhir</Button>}</div>
  <Input label={k.note} maxLength={500} required={kind!=='USE'} disabled={busy} value={notes} onChange={e=>setNotes(e.target.value)}/>
  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pilihan cepat">{k.presets.map(p=><button key={p} type="button" disabled={busy} aria-pressed={notes===p} onClick={()=>setNotes(p)} className={'rounded-full border px-3 py-1.5 text-xs font-medium '+(notes===p?'bg-forest text-on-brand border-forest':'border-line text-ink-secondary')}>{p}</button>)}</div>
  {waiting>0&&<p className="text-xs text-ink-secondary">{waiting} barang belum muncul di pilihan karena stok awalnya belum dihitung. Isi lewat Hitung Stok.</p>}
  <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
 </form></Modal>;
}
