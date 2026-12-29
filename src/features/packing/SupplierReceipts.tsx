import React,{useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {postSupplierReceiptStockTx,recordSupplierReceiptTx,removeSupplierReceiptTx} from '@/repositories/local/store';
import {useApp} from '@/app/providers/AppContext';
import {gramsFromKg} from '@/domain/productionV2';
import {NEW_STOCK,isProduceStock,mayEditReceipt,receiptUsableGrams,suggestProduceStock} from '@/domain/supplierReceipts';
import type {CropVariety,InventoryItem,Supplier,SupplierReceipt} from '@/types/entities';
import {formatDateShort,formatKg,getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
import {useRowTools} from '@/components/ui/useRowTools';
import {Badge,Button,CancelButton,Card,ErrorBanner,Input,Modal,Select,Textarea} from '@/components/ui';
const NEW='+';
const kg=(g:number)=>formatKg(g/1000,3);
const stockOptions=(items:InventoryItem[],empty:string,crop:string)=>[{value:'',label:empty},...(crop?[{value:NEW_STOCK,label:'+ Buat stok '+crop+' (kg)'}]:[]),...items.filter(isProduceStock).map(i=>({value:i.id,label:i.name+' · stok '+kg(i.currentStock*(i.unit==='kg'?1000:1))}))];
const target=(value:string)=>({inventoryItemId:value&&value!==NEW_STOCK?value:null,createStock:value===NEW_STOCK});
const message=(e:unknown)=>e instanceof Error?e.message:'Gagal menyimpan.';

/** Mencatat sayur yang datang dari pemasok, sebelum disortir dan dikemas. */
export function SupplierReceiptForm({crops,suppliers,onClose,onSaved}:{crops:CropVariety[];suppliers:Supplier[];onClose:()=>void;onSaved:(r:SupplierReceipt)=>void}){
 const {currentUser,notify}=useApp(),items=useLiveQuery(()=>db.inventoryItems.toArray(),[])??[];
 const active=suppliers.filter(s=>s.isActive).sort((a,b)=>a.name.localeCompare(b.name));
 const [form,setForm]=useState({requestId:generateId(),supplierId:active.length?'':NEW,supplierName:'',cropVarietyId:'',receivedDate:getJakartaToday(),received:'',rejected:'',notes:''});
 const [stock,setStock]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const crop=crops.find(c=>c.id===form.cropVarietyId),stockId=stock??(crop?suggestProduceStock(crop.varietyName,items):'');
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{
   const fresh=form.supplierId===NEW,receivedGrams=gramsFromKg(form.received),rejectedGrams=gramsFromKg(form.rejected);
   if(!receivedGrams)throw new Error('Isi berat yang diterima, lebih dari nol.');
   if(rejectedGrams>receivedGrams)throw new Error('Berat tidak layak jual melebihi berat yang diterima.');
   const r=await recordSupplierReceiptTx({requestId:form.requestId,supplierId:fresh?null:form.supplierId,supplierName:fresh?form.supplierName.trim():'',cropVarietyId:form.cropVarietyId,receivedDate:form.receivedDate,receivedGrams,rejectedGrams,...target(receivedGrams>rejectedGrams?stockId:''),notes:form.notes.trim()},currentUser);
   notify(r.inventoryPosted?'Kiriman tersimpan dan masuk stok.':'Kiriman tersimpan. Stok belum bertambah.');onSaved(r);
  }catch(err){setError(message(err));}finally{setBusy(false);}
 };
 return <Modal open onClose={()=>{if(!busy)onClose();}} title="Terima Sayur dari Pemasok">
  <form onSubmit={save} className="space-y-4">
   {error&&<ErrorBanner message={error}/>}
   <Select label="Pemasok" required disabled={busy} value={form.supplierId} onChange={e=>setForm({...form,supplierId:e.target.value})} options={[{value:'',label:'Pilih pemasok'},...active.map(s=>({value:s.id,label:s.name})),{value:NEW,label:'+ Pemasok baru'}]}/>
   {form.supplierId===NEW&&<Input label="Nama pemasok baru" required minLength={2} maxLength={120} disabled={busy} value={form.supplierName} onChange={e=>setForm({...form,supplierName:e.target.value})}/>}
   <div className="grid grid-cols-2 gap-3">
    <Select label="Sayuran" required disabled={busy} value={form.cropVarietyId} onChange={e=>{setStock(null);setForm({...form,cropVarietyId:e.target.value});}} options={[{value:'',label:'Pilih sayuran'},...crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName}))]}/>
    <Input label="Tanggal Terima" type="date" max={getJakartaToday()} required disabled={busy} value={form.receivedDate} onChange={e=>setForm({...form,receivedDate:e.target.value})}/>
   </div>
   <div className="grid grid-cols-2 gap-3">
    <Input label="Berat diterima (kg)" inputMode="decimal" placeholder="0" required disabled={busy} value={form.received} onChange={e=>setForm({...form,received:e.target.value})}/>
    <Input label="Tidak layak jual (kg)" inputMode="decimal" placeholder="0" hint="Kosongkan bila semua layak." disabled={busy} value={form.rejected} onChange={e=>setForm({...form,rejected:e.target.value})}/>
   </div>
   <Select label="Stok tujuan" disabled={busy} value={stockId} onChange={e=>setStock(e.target.value)} options={stockOptions(items,'Stok belum ditambah',crop?.varietyName??'')} hint="Berat layak jual masuk ke stok ini, supaya bisa dikirim lewat Penjualan."/>
   <Textarea label="Catatan (opsional)" maxLength={500} disabled={busy} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
   <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={onClose}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan, lanjut kemas'}</Button></div>
  </form>
 </Modal>;
}

