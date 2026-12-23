import {Link} from 'react-router-dom';
import {findTariff} from '@/domain/commercialWorkflow';
import type {Customer} from '@/types/entities';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRowTools } from '@/components/ui/useRowTools';
import { ReasonField } from '@/components/ui/ReasonField';
import { FileDown,Files,Plus,Trash2 } from 'lucide-react';
import { printInvoice } from '@/services/reporting/printInvoice';
import { GroupInvoiceDialog } from './GroupInvoiceDialog';
import { db } from '@/repositories/local/db';
import { createSalesV2Tx,dispatchSalesPartialTx,correctSaleDraftTx,cancelSaleDraftTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '@/domain/constants';
import { canCorrectSaleDraft,milliFromInput,saleSubtotal,totalMoney,salesDispatchedGrams,type SaleLineInput } from '@/domain/commerceV2';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { generateId } from '@/utils/id';
import type { SalesOrder } from '@/types/entities';
import { AccessDenied,Badge,Button,Card,ErrorBanner,Input,LoadingState,Modal,PageHeader,Select,Textarea } from '@/components/ui';
import { WorktablePanel } from '@/features/worktables/WorktablePanel';
const newLine=()=>({key:generateId(),cropVarietyId:'',inventoryItemId:'',mode:'kg',quantity:'',packWeight:'',price:''});
const applyTariff=(line:ReturnType<typeof newLine>,customer?:Customer)=>{const t=findTariff(customer,line.cropVarietyId);return {...line,mode:t?.basis??'kg',packWeight:String(t?.packWeightGrams??''),price:t?String(t.unitPriceIdr):'',quantity:''};};
const newForm=()=>({requestId:generateId(),customerId:'',orderDate:getJakartaToday(),deliveryDate:'',items:[newLine()],discountIdr:'0',deliveryFeeIdr:'0',notes:''});
const lineInput=(line:ReturnType<typeof newLine>):SaleLineInput=>{
 const pack=line.mode==='pack',packCount=pack?Number(line.quantity):null,packWeightGrams=pack?Number(line.packWeight):null;
 if(!line.price.trim()||!line.quantity.trim()||(pack&&!line.packWeight.trim()))throw new Error('Jumlah, berat, dan harga aktual wajib diisi.');
 return {cropVarietyId:line.cropVarietyId,inventoryItemId:line.inventoryItemId||null,quantityGrams:pack?packCount!*packWeightGrams!:milliFromInput(line.quantity),packCount,packWeightGrams,unitPriceIdr:Number(line.price)};
};
export const SalesPage:React.FC=()=>{
 const {currentUser,can,notify}=useApp();
 const orders=useLiveQuery(()=>db.salesOrders.toArray(),[]);
 const customers=useLiveQuery(()=>db.customers.toArray(),[]);
 const crops=useLiveQuery(()=>db.crops.toArray(),[]);
 const invoices=useLiveQuery(()=>db.invoices.toArray(),[]);
 const [grouping,setGrouping]=useState<SalesOrder[]|null>(null);
 const stock=useLiveQuery(()=>db.inventoryItems.toArray(),[]);
 const [tab,setTab]=useState<'VEG'|'HYDRO'>('VEG'),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [form,setForm]=useState(newForm);
 const [editing,setEditing]=useState<SalesOrder|null>(null),[detail,setDetail]=useState<SalesOrder|null>(null),[reason,setReason]=useState('');
 const [showCancelled,setShowCancelled]=useState(false);
 const [dispatch,setDispatch]=useState<{order:SalesOrder;requestId:string;date:string;targets:string[];quantities:string[]}|null>(null);
 const openOrder=(o:SalesOrder)=>{setError('');setReason('');if(!can('sales.manage')||!canCorrectSaleDraft(o)){setDetail(o);return;}setEditing(o);setForm({requestId:generateId(),customerId:o.customerId,orderDate:o.orderDate,deliveryDate:o.deliveryDate,items:o.items.map(l=>({key:generateId(),cropVarietyId:l.cropVarietyId,inventoryItemId:l.inventoryItemId??'',mode:l.priceBasis==='pack'?'pack':'kg',quantity:String(l.priceBasis==='pack'?l.packCount:l.quantityKg),packWeight:String(l.packWeightGrams??''),price:String(l.unitPriceIdr)})),discountIdr:String(o.discountIdr),deliveryFeeIdr:String(o.deliveryFeeIdr),notes:o.notes??''});setOpen(true);};
 const manage=can('sales.manage'),cancelled=(orders??[]).filter(o=>o.orderStatus==='DIBATALKAN').length;
 const rows=(orders??[]).filter(o=>showCancelled||o.orderStatus!=='DIBATALKAN').sort((a,b)=>b.orderDate.localeCompare(a.orderDate));
 const newOrder=()=>{setForm(newForm());setEditing(null);setReason('');setError('');setOpen(true);};
 const invoiceOf=(o:SalesOrder)=>invoices?.find(i=>o.groupedInvoiceId?i.id===o.groupedInvoiceId:i.salesOrderId===o.id&&!i.billingCancelled);
 const download=async(o:SalesOrder)=>{const invoice=invoiceOf(o);if(!invoice){notify('Invoice pesanan ini belum tersedia.','error');return;}try{await printInvoice({invoice,customer:customers?.find(c=>c.id===o.customerId),orders:orders??[]});}catch(e){notify(e instanceof Error?e.message:'Gagal membuat PDF.','error');}};
 const mayInvoice=can('receivables.view'),mayGroup=manage&&can('receivables.manage');
 const tools=useRowTools<SalesOrder>({name:'Penjualan',create:manage?newOrder:undefined,
  actions:o=>mayInvoice&&o.orderStatus!=='DIBATALKAN'?[{label:o.groupedInvoiceId?'Unduh invoice gabungan (PDF)':'Unduh invoice (PDF)',icon:<FileDown size={16}/>,run:()=>void download(o)}]:[],
  bulk:list=>mayGroup&&list.length>1?[{label:'Gabungkan jadi satu invoice',icon:<Files size={16}/>,run:()=>setGrouping(list)}]:[],
  rows,id:o=>o.id,label:o=>o.orderCode,open:openOrder,editable:o=>manage&&canCorrectSaleDraft(o),
  remove:manage?{note:'Pesanan dan fakturnya dibatalkan lalu hilang dari daftar. Riwayat tetap tersimpan.',blocked:o=>canCorrectSaleDraft(o)?undefined:o.orderStatus==='DIBATALKAN'?'Sudah dibatalkan.':o.groupedInvoiceId?'Masuk faktur gabungan. Pisahkan fakturnya di Piutang dahulu.':'Sudah dikirim atau dibayar. Koreksi pengiriman atau pembayarannya dahulu.',run:(o,reason)=>cancelSaleDraftTx({id:o.id,expectedUpdatedAt:o.updatedAt,reason},currentUser)}:undefined});
 if(!can('sales.view'))return <AccessDenied moduleName="Penjualan"/>;
 if(!orders||!customers||!crops||!stock)return <LoadingState/>;
 const eligible=stock.filter(i=>i.isActive&&i.category==='HASIL_PANEN'&&['kg','gram'].includes(i.unit));
 const customerById=new Map(customers.map(c=>[c.id,c]));

 const stockOptions=[{value:'',label:'Pilih item hasil panen'},...eligible.map(i=>({value:i.id,label:i.name+' ('+i.unit+'), stok '+i.currentStock}))];
 let total:number|null=null;try{total=totalMoney(form.items.map(l=>saleSubtotal(lineInput(l))),Number(form.discountIdr),Number(form.deliveryFeeIdr));}catch{/* incomplete draft */}
 const editLine=(key:string,update:Partial<ReturnType<typeof newLine>>)=>setForm(f=>({...f,items:f.items.map(l=>l.key===key?{...l,...update}:l)}));
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{const data={requestId:form.requestId,customerId:form.customerId,orderDate:form.orderDate,deliveryDate:form.deliveryDate,items:form.items.map(lineInput),discountIdr:Number(form.discountIdr),deliveryFeeIdr:Number(form.deliveryFeeIdr),notes:form.notes};const {order,invoice}=editing?await correctSaleDraftTx({id:editing.id,expectedUpdatedAt:editing.updatedAt,reason,data},currentUser):await createSalesV2Tx(data,currentUser);
   notify(editing?'Koreksi pesanan dan faktur disimpan.':'Pesanan '+order.orderCode+' & faktur '+invoice.invoiceNumber+' dibuat. Kas dan stok belum berubah.');setOpen(false);setEditing(null);
  }catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan pesanan.');}finally{setBusy(false);}
 };
 const ship=async(e:React.FormEvent)=>{
  e.preventDefault();if(!dispatch||busy)return;setBusy(true);setError('');
  try{await dispatchSalesPartialTx({requestId:dispatch.requestId,salesOrderId:dispatch.order.id,deliveryDate:dispatch.date,items:dispatch.order.items.flatMap((l,i)=>{const q=dispatch.quantities[i].trim();return !q||Number(q)===0?[]:[{lineIndex:i,inventoryItemId:dispatch.targets[i],quantityGrams:l.priceBasis==='pack'?Number(q)*l.packWeightGrams!:milliFromInput(q)}];})},currentUser);notify('Pengiriman aktual tercatat; stok dikeluarkan sesuai jumlah.');setDispatch(null);}
  catch(err){setError(err instanceof Error?err.message:'Gagal memposting pengiriman.');}finally{setBusy(false);}
 };
 return <div className="space-y-5">
  <PageHeader title="Penjualan" subtitle="Klik kanan pesanan untuk mengunduh invoice. Centang beberapa pesanan pelanggan yang sama untuk dijadikan satu invoice." actions={can('sales.manage')&&<Button onClick={newOrder}><Plus className="w-4 h-4"/> Buat Pesanan</Button>}/>
  {can("receivables.view")&&<Link className="text-forest underline text-sm" to="/piutang">Lihat semua faktur dan pembayaran di Piutang</Link>}
  <div className="flex flex-wrap gap-1.5">{([{k:'VEG',l:'Penjualan Sayur'},{k:'HYDRO',l:'Produk Hidroponik & Margin'}] as const).map(t=><button key={t.k} type="button" onClick={()=>setTab(t.k)} className={'rounded-input px-3 py-1.5 text-xs font-medium border '+(tab===t.k?'bg-forest text-on-brand border-forest':'bg-surface text-ink-secondary border-border hover:bg-canvas')}>{t.l}</button>)}</div>
  {tab==='HYDRO'?<WorktablePanel group="hydro"/>:
  <>{cancelled>0&&<label className="inline-flex items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={showCancelled} onChange={e=>setShowCancelled(e.target.checked)}/>Tampilkan {cancelled} pesanan yang dibatalkan</label>}
  <Card padding="none" className="overflow-x-auto">{tools.bar}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Kode','Tanggal','Pelanggan','Produk','Total','Status Pesanan','Status Bayar','Stok'].map(h=><th key={h} className="text-left px-4 py-3 font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(o=><tr key={o.id} {...tools.rowProps(o)}>{tools.cell(o)}
    <td className="px-4 py-3 font-semibold">{o.orderCode}</td><td className="px-4 py-3">{formatDateShort(o.orderDate)}</td><td className="px-4 py-3">{customerById.get(o.customerId)?.name??'—'}</td><td className="px-4 py-3 min-w-40 text-xs">{o.items.map((it,k)=><div key={k}>{it.productName} · {it.priceBasis==='pack'?it.packCount+' pack × '+it.packWeightGrams+' g':it.quantityKg+' kg'}{o.recordingVersion===2&&<div className="text-ink-secondary">Dikirim {salesDispatchedGrams(o,k)} g · sisa {(it.quantityGrams??0)-salesDispatchedGrams(o,k)} g</div>}</div>)}</td>
    <td className="px-4 py-3 tabular-nums font-semibold">{formatCurrency(o.totalIdr)}</td><td className="px-4 py-3"><Badge tone="info">{ORDER_STATUS_LABELS[o.orderStatus]}</Badge></td><td className="px-4 py-3"><Badge tone={o.paymentStatus==='LUNAS'?'success':'warning'}>{PAYMENT_STATUS_LABELS[o.paymentStatus]}</Badge></td>
    <td className="px-4 py-3"><Badge tone={o.inventoryDispatched?'success':'warning'}>{o.inventoryDispatched?'Dikirim lengkap':o.dispatchEntries?.length?'Dikirim sebagian':'Belum diposting'}</Badge>{o.dispatchEntries?.map(e=><div key={e.id} className="text-xs mt-1">{formatDateShort(e.deliveryDate)}{e.items.map(i=><div key={i.lineIndex}>{o.items[i.lineIndex]?.productName??'Item'}: {i.quantityGrams} g</div>)}</div>)}{!o.inventoryDispatched&&o.recordingVersion===2&&o.orderStatus!=='DIBATALKAN'&&can('inventory.manage')&&can('sales.manage')&&<div className="mt-2"><Button variant="outline" onClick={()=>{setError('');setDispatch({order:o,requestId:generateId(),date:'',targets:o.items.map(i=>i.inventoryItemId??''),quantities:o.items.map(()=> '')});}}>Catat Pengiriman</Button></div>}{o.recordingVersion!==2&&!o.inventoryDispatched&&<p className="text-xs text-ink-secondary">Data lama: verifikasi</p>}</td>
   {tools.menuCell(o)}</tr>)}{!rows.length&&<tr><td colSpan={10} className="p-5 text-sm text-ink-secondary">Belum ada pesanan.</td></tr>}</tbody></table></Card>{tools.overlay}</>}
  {grouping&&<GroupInvoiceDialog orders={grouping} invoices={invoices??[]} customers={customers} onClose={()=>setGrouping(null)}/>}
  <Modal open={open} onClose={()=>{if(!busy)setOpen(false);}} title={editing?'Koreksi Pesanan '+editing.orderCode:'Buat Pesanan Penjualan'} maxWidth="lg">
   <form className="space-y-4" onSubmit={save}>
    {error&&<ErrorBanner message={error}/>}
    {editing&&<p className="text-sm text-ink-secondary">Hanya pesanan yang belum dibayar atau dikirim dapat dikoreksi. Nomor pesanan dan faktur tetap; histori asli tersimpan.</p>}
    <Select label="Pelanggan" required disabled={busy} value={form.customerId} onChange={e=>{const id=e.target.value;if(form.items.some(l=>l.price||l.quantity)&&!window.confirm('Ganti pelanggan dan gunakan tarif pelanggan baru? Jumlah dan harga baris direset.'))return;setForm(f=>({...f,customerId:id,items:f.items.map(l=>applyTariff(l,customerById.get(id)))}));}} options={[{value:'',label:'Pilih pelanggan'},...customers.filter(c=>c.isActive).map(c=>({value:c.id,label:c.name}))]}/>
    <div className="grid grid-cols-2 gap-3"><Input label="Tanggal Pesan" type="date" required max={getJakartaToday()} disabled={busy} value={form.orderDate} onChange={e=>setForm({...form,orderDate:e.target.value})}/><Input label="Rencana Pengiriman" type="date" required disabled={busy} min={form.orderDate} value={form.deliveryDate} onChange={e=>setForm({...form,deliveryDate:e.target.value})}/></div>
    {form.items.map((l,i)=><Card key={l.key} className="space-y-3" padding="sm">
      <div className="flex justify-between items-center"><strong className="text-sm">Item {i+1}</strong><Button variant="ghost" disabled={busy||form.items.length===1} onClick={()=>setForm(f=>({...f,items:f.items.filter(x=>x.key!==l.key)}))} aria-label={'Hapus item '+(i+1)}><Trash2 className="w-4 h-4"/></Button></div>
      <Select label="Komoditas" required disabled={busy} value={l.cropVarietyId} onChange={e=>{if(l.cropVarietyId&&(l.price||l.quantity)&&!window.confirm('Ganti komoditas dan gunakan tarif yang sesuai?'))return;editLine(l.key,applyTariff({...l,cropVarietyId:e.target.value,inventoryItemId:''},customerById.get(form.customerId)));}} options={[{value:'',label:'Pilih komoditas'},...crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName}))]}/>
      <Select label="Item stok (boleh ditentukan saat pengiriman)" disabled={busy} value={l.inventoryItemId} onChange={e=>editLine(l.key,{inventoryItemId:e.target.value})} options={stockOptions}/>
      <div className="grid grid-cols-2 gap-3">
       <Select label="Satuan jual" disabled={busy} value={l.mode} onChange={e=>editLine(l.key,{mode:e.target.value,quantity:'',packWeight:'',price:''})} options={[{value:'kg',label:'Per kg'},{value:'pack',label:'Per pack'}]}/>
       <Input label={l.mode==='pack'?'Jumlah pack':'Berat (kg)'} type="number" required disabled={busy} step={l.mode==='pack'?'1':'0.001'} min={l.mode==='pack'?'1':'0.001'} value={l.quantity} onChange={e=>editLine(l.key,{quantity:e.target.value})}/>
       {l.mode==='pack'&&<Input label="Berat per pack (gram)" hint="Isi gram per kemasan, bukan kilogram." type="number" required disabled={busy} min="1" step="1" value={l.packWeight} onChange={e=>editLine(l.key,{packWeight:e.target.value})}/>}
       <Input label={l.mode==='pack'?'Harga per pack (Rp)':'Harga per kg (Rp)'} type="number" required disabled={busy} min="1" step="1" value={l.price} onChange={e=>editLine(l.key,{price:e.target.value})} hint="Tarif master diisi otomatis jika tersedia. Harga aktual dapat diubah."/>
      </div>
    </Card>)}
    <Button variant="outline" disabled={busy||form.items.length>=30} onClick={()=>setForm(f=>({...f,items:[...f.items,applyTariff(newLine(),customerById.get(f.customerId))]}))}><Plus className="w-4 h-4"/> Tambah Item</Button>
    <div className="grid grid-cols-2 gap-3"><Input label="Diskon (Rp)" type="number" min="0" step="1" required disabled={busy} value={form.discountIdr} onChange={e=>setForm({...form,discountIdr:e.target.value})}/><Input label="Ongkir (Rp)" type="number" min="0" step="1" required disabled={busy} value={form.deliveryFeeIdr} onChange={e=>setForm({...form,deliveryFeeIdr:e.target.value})}/></div>
    <Textarea label="Catatan (opsional)" maxLength={500} disabled={busy} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
    {editing&&<ReasonField label="Alasan koreksi" disabled={busy} value={reason} onChange={setReason}/>}
    <div className="bg-canvas rounded-input p-3 text-sm">Total faktur: <strong>{total===null?'Lengkapi data':formatCurrency(total)}</strong></div>
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':editing?'Simpan Koreksi Pesanan':'Simpan Pesanan'}</Button></div>
   </form>
  </Modal>
  <Modal open={!!detail} onClose={()=>setDetail(null)} title={detail?'Detail Pesanan '+detail.orderCode:'Detail Pesanan'}>{detail&&<div className="space-y-3"><p className="text-sm text-ink-secondary">Catatan lama, pesanan yang sudah diproses, atau akses baca saja tidak bisa ditimpa. Gunakan transaksi pengiriman, pembayaran, atau koreksi ledger bila tersedia.</p><p>{customerById.get(detail.customerId)?.name??'—'} · {formatDateShort(detail.orderDate)}</p>{detail.items.map((l,i)=><Card key={i} padding="sm"><strong>{l.productName}</strong><p className="text-sm">{l.quantityKg} kg · {formatCurrency(l.subtotalIdr)}</p></Card>)}<p>Total: <strong>{formatCurrency(detail.totalIdr)}</strong></p>{detail.notes&&<p>{detail.notes}</p>}{detail.draftCorrections?.map(h=><Card key={h.requestId} padding="sm"><strong>Koreksi {formatDateShort(h.date.slice(0,10))}</strong><p>{h.reason}</p><p className="text-sm">{formatCurrency(Number(h.before.totalIdr))} → {formatCurrency(Number(h.after.totalIdr))}</p></Card>)}<Button variant="outline" onClick={()=>setDetail(null)}>Tutup</Button></div>}</Modal>
  <Modal open={!!dispatch} onClose={()=>{if(!busy)setDispatch(null);}} title="Catat Pengiriman Aktual">
   {dispatch&&<form onSubmit={ship} className="space-y-4">
    {error&&<ErrorBanner message={error}/>}
    <p className="text-sm text-ink-secondary">{dispatch.order.orderCode}. Pastikan barang benar-benar dikirim; stok akan berkurang sesuai jumlah yang benar-benar dikirim. Kosongkan baris yang belum dikirim.</p>
    <Input label="Tanggal Pengiriman Aktual" type="date" required disabled={busy} min={dispatch.order.orderDate} max={getJakartaToday()} value={dispatch.date} onChange={e=>setDispatch({...dispatch,date:e.target.value})}/>
    {dispatch.order.items.map((l,i)=>{const pack=l.priceBasis==='pack',left=(l.quantityGrams??0)-salesDispatchedGrams(dispatch.order,i),remaining=pack?left/(l.packWeightGrams||1):left/1000;return <Card key={i} padding="sm" className="space-y-2"><strong>{l.productName}</strong><Input label={pack?'Jumlah pack dikirim':'Berat dikirim (kg)'} type="number" min="0" max={remaining} step={pack?'1':'0.001'} disabled={busy||remaining<=0} value={dispatch.quantities[i]} onChange={e=>setDispatch({...dispatch,quantities:dispatch.quantities.map((q,k)=>i===k?e.target.value:q)})} hint={'Sisa '+remaining+(pack?' pack':' kg')}/><Select label="Item stok" required={Number(dispatch.quantities[i])>0} disabled={busy||!!l.inventoryItemId||remaining<=0} value={dispatch.targets[i]} onChange={e=>setDispatch({...dispatch,targets:dispatch.targets.map((t,k)=>k===i?e.target.value:t)})} options={stockOptions}/></Card>;})}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>setDispatch(null)}>Batal</Button><Button type="submit" disabled={busy||!dispatch.quantities.some(q=>Number(q)>0)}>{busy?'Memposting…':'Simpan Pengiriman'}</Button></div>
   </form>}
  </Modal>
 </div>;
};
export default SalesPage;
