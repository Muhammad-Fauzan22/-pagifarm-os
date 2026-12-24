import {useState,type FormEvent} from 'react';
import {useApp} from '@/app/providers/AppContext';
import {updateInventoryMasterTx} from '@/repositories/local/store';
import {Button,ErrorBanner,Input,Modal,Select} from '@/components/ui';
import {ReasonField} from '@/components/ui/ReasonField';
import {INVENTORY_CATEGORY_LABELS} from '@/domain/constants';
import {formatQty,stepFor,stockQuantity} from '@/domain/stockWork';
import type {InventoryItem} from '@/types/entities';
import {generateId} from '@/utils/id';

/** Hitung fisik banyak barang sekaligus. Kotak yang dikosongkan tidak diubah. */
export function StockCountDialog({items,onClose}:{items:InventoryItem[];onClose:()=>void}){
 const {currentUser,notify}=useApp();
 const [counts,setCounts]=useState<Record<string,string>>({}),[category,setCategory]=useState(''),[reason,setReason]=useState('Hitung fisik'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 // Saldo saat penghitungan dibuka dipakai sebagai pembanding, supaya perubahan orang lain tidak tertimpa.
 const [opened]=useState(()=>new Map(items.map(i=>[i.id,i])));
 const active=items.filter(i=>i.isActive).sort((a,b)=>a.name.localeCompare(b.name,'id')),shown=active.filter(i=>!category||i.category===category),filled=active.filter(i=>counts[i.id]?.trim());
 const changed=(i:InventoryItem)=>opened.has(i.id)&&opened.get(i.id)!.currentStock!==i.currentStock;
 const diff=(i:InventoryItem)=>{try{return Math.round((stockQuantity(counts[i.id]??'',i,true)-i.currentStock)*1000)/1000;}catch{return null;}};
 const save=async(e:FormEvent)=>{
  e.preventDefault();if(busy)return;setError('');let done=0;
  try{
   if(!filled.length)throw new Error('Isi hasil hitungan minimal satu barang.');
   const work=filled.map(item=>({item,target:stockQuantity(counts[item.id],item,true)}));
   const moved=work.find(w=>changed(w.item));if(moved)throw new Error('Stok '+moved.item.name+' baru saja berubah menjadi '+formatQty(moved.item.currentStock)+' '+moved.item.unit+'. Tutup lalu hitung ulang barang ini.');
   setBusy(true);
   for(const {item,target} of work){
    if(item.stockInitializationPending||target!==item.currentStock)await updateInventoryMasterTx({id:item.id,expectedUpdatedAt:item.updatedAt,expectedStockMilli:Math.round(item.currentStock*1000),fields:{sku:item.sku,name:item.name,minStockMilli:Math.round(item.minStock*1000),storageLocation:item.storageLocation??'',notes:item.notes??''},stockCorrection:{requestId:generateId(),targetMilli:Math.round(target*1000),reason}},currentUser);
    done++;setCounts(c=>({...c,[item.id]:''}));opened.delete(item.id);
   }
   notify('Hitungan '+done+' barang tersimpan.');onClose();
  }catch(err){setError((done?done+' barang sudah tersimpan. Sisanya belum: ':'')+(err instanceof Error?err.message:'Gagal menyimpan.'));}finally{setBusy(false);}
 };
 return <Modal open onClose={()=>{if(!busy)onClose();}} title="Hitung Stok" maxWidth="lg"><form className="space-y-4" onSubmit={save}>
  {error&&<ErrorBanner message={error}/>}
  <p className="text-sm text-ink-secondary">Tulis jumlah yang benar-benar ada di gudang. Barang yang kotaknya kosong tidak berubah.</p>
  <Select label="Kategori" disabled={busy} value={category} onChange={e=>setCategory(e.target.value)} options={[{value:'',label:'Semua kategori'},...[...new Set(active.map(i=>i.category))].map(c=>({value:c,label:INVENTORY_CATEGORY_LABELS[c]}))]}/>
  <div className="divide-y divide-line">{shown.map(i=>{const d=diff(i);return <div key={i.id} className="grid grid-cols-[1fr_8rem] items-center gap-3 py-2">
   <div className="min-w-0 text-sm"><strong className="break-words">{i.name}</strong><p className="text-xs text-ink-secondary">{i.stockInitializationPending?'Belum pernah dihitung':'Di catatan '+formatQty(i.currentStock)+' '+i.unit}{i.storageLocation?' · '+i.storageLocation:''}</p>
    {!i.stockInitializationPending&&d!==null&&d!==0&&<p className={'text-xs font-semibold '+(d<0?'text-status-danger':'text-ink')}>{d>0?'Lebih ':'Kurang '}{formatQty(Math.abs(d))} {i.unit}</p>}{d===0&&!i.stockInitializationPending&&<p className="text-xs text-ink-secondary">Cocok</p>}</div>
   <Input aria-label={'Jumlah '+i.name} type="number" inputMode="decimal" min={0} step={stepFor(i.unit)} placeholder={i.unit} disabled={busy} value={counts[i.id]??''} onChange={e=>setCounts(c=>({...c,[i.id]:e.target.value}))}/>
  </div>;})}</div>
  <ReasonField label="Keterangan bila ada selisih" options={['Hitung fisik','Salah input','Barang rusak atau hilang']} disabled={busy} value={reason} onChange={setReason}/>
  <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button><Button type="submit" disabled={busy||!filled.length}>{busy?'Menyimpan…':'Simpan '+(filled.length||'')+' Hitungan'}</Button></div>
 </form></Modal>;
}