/** Daftar kiriman pemasok beserta sisa yang belum dikemas. */
export function SupplierReceipts({receipts,leftOf,supplierName,cropName,onPack}:{receipts:SupplierReceipt[];leftOf:(r:SupplierReceipt)=>number;supplierName:(id:string)=>string;cropName:(id:string)=>string;onPack:(r:SupplierReceipt)=>void}){
 const {currentUser,notify}=useApp(),items=useLiveQuery(()=>db.inventoryItems.toArray(),[])??[];
 const [pending,setPending]=useState<SupplierReceipt|null>(null),[stockId,setStockId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const mine=(r:SupplierReceipt)=>mayEditReceipt(currentUser,r),waiting=(r:SupplierReceipt)=>!r.inventoryPosted&&receiptUsableGrams(r)>0;
 const post=(r:SupplierReceipt)=>{setError('');setStockId(suggestProduceStock(cropName(r.cropVarietyId),items));setPending(r);};
 const rows=receipts.slice().sort((a,b)=>b.receivedDate.localeCompare(a.receivedDate)||b.createdAt.localeCompare(a.createdAt));
 const tools=useRowTools<SupplierReceipt>({name:'Kiriman pemasok',date:r=>r.receivedDate,rows,id:r=>r.id,label:r=>r.receiptCode,locked:()=>'Bila ada yang salah, hapus kiriman ini lalu catat ulang.',
  actions:r=>[...(leftOf(r)>0?[{label:'Kemas kiriman ini',run:()=>onPack(r)}]:[]),...(waiting(r)&&mine(r)?[{label:'Masukkan ke stok',run:()=>post(r)}]:[])],
  remove:{note:'Stok yang sempat bertambah dari kiriman ini dikurangi lagi. Riwayat tindakan tetap tersimpan.',
   blocked:r=>!mine(r)?'Akun ini tidak berhak menghapus kiriman ini.':leftOf(r)!==receiptUsableGrams(r)?'Kiriman ini sudah dikemas. Hapus dulu batch kemasnya.':undefined,
   run:(r,reason)=>removeSupplierReceiptTx({id:r.id,expectedUpdatedAt:r.updatedAt,reason},currentUser)}});
 const status=(r:SupplierReceipt)=>r.inventoryPosted?<Badge tone="success">Masuk stok</Badge>:waiting(r)?<Badge tone="warning">Belum masuk stok</Badge>:<Badge>Tidak ada layak jual</Badge>;
 const save=async(e:React.FormEvent)=>{e.preventDefault();if(!pending||busy)return;setBusy(true);setError('');try{await postSupplierReceiptStockTx({id:pending.id,expectedUpdatedAt:pending.updatedAt,...target(stockId)},currentUser);notify('Kiriman sudah masuk stok.');setPending(null);}catch(err){setError(message(err));}finally{setBusy(false);}};
 return <Card padding="none" className="overflow-x-auto">
  <div className="p-4 pb-0"><h2 className="font-semibold">Kiriman pemasok</h2><p className="text-sm text-ink-secondary">Sayur dari luar kebun. Tidak dihitung sebagai hasil panen meja.</p></div>
  {tools.bar}{tools.cards(r=>({title:supplierName(r.supplierId)+' · '+cropName(r.cropVarietyId),amount:kg(r.receivedGrams),detail:r.receiptCode+' · '+formatDateShort(r.receivedDate)+' · belum dikemas '+kg(leftOf(r)),badges:status(r),action:leftOf(r)>0&&<Button size="sm" variant="outline" onClick={()=>onPack(r)}>Kemas</Button>}))}<table className="w-full text-sm">
   <thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Kode','Tanggal','Pemasok','Komoditas'].map(h=><th key={h} className="text-left px-4 py-3 font-medium">{h}</th>)}{['Diterima','Tidak layak','Belum dikemas'].map(h=><th key={h} className="text-right px-4 py-3 font-medium">{h}</th>)}<th className="text-left px-4 py-3 font-medium">Stok</th><th className="text-left px-4 py-3 font-medium">Catatan</th>{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}
    <td className="px-4 py-2.5 font-semibold">{r.receiptCode}</td><td className="px-4 py-2.5">{formatDateShort(r.receivedDate)}</td><td className="px-4 py-2.5">{supplierName(r.supplierId)}</td><td className="px-4 py-2.5">{cropName(r.cropVarietyId)}</td>
    {[r.receivedGrams,r.rejectedGrams,leftOf(r)].map((g,i)=><td key={i} className="px-4 py-2.5 text-right tabular-nums">{kg(g)}</td>)}
    <td className="px-4 py-2.5">{status(r)}</td><td className="px-4 py-2.5">{r.notes??'—'}</td>{tools.menuCell(r)}</tr>)}</tbody>
  </table>{tools.overlay}
  <Modal open={!!pending} onClose={()=>{if(!busy)setPending(null);}} title="Masukkan kiriman ke stok">{pending&&<form className="space-y-4" onSubmit={save}>
   {error&&<ErrorBanner message={error}/>}
   <p className="text-sm">{pending.receiptCode}: {kg(receiptUsableGrams(pending))} layak jual.</p>
   <Select label="Stok tujuan" required disabled={busy} value={stockId} onChange={e=>setStockId(e.target.value)} options={stockOptions(items,'Pilih barang stok',cropName(pending.cropVarietyId))}/>
   <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setPending(null)}>Batal</CancelButton><Button type="submit" disabled={busy||!stockId}>{busy?'Menyimpan…':'Masukkan ke stok'}</Button></div>
  </form>}</Modal>
 </Card>;
}
