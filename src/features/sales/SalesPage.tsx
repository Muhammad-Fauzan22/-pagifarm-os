import { MissingData } from '@/components/ui/MissingData';
import { NoCrops } from '@/components/ui/NoCrops';
import {listPrices,packGrams,priceRows,type Price} from '@/domain/priceBook';
import {Tabs} from '@/components/ui/Tabs';
import {askConfirm} from '@/components/ui/confirm';
import {InvoiceEditorDialog} from '@/features/receivables/InvoiceEditorDialog';
import {serverReady} from '@/app/serverReady';
import {calculateOutstandingReceivable} from '@/domain/calculations';
import {activeReturns} from '@/domain/salesReturns';
import {formatQty} from '@/domain/stockWork';
import {WEEKDAYS,weekdayOf,type DueOrder} from '@/domain/subscriptions';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {ReturnDialog} from './ReturnDialog';
import {SubscriptionsPanel} from './SubscriptionsPanel';
import {packKey,packStock} from '@/domain/packStock';
import {buildDeliveryNote,deliveryChoices} from '@/domain/deliveryNote';
import {printDeliveryNote} from '@/services/reporting/deliveryNotePdf';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import {findTariff} from '@/domain/commercialWorkflow';
import type {Customer} from '@/types/entities';
import React, { useEffect,useMemo,useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRowTools } from '@/components/ui/useRowTools';
import { MoreFields } from '@/components/ui/MoreFields';
import { ReasonField } from '@/components/ui/ReasonField';
import { FileDown,Files,MessageCircle,Pencil,Plus,Repeat,Trash2,Truck,Undo2,Wallet } from 'lucide-react';
import { printInvoice } from '@/services/reporting/printInvoice';
import { SendInvoiceDialog } from '@/features/receivables/SendInvoiceDialog';
import { GroupInvoiceDialog } from './GroupInvoiceDialog';
import { db } from '@/repositories/local/db';
import { createSalesV2Tx,dispatchSalesPartialTx,correctSaleDraftTx,cancelSaleDraftTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '@/domain/constants';
import { canCorrectSaleDraft,milliFromInput,saleSubtotal,totalMoney,salesDispatchedGrams,type SaleLineInput } from '@/domain/commerceV2';
import { formatCurrency, formatDateShort, getJakartaToday } from '@/utils/format';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { generateId } from '@/utils/id';
import type { Invoice,SalesOrder } from '@/types/entities';
import { AccessDenied,Badge,Button,CancelButton,Card,ErrorBanner,Input,LoadingState,Modal,PageHeader,Select,Textarea} from '@/components/ui';
import { WorktablePanel } from '@/features/worktables/WorktablePanel';
const newLine=()=>({key:generateId(),cropVarietyId:'',inventoryItemId:'',mode:'kg',quantity:'',packWeight:'',price:''});
const applyTariff=(line:ReturnType<typeof newLine>,customer?:Customer)=>{const t=findTariff(customer,line.cropVarietyId);return {...line,mode:t?.basis??'kg',packWeight:String(t?.packWeightGrams??''),price:t?String(t.unitPriceIdr):'',quantity:''};};
/** Tarif pelanggan dulu, lalu Daftar Harga pada tanggal pesanan. */
const priced=(line:ReturnType<typeof newLine>,customer:Customer|undefined,book:Price[],date:string)=>{const l=applyTariff(line,customer),p=l.price||!l.cropVarietyId?undefined:listPrices(book,l.cropVarietyId,date)[0];return p?{...l,mode:packGrams(p.unit)?'pack' as const:'kg' as const,packWeight:String(packGrams(p.unit)??''),price:String(p.priceIdr)}:l;};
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
 const batches=useLiveQuery(()=>db.packingBatches.toArray(),[]);
 const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [returning,setReturning]=useState<SalesOrder|null>(null);
 const [grouping,setGrouping]=useState<SalesOrder[]|null>(null);
 const stock=useLiveQuery(()=>db.inventoryItems.toArray(),[]);
 const book=useMemo(()=>priceRows(settings?.worktables),[settings]);
 const navigate=useNavigate();
 const [tab,setTab]=useState<'VEG'|'SUBS'|'HYDRO'>('VEG'),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [form,setForm]=useState(newForm);
 const [editing,setEditing]=useState<SalesOrder|null>(null),[detail,setDetail]=useState<SalesOrder|null>(null),[reason,setReason]=useState('');
 const [showCancelled,setShowCancelled]=useState(false);
 const [dispatch,setDispatch]=useState<{order:SalesOrder;requestId:string;date:string;targets:string[];quantities:string[]}|null>(null);
 const openOrder=(o:SalesOrder)=>{setError('');setReason('');if(!can('sales.manage')||!canCorrectSaleDraft(o)){setDetail(o);return;}setEditing(o);setForm({requestId:generateId(),customerId:o.customerId,orderDate:o.orderDate,deliveryDate:o.deliveryDate,items:o.items.map(l=>({key:generateId(),cropVarietyId:l.cropVarietyId,inventoryItemId:l.inventoryItemId??'',mode:l.priceBasis==='pack'?'pack':'kg',quantity:String(l.priceBasis==='pack'?l.packCount:l.quantityKg),packWeight:String(l.packWeightGrams??''),price:String(l.unitPriceIdr)})),discountIdr:String(o.discountIdr),deliveryFeeIdr:String(o.deliveryFeeIdr),notes:o.notes??''});setOpen(true);};
 const prepare=(d:DueOrder)=>{const o=d.source;setError('');setReason('');setEditing(null);setForm({requestId:d.requestId,customerId:o.customerId,orderDate:getJakartaToday(),deliveryDate:d.deliveryDate,items:o.items.map(l=>({key:generateId(),cropVarietyId:l.cropVarietyId,inventoryItemId:'',mode:l.priceBasis==='pack'?'pack':'kg',quantity:String(l.priceBasis==='pack'?l.packCount:l.quantityKg),packWeight:String(l.packWeightGrams??''),price:String(findTariff(customers?.find(c=>c.id===o.customerId),l.cropVarietyId)?.unitPriceIdr??l.unitPriceIdr)})),discountIdr:String(o.discountIdr),deliveryFeeIdr:String(o.deliveryFeeIdr),notes:d.note});setOpen(true);};
 const subscribe=async(o:SalesOrder)=>{try{await saveWorkrow('subscriptions',{id:generateId()},{orderId:o.id,weekday:weekdayOf(o.deliveryDate),startDate:getJakartaToday(),note:''});notify('Langganan tiap '+WEEKDAYS[weekdayOf(o.deliveryDate)-1]+' dibuat. Lihat di tab Langganan.');}catch(e){notify(e instanceof Error?e.message:'Gagal menyimpan.','error');}};
 const manage=can('sales.manage'),cancelled=(orders??[]).filter(o=>o.orderStatus==='DIBATALKAN').length;
 const rows=(orders??[]).filter(o=>showCancelled||o.orderStatus!=='DIBATALKAN').sort((a,b)=>b.orderDate.localeCompare(a.orderDate));
 const newOrder=()=>{setForm(newForm());setEditing(null);setReason('');setError('');setOpen(true);};
 const [params,setParams]=useSearchParams();
 useEffect(()=>{if(params.get('action')!=='new')return;if(can('sales.manage')){setForm(newForm());setEditing(null);setReason('');setError('');setOpen(true);}const next=new URLSearchParams(params);next.delete('action');setParams(next,{replace:true});},[params,setParams,can]);
 const [shaping,setShaping]=useState<{invoice:Invoice;customer?:Customer}|null>(null);
 const [sending,setSending]=useState<{invoice:Invoice;customer?:Customer}|null>(null);
 const mayShip=(o:SalesOrder)=>!o.inventoryDispatched&&o.recordingVersion===2&&o.orderStatus!=='DIBATALKAN'&&can('inventory.manage')&&can('sales.manage');
 // Isi awal: semua sisa barang terkirim hari ini, karena itu yang paling sering terjadi.
 const openShip=(o:SalesOrder)=>{setError('');setDispatch({order:o,requestId:generateId(),date:getJakartaToday(),targets:o.items.map(i=>i.inventoryItemId??''),quantities:o.items.map((l,i)=>{const left=(l.quantityGrams??0)-salesDispatchedGrams(o,i);return left<=0?'':String(l.priceBasis==='pack'?left/(l.packWeightGrams||1):left/1000);})});};
 const invoiceOf=(o:SalesOrder)=>invoices?.find(i=>o.groupedInvoiceId?i.id===o.groupedInvoiceId:i.salesOrderId===o.id&&!i.billingCancelled);
 // Langkah berikutnya setelah barang terkirim: uangnya dicatat di Piutang, dengan formulir yang langsung terbuka.
 const billOf=(o:SalesOrder)=>{const invoice=can('receivables.manage')&&can('receivables.view')&&o.orderStatus!=='DIBATALKAN'?invoiceOf(o):undefined;return invoice&&calculateOutstandingReceivable(invoice)>0?invoice:undefined;};
 const payLink=(o:SalesOrder)=>'/piutang?bayar='+encodeURIComponent(billOf(o)?.id??'');
 const download=async(o:SalesOrder)=>{const invoice=invoiceOf(o);if(!invoice){notify('Invoice pesanan ini belum tersedia.','error');return;}try{await printInvoice({invoice,customer:customers?.find(c=>c.id===o.customerId),orders:orders??[]});}catch(e){notify(e instanceof Error?e.message:'Gagal membuat PDF.','error');}};
 const deliveryNote=async(o:SalesOrder,entry:number|null)=>{try{await printDeliveryNote(buildDeliveryNote(o,customers?.find(c=>c.id===o.customerId),entry));}catch(e){notify(e instanceof Error?e.message:'Gagal membuat PDF.','error');}};
 const mayInvoice=can('receivables.view'),mayGroup=manage&&can('receivables.manage');
 const fix=(o:SalesOrder)=>manage&&canCorrectSaleDraft(o);
 const saveCell=async(o:SalesOrder,patch:Partial<{customerId:string;orderDate:string;deliveryDate:string;notes:string}>,line?:{at:number;count?:number;price?:number})=>{
  const items=o.items.map((l,i)=>{const x=line?.at===i?line:undefined,pack=l.priceBasis==='pack',packCount=pack?x?.count??l.packCount??0:null;
   return {cropVarietyId:l.cropVarietyId,inventoryItemId:l.inventoryItemId||null,packCount,packWeightGrams:pack?l.packWeightGrams??0:null,quantityGrams:pack?packCount!*(l.packWeightGrams??0):x?.count!=null?Math.round(x.count*1000):l.quantityGrams??Math.round(l.quantityKg*1000),unitPriceIdr:x?.price??l.unitPriceIdr};});
  await correctSaleDraftTx({id:o.id,expectedUpdatedAt:o.updatedAt,reason:CELL_EDIT_REASON,data:{requestId:generateId(),customerId:o.customerId,orderDate:o.orderDate,deliveryDate:o.deliveryDate,items,discountIdr:o.discountIdr,deliveryFeeIdr:o.deliveryFeeIdr,notes:o.notes??'',...patch}},currentUser);
 };
 const tools=useRowTools<SalesOrder>({name:'Penjualan', date:o=>o.orderDate,create:manage?newOrder:undefined,
  actions:o=>[...(billOf(o)?[{label:'Catat pembayaran',icon:<Wallet size={16}/>,run:()=>navigate(payLink(o))}]:[]),...(mayInvoice&&o.orderStatus!=='DIBATALKAN'?[{label:o.groupedInvoiceId?'Unduh invoice gabungan (PDF)':'Unduh invoice (PDF)',icon:<FileDown size={16}/>,run:()=>void download(o)},{label:'Atur isi invoice, unduh Word',icon:<Pencil size={16}/>,run:()=>{const invoice=invoiceOf(o);if(invoice)setShaping({invoice,customer:customers?.find(c=>c.id===o.customerId)});else notify('Invoice pesanan ini belum tersedia.','error');}},{label:'Kirim invoice ke WhatsApp',icon:<MessageCircle size={16}/>,run:()=>{const invoice=invoiceOf(o);if(invoice)setSending({invoice,customer:customers?.find(c=>c.id===o.customerId)});else notify('Invoice pesanan ini belum tersedia.','error');}}]:[]),...deliveryChoices(o).map(c=>({label:c.label+' (PDF)',icon:<Truck size={16}/>,run:()=>void deliveryNote(o,c.entry)})),...(serverReady&&manage&&o.recordingVersion===2&&o.orderStatus!=='DIBATALKAN'?[...(o.dispatchEntries?.length||o.inventoryDispatched?[{label:'Catat retur',icon:<Undo2 size={16}/>,run:()=>setReturning(o)}]:[]),{label:'Jadikan langganan mingguan',icon:<Repeat size={16}/>,run:()=>void subscribe(o)}]:[])],
  bulk:list=>mayGroup&&list.length>1?[{label:'Gabungkan jadi satu invoice',icon:<Files size={16}/>,run:()=>setGrouping(list)}]:[],
  rows,id:o=>o.id,label:o=>o.orderCode,open:openOrder,locked:(o,c)=>c==='Total'&&fix(o)?'Total dihitung otomatis dari jumlah dan harga di kolom Produk.':!fix(o)&&['Tanggal','Pelanggan','Produk','Total','Rencana Kirim','Catatan'].includes(c)?'Pesanan ini sudah dikirim, dibayar, atau digabung ke satu invoice, jadi isinya dikunci.':undefined,editable:o=>manage&&canCorrectSaleDraft(o),
  remove:manage?{note:'Pesanan dan fakturnya dibatalkan lalu hilang dari daftar. Riwayat tetap tersimpan.',blocked:o=>canCorrectSaleDraft(o)?undefined:o.orderStatus==='DIBATALKAN'?'Sudah dibatalkan.':o.groupedInvoiceId?{text:'Pesanan ini masuk invoice gabungan. Pisahkan dulu invoicenya.',to:'/piutang',toLabel:'Buka Piutang'}:o.paymentStatus!=='BELUM_DIBAYAR'?{text:'Pesanan ini sudah dibayar. Batalkan dulu pembayarannya di Riwayat Pembayaran.',to:'/piutang',toLabel:'Buka Piutang'}:'Barangnya sudah dikirim dan stoknya sudah keluar, jadi pesanan ini tidak bisa dihapus.',run:(o,reason)=>cancelSaleDraftTx({id:o.id,expectedUpdatedAt:o.updatedAt,reason},currentUser)}:undefined});
 if(!can('sales.view'))return <AccessDenied moduleName="Penjualan"/>;
 if(!orders||!customers||!crops||!stock)return <LoadingState/>;
 const eligible=stock.filter(i=>i.isActive&&i.category==='HASIL_PANEN'&&['kg','gram'].includes(i.unit));
 const customerById=new Map(customers.map(c=>[c.id,c]));

 const stockOptions=[{value:'',label:'Pilih item hasil panen'},...eligible.map(i=>({value:i.id,label:i.name+' ('+i.unit+'), stok '+i.currentStock}))];
 let total:number|null=null;try{total=totalMoney(form.items.map(l=>saleSubtotal(lineInput(l))),Number(form.discountIdr),Number(form.deliveryFeeIdr));}catch{/* incomplete draft */}
 const packs=can('packing.manage')||can('reports.view')?packStock(batches??[],orders,editing?.id):null;
 const packHint=(l:ReturnType<typeof newLine>)=>{const x=packs?.get(packKey(l.cropVarietyId,Number(l.packWeight)));if(!x)return undefined;const wanted=Number(l.quantity)||0;return 'Siap jual '+x.ready+' pack'+(x.reserved?', '+x.reserved+' sudah dipesan':'')+(wanted>x.free?'. Perlu dikemas '+(wanted-Math.max(0,x.free))+' pack lagi.':'.');};
 const editLine=(key:string,update:Partial<ReturnType<typeof newLine>>)=>setForm(f=>({...f,items:f.items.map(l=>l.key===key?{...l,...update}:l)}));
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();if(busy)return;setBusy(true);setError('');
  try{const data={requestId:form.requestId,customerId:form.customerId,orderDate:form.orderDate,deliveryDate:form.deliveryDate,items:form.items.map(lineInput),discountIdr:Number(form.discountIdr),deliveryFeeIdr:Number(form.deliveryFeeIdr),notes:form.notes};const {order,invoice}=editing?await correctSaleDraftTx({id:editing.id,expectedUpdatedAt:editing.updatedAt,reason,data},currentUser):await createSalesV2Tx(data,currentUser);
   notify(editing?'Koreksi pesanan dan faktur disimpan.':'Pesanan '+order.orderCode+' & faktur '+invoice.invoiceNumber+' dibuat. Kas dan stok belum berubah.');setOpen(false);setEditing(null);
  }catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan pesanan.');}finally{setBusy(false);}
 };
 const ship=async(e:React.FormEvent)=>{
  e.preventDefault();if(!dispatch||busy)return;setBusy(true);setError('');
  try{await dispatchSalesPartialTx({requestId:dispatch.requestId,salesOrderId:dispatch.order.id,deliveryDate:dispatch.date,items:dispatch.order.items.flatMap((l,i)=>{const q=dispatch.quantities[i].trim();return !q||Number(q)===0?[]:[{lineIndex:i,inventoryItemId:dispatch.targets[i],quantityGrams:l.priceBasis==='pack'?Number(q)*l.packWeightGrams!:milliFromInput(q)}];})},currentUser);notify('Pengiriman tersimpan dan stok sudah dikurangi.');setDispatch(null);}
  catch(err){setError(err instanceof Error?err.message:'Gagal mencatat pengiriman.');}finally{setBusy(false);}
 };
 return <div className="space-y-5">
  <PageHeader title="Penjualan" subtitle="Klik kanan, atau tekan titik tiga di HP, untuk invoice dan surat jalan. Centang beberapa pesanan untuk menjadikannya satu invoice." actions={can('sales.manage')&&<Button onClick={newOrder}><Plus className="w-4 h-4"/> Buat Pesanan</Button>}/>
  {can("receivables.view")&&<Link className="text-forest underline text-sm" to="/piutang">Lihat semua faktur dan pembayaran di Piutang</Link>}
  <Tabs label="Bagian penjualan" value={tab} onChange={setTab} options={[{k:'VEG',l:'Penjualan sayur'},...(serverReady?[{k:'SUBS',l:'Langganan'}] as const:[]),{k:'HYDRO',l:'Produk hidroponik'}]}/>
  {tab==='HYDRO'?<WorktablePanel group="hydro"/>:tab==='SUBS'?<SubscriptionsPanel rows={settings?.worktables?.subscriptions??[]} orders={orders} customers={customers} prepare={prepare}/>:
  <>{cancelled>0&&<label className="inline-flex items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={showCancelled} onChange={e=>setShowCancelled(e.target.checked)}/>Tampilkan {cancelled} pesanan yang dibatalkan</label>}
  <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(o=>({title:customerById.get(o.customerId)?.name??o.orderCode,amount:formatCurrency(o.totalIdr),detail:<>{o.orderCode} · kirim {formatDateShort(o.deliveryDate)}<br/>{o.items.map(i=>i.productName).join(', ')}</>,badges:<><Badge tone="info">{ORDER_STATUS_LABELS[o.orderStatus]}</Badge><Badge tone={o.paymentStatus==='LUNAS'?'success':'warning'}>{PAYMENT_STATUS_LABELS[o.paymentStatus]}</Badge></>,action:mayShip(o)?<Button size="sm" variant="outline" onClick={()=>openShip(o)}>Catat Pengiriman</Button>:billOf(o)&&<Link className="inline-flex min-h-[40px] items-center rounded-input border border-line px-3 text-sm font-medium text-ink" to={payLink(o)}>Catat pembayaran</Link>}))}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Kode','Tanggal','Pelanggan','Produk','Total','Status Pesanan','Status Bayar','Stok','Rencana Kirim','Catatan'].map(h=><th key={h} className="text-left px-4 py-3 font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(o=><tr key={o.id} {...tools.rowProps(o)}>{tools.cell(o)}
    <td className="px-4 py-3 font-semibold">{o.orderCode}</td><td className="px-4 py-3"><InlineEditableCell label={'Tanggal '+o.orderCode} kind="date" value={o.orderDate} editable={fix(o)} onSave={v=>saveCell(o,{orderDate:v})}>{formatDateShort(o.orderDate)}</InlineEditableCell></td><td className="px-4 py-3"><InlineEditableCell label={'Pelanggan '+o.orderCode} options={customers.filter(c=>c.isActive||c.id===o.customerId).map(c=>({value:c.id,label:c.name}))} value={o.customerId} editable={fix(o)} onSave={v=>saveCell(o,{customerId:v})}>{customerById.get(o.customerId)?.name??'—'}</InlineEditableCell></td><td className="px-4 py-3 min-w-40 text-xs">{o.items.map((it,k)=><div key={k}>{it.productName}{it.priceBasis==='pack'?' ('+it.packWeightGrams+' g)':''}<div className="flex flex-wrap items-start gap-x-1.5"><InlineEditableCell label={'Jumlah '+it.productName+' '+o.orderCode} kind="number" min={it.priceBasis==='pack'?1:0.001} step={it.priceBasis==='pack'?1:0.001} value={it.priceBasis==='pack'?it.packCount??'':it.quantityKg} editable={fix(o)} onSave={v=>saveCell(o,{},{at:k,count:Number(v)})}>{it.priceBasis==='pack'?it.packCount+' pack':it.quantityKg+' kg'}</InlineEditableCell><span>×</span><InlineEditableCell label={'Harga '+it.productName+' '+o.orderCode} kind="number" min={1} step={1} value={it.unitPriceIdr} editable={fix(o)} onSave={v=>saveCell(o,{},{at:k,price:Number(v)})}>{formatCurrency(it.unitPriceIdr)}</InlineEditableCell></div>{o.recordingVersion===2&&<div className="text-ink-secondary">Dikirim {salesDispatchedGrams(o,k)} g · sisa {(it.quantityGrams??0)-salesDispatchedGrams(o,k)} g</div>}</div>)}</td>
    <td className="px-4 py-3 tabular-nums font-semibold">{formatCurrency(o.totalIdr)}</td><td className="px-4 py-3"><Badge tone="info">{ORDER_STATUS_LABELS[o.orderStatus]}</Badge></td><td className="px-4 py-3"><Badge tone={o.paymentStatus==='LUNAS'?'success':'warning'}>{PAYMENT_STATUS_LABELS[o.paymentStatus]}</Badge></td>
    <td className="px-4 py-3"><Badge tone={o.inventoryDispatched?'success':'warning'}>{o.inventoryDispatched?'Dikirim lengkap':o.dispatchEntries?.length?'Dikirim sebagian':'Belum masuk stok'}</Badge>{activeReturns(o).map(r=><div key={r.id} className="text-xs mt-1 text-status-danger">Retur {formatDateShort(r.returnDate)}: {formatQty(r.items.reduce((n,i)=>n+i.quantityGrams,0)/1000)} kg</div>)}{o.dispatchEntries?.map(e=><div key={e.id} className="text-xs mt-1">{formatDateShort(e.deliveryDate)}{e.items.map(i=><div key={i.lineIndex}>{o.items[i.lineIndex]?.productName??'Item'}: {i.quantityGrams} g</div>)}</div>)}{mayShip(o)&&<div className="mt-2"><Button variant="outline" onClick={()=>openShip(o)}>Catat Pengiriman</Button></div>}{o.recordingVersion!==2&&!o.inventoryDispatched&&<p className="text-xs text-ink-secondary">Data lama: verifikasi</p>}</td>
    <td className="px-4 py-3"><InlineEditableCell label={'Rencana kirim '+o.orderCode} kind="date" value={o.deliveryDate} editable={fix(o)} onSave={v=>saveCell(o,{deliveryDate:v})}>{formatDateShort(o.deliveryDate)}</InlineEditableCell></td><td className="px-4 py-3"><InlineEditableCell label={'Catatan '+o.orderCode} required={false} value={o.notes??''} editable={fix(o)} onSave={v=>saveCell(o,{notes:v})}/></td>
   {tools.menuCell(o)}</tr>)}{!rows.length&&<tr><td colSpan={12} className="p-5 text-sm text-ink-secondary">Belum ada pesanan.</td></tr>}</tbody></table></Card>{tools.overlay}</>}
  {shaping&&<InvoiceEditorDialog {...shaping} onClose={()=>setShaping(null)}/>}
  {sending&&<SendInvoiceDialog {...sending} onClose={()=>setSending(null)}/>}
  {returning&&<ReturnDialog order={orders.find(o=>o.id===returning.id)??returning} outstandingIdr={(i=>i?calculateOutstandingReceivable(i):0)(invoiceOf(returning))} onClose={()=>setReturning(null)}/>}
  {grouping&&<GroupInvoiceDialog orders={grouping} invoices={invoices??[]} customers={customers} onClose={()=>setGrouping(null)}/>}
  <Modal open={open} onClose={()=>{if(!busy)setOpen(false);}} title={editing?'Koreksi Pesanan '+editing.orderCode:'Buat Pesanan Penjualan'} maxWidth="lg">
   <form className="space-y-4" onSubmit={save}>
    {error&&<ErrorBanner message={error}/>}
    {editing&&<p className="text-sm text-ink-secondary">Hanya pesanan yang belum dibayar atau dikirim dapat dikoreksi. Nomor pesanan dan faktur tetap; histori asli tersimpan.</p>}
    {!customers.some(c=>c.isActive)&&<MissingData text="Belum ada pelanggan." to={can('customers.view')?'/pelanggan':undefined} label="Tambah di menu Pelanggan"/>}
    <Select label="Pelanggan" required disabled={busy} value={form.customerId} onChange={async e=>{const id=e.target.value;if(form.items.some(l=>l.price||l.quantity)&&!await askConfirm('Ganti pelanggan dan gunakan tarif pelanggan baru? Jumlah dan harga baris direset.','Ganti pelanggan'))return;setForm(f=>({...f,customerId:id,items:f.items.map(l=>priced(l,customerById.get(id),book,f.orderDate))}));}} options={[{value:'',label:'Pilih pelanggan'},...customers.filter(c=>c.isActive).map(c=>({value:c.id,label:c.name}))]}/>
    <Input label="Rencana Pengiriman" type="date" required disabled={busy} min={form.orderDate} value={form.deliveryDate} onChange={e=>setForm({...form,deliveryDate:e.target.value})}/>
    {!crops.some(c=>c.isActive)&&<NoCrops/>}
    {form.items.map((l,i)=><Card key={l.key} className="space-y-3" padding="sm">
      <div className="flex justify-between items-center"><strong className="text-sm">Item {i+1}</strong><Button variant="ghost" disabled={busy||form.items.length===1} onClick={()=>setForm(f=>({...f,items:f.items.filter(x=>x.key!==l.key)}))} aria-label={'Hapus item '+(i+1)}><Trash2 className="w-4 h-4"/></Button></div>
      <Select label="Komoditas" required disabled={busy} value={l.cropVarietyId} onChange={async e=>{const cropVarietyId=e.target.value;if(l.cropVarietyId&&(l.price||l.quantity)&&!await askConfirm('Ganti komoditas dan gunakan tarif yang sesuai?','Ganti komoditas'))return;editLine(l.key,priced({...l,cropVarietyId,inventoryItemId:''},customerById.get(form.customerId),book,form.orderDate));}} options={[{value:'',label:'Pilih komoditas'},...crops.filter(c=>c.isActive).map(c=>({value:c.id,label:c.varietyName}))]}/>
      <div className="grid pf-pair grid-cols-2 gap-3">
       <Select label="Satuan jual" disabled={busy} value={l.mode} onChange={e=>{const mode=e.target.value as 'kg'|'pack',p=listPrices(book,l.cropVarietyId,form.orderDate).find(x=>!!packGrams(x.unit)===(mode==='pack'));editLine(l.key,{mode,quantity:'',packWeight:String(p&&packGrams(p.unit)||''),price:p?String(p.priceIdr):''});}} options={[{value:'kg',label:'Per kg'},{value:'pack',label:'Per pack'}]}/>
       <Input label={l.mode==='pack'?'Jumlah pack':'Berat (kg)'} hint={l.mode==='pack'?packHint(l):undefined} type="number" required disabled={busy} step={l.mode==='pack'?'1':'0.001'} min={l.mode==='pack'?'1':'0.001'} value={l.quantity} onChange={e=>editLine(l.key,{quantity:e.target.value})}/>
       {l.mode==='pack'&&<Input label="Berat per pack (gram)" hint="Isi gram per kemasan, bukan kilogram." type="number" required disabled={busy} min="1" step="1" value={l.packWeight} onChange={e=>editLine(l.key,{packWeight:e.target.value})}/>}
       <Input label={l.mode==='pack'?'Harga per pack (Rp)':'Harga per kg (Rp)'} type="number" required disabled={busy} min="1" step="1" value={l.price} onChange={e=>editLine(l.key,{price:e.target.value})} hint="Terisi otomatis dari tarif pelanggan atau Daftar Harga, dan boleh diubah."/>
      </div>
    </Card>)}
    <Button variant="outline" disabled={busy||form.items.length>=30} onClick={()=>setForm(f=>({...f,items:[...f.items,applyTariff(newLine(),customerById.get(f.customerId))]}))}><Plus className="w-4 h-4"/> Tambah Item</Button>
    <MoreFields key={editing?.id??form.requestId} open={!!editing} summary={'Tanggal pesan '+formatDateShort(form.orderDate)+', diskon '+formatCurrency(Number(form.discountIdr)||0)+', ongkir '+formatCurrency(Number(form.deliveryFeeIdr)||0)}>
     <Input label="Tanggal Pesan" type="date" required max={getJakartaToday()} disabled={busy} value={form.orderDate} onChange={e=>setForm({...form,orderDate:e.target.value})}/>
     <div className="grid grid-cols-2 gap-3"><Input label="Diskon (Rp)" type="number" min="0" step="1" required disabled={busy} value={form.discountIdr} onChange={e=>setForm({...form,discountIdr:e.target.value})}/><Input label="Ongkir (Rp)" type="number" min="0" step="1" required disabled={busy} value={form.deliveryFeeIdr} onChange={e=>setForm({...form,deliveryFeeIdr:e.target.value})}/></div>
     <Textarea label="Catatan (opsional)" maxLength={500} disabled={busy} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
     {form.items.map((l,i)=><Select key={l.key} label={'Item stok untuk '+(crops.find(c=>c.id===l.cropVarietyId)?.varietyName??'item '+(i+1))} hint="Boleh ditentukan saat pengiriman." disabled={busy} value={l.inventoryItemId} onChange={e=>editLine(l.key,{inventoryItemId:e.target.value})} options={stockOptions}/>)}
    </MoreFields>
    {editing&&<ReasonField label="Alasan koreksi" disabled={busy} value={reason} onChange={setReason}/>}
    <div className="bg-canvas rounded-input p-3 text-sm">Total faktur: <strong>{total===null?'Lengkapi data':formatCurrency(total)}</strong></div>
    <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setOpen(false)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':editing?'Simpan Koreksi Pesanan':'Simpan Pesanan'}</Button></div>
   </form>
  </Modal>
  <Modal open={!!detail} onClose={()=>setDetail(null)} title={detail?'Detail Pesanan '+detail.orderCode:'Detail Pesanan'}>{detail&&<div className="space-y-3"><p className="text-sm text-ink-secondary">Catatan lama, pesanan yang sudah diproses, atau akses baca saja tidak bisa ditimpa. Pakai Catat Pengiriman atau Catat Pembayaran.</p><p>{customerById.get(detail.customerId)?.name??'—'} · {formatDateShort(detail.orderDate)}</p>{detail.items.map((l,i)=><Card key={i} padding="sm"><strong>{l.productName}</strong><p className="text-sm">{l.quantityKg} kg · {formatCurrency(l.subtotalIdr)}</p></Card>)}<p>Total: <strong>{formatCurrency(detail.totalIdr)}</strong></p>{detail.notes&&<p>{detail.notes}</p>}{detail.draftCorrections?.map(h=><Card key={h.requestId} padding="sm"><strong>Koreksi {formatDateShort(h.date.slice(0,10))}</strong><p>{h.reason}</p><p className="text-sm">{formatCurrency(Number(h.before.totalIdr))} → {formatCurrency(Number(h.after.totalIdr))}</p></Card>)}<CancelButton onClick={()=>setDetail(null)}>Tutup</CancelButton></div>}</Modal>
  <Modal open={!!dispatch} onClose={()=>{if(!busy)setDispatch(null);}} title="Catat Pengiriman Aktual">
   {dispatch&&<form onSubmit={ship} className="space-y-4">
    {error&&<ErrorBanner message={error}/>}
    <p className="text-sm text-ink-secondary">{dispatch.order.orderCode}. Pastikan barang benar-benar dikirim; stok akan berkurang sesuai jumlah yang benar-benar dikirim. Kosongkan baris yang belum dikirim.</p>
    <Input label="Tanggal Pengiriman Aktual" type="date" required disabled={busy} min={dispatch.order.orderDate} max={getJakartaToday()} value={dispatch.date} onChange={e=>setDispatch({...dispatch,date:e.target.value})}/>
    {dispatch.order.items.map((l,i)=>{const pack=l.priceBasis==='pack',left=(l.quantityGrams??0)-salesDispatchedGrams(dispatch.order,i),remaining=pack?left/(l.packWeightGrams||1):left/1000;return <Card key={i} padding="sm" className="space-y-2"><strong>{l.productName}</strong><Input label={pack?'Jumlah pack dikirim':'Berat dikirim (kg)'} type="number" min="0" max={remaining} step={pack?'1':'0.001'} disabled={busy||remaining<=0} value={dispatch.quantities[i]} onChange={e=>setDispatch({...dispatch,quantities:dispatch.quantities.map((q,k)=>i===k?e.target.value:q)})} hint={'Sisa '+remaining+(pack?' pack':' kg')}/><Select label="Item stok" required={Number(dispatch.quantities[i])>0} disabled={busy||!!l.inventoryItemId||remaining<=0} value={dispatch.targets[i]} onChange={e=>setDispatch({...dispatch,targets:dispatch.targets.map((t,k)=>k===i?e.target.value:t)})} options={stockOptions}/></Card>;})}
    <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setDispatch(null)}>Batal</CancelButton><Button type="submit" disabled={busy||!dispatch.quantities.some(q=>Number(q)>0)}>{busy?'Menyimpan…':'Simpan Pengiriman'}</Button></div>
   </form>}
  </Modal>
 </div>;
};
export default SalesPage;
