import {useState,type FormEvent} from 'react';
import {useApp} from '@/app/providers/AppContext';
import {recordSalesReturnTx,reverseSalesReturnTx} from '@/repositories/local/store';
import {activeReturns,returnValue,returnableGrams} from '@/domain/salesReturns';
import {formatQty} from '@/domain/stockWork';
import type {SalesOrder} from '@/types/entities';
import {Button,Card,ErrorBanner,Input,Modal} from '@/components/ui';
import {ReasonField} from '@/components/ui/ReasonField';
import {formatCurrency,formatDateShort,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
/** Barang kembali dari pelanggan. Dua pertanyaan terpisah: masih layak jual, dan memotong tagihan. */
export function ReturnDialog({order,outstandingIdr,onClose}:{order:SalesOrder;outstandingIdr:number;onClose:()=>void}){
 const {currentUser,can,notify}=useApp(),[requestId]=useState(generateId),[date,setDate]=useState(getJakartaToday()),[amounts,setAmounts]=useState<Record<number,string>>({}),[restock,setRestock]=useState(false),[credit,setCredit]=useState(outstandingIdr>0),[reason,setReason]=useState(''),[undo,setUndo]=useState<{id:string;reason:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const grams=(k:number)=>{const l=order.items[k],n=Number(amounts[k]||0);return Math.round(n*(l.priceBasis==='pack'?l.packWeightGrams??0:1000));};
 const items=order.items.flatMap((_,k)=>grams(k)>0?[{lineIndex:k,quantityGrams:grams(k)}]:[]),value=returnValue(order,items),left=order.items.map((_,k)=>returnableGrams(order,k));
 const run=async(work:()=>Promise<unknown>,message:string,done:()=>void)=>{if(busy)return;setBusy(true);setError('');try{await work();notify(message);done();}catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan.');}finally{setBusy(false);}};
 const save=(e:FormEvent)=>{e.preventDefault();if(!items.length){setError('Isi jumlah barang yang kembali.');return;}void run(()=>recordSalesReturnTx({requestId,salesOrderId:order.id,returnDate:date,reason,restock,credit,items},currentUser),'Retur '+order.orderCode+' tersimpan.',onClose);};
 const check=(label:string,hint:string,on:boolean,set:(v:boolean)=>void,disabled=false)=><label className="flex min-h-11 items-start gap-3 rounded-input border border-line p-3 text-sm"><input type="checkbox" className="mt-1" checked={on} disabled={busy||disabled} onChange={e=>set(e.target.checked)}/><span><strong>{label}</strong><br/><span className="text-ink-secondary">{hint}</span></span></label>;
 return <Modal open onClose={()=>{if(!busy)onClose();}} title={'Retur '+order.orderCode}><div className="space-y-4">{error&&<ErrorBanner message={error}/>}
  {activeReturns(order).map(r=><Card key={r.id} padding="sm" className="space-y-2 text-sm"><strong>Retur {formatDateShort(r.returnDate)}</strong><p>{r.items.map(i=>order.items[i.lineIndex].productName+' '+formatQty(i.quantityGrams/1000)+' kg').join(', ')}</p><p className="text-ink-secondary">{r.reason}{r.creditIdr?' · tagihan dipotong '+formatCurrency(r.creditIdr):''}{r.restock?' · kembali ke stok':''}</p>
   {undo?.id===r.id?<form className="space-y-2" onSubmit={e=>{e.preventDefault();void run(()=>reverseSalesReturnTx({salesOrderId:order.id,returnId:r.id,reason:undo.reason},currentUser),'Retur dibatalkan.',onClose);}}><ReasonField label="Alasan pembatalan" disabled={busy} value={undo.reason} onChange={v=>setUndo({id:r.id,reason:v})}/><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>setUndo(null)}>Tidak jadi</Button><Button type="submit" disabled={busy}>Batalkan Retur</Button></div></form>:<Button variant="outline" size="sm" disabled={busy} onClick={()=>setUndo({id:r.id,reason:''})}>Batalkan</Button>}</Card>)}
  {left.some(n=>n>0)?<form className="space-y-4" onSubmit={save}>
   <Input label="Tanggal barang kembali" type="date" required disabled={busy} min={order.orderDate} max={getJakartaToday()} value={date} onChange={e=>setDate(e.target.value)}/>
   {order.items.map((l,k)=>{if(left[k]<=0)return null;const pack=l.priceBasis==='pack',max=pack?left[k]/(l.packWeightGrams||1):left[k]/1000;return <Input key={k} label={l.productName+(pack?' (pack)':' (kg)')} hint={'Terkirim '+formatQty(max)+(pack?' pack':' kg')} type="number" inputMode="decimal" min="0" max={max} step={pack?1:0.001} disabled={busy} value={amounts[k]??''} onChange={e=>setAmounts({...amounts,[k]:e.target.value})}/>;})}
   {check('Masih layak jual','Barangnya kembali menambah stok hasil panen.',restock,setRestock,!can('inventory.manage'))}
   {check('Potong tagihan',outstandingIdr>0?'Nilai retur '+formatCurrency(value)+', sisa tagihan '+formatCurrency(outstandingIdr)+'.':'Invoice sudah lunas. Bila uangnya dikembalikan, catat di Pengeluaran.',credit,setCredit,outstandingIdr<=0)}
   <ReasonField label="Alasan retur" options={['Kualitas tidak sesuai','Salah kirim','Barang rusak di jalan']} disabled={busy} value={reason} onChange={setReason}/>
   <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan Retur'}</Button></div>
  </form>:<p className="text-sm text-ink-secondary">Semua barang yang terkirim sudah dicatat sebagai retur.</p>}
 </div></Modal>;
}
