import {useState} from 'react';
import type {Customer,Invoice,SalesOrder} from '@/types/entities';
import {useApp} from '@/app/providers/AppContext';
import {Button,ErrorBanner,Modal} from '@/components/ui';
import {groupInvoicesTx} from '@/repositories/local/store';
import {printInvoice} from '@/services/reporting/printInvoice';
import {formatCurrency,formatDateShort} from '@/utils/format';
import {generateId} from '@/utils/id';

/** Alasan pesanan tidak bisa ikut digabung. Aturan akhirnya tetap diperiksa saat menyimpan. */
function groupBlocker(order:SalesOrder,invoice:Invoice|undefined):string|undefined{
 if(order.orderStatus==='DIBATALKAN')return 'Pesanan dibatalkan.';
 if(order.groupedInvoiceId)return 'Sudah masuk invoice gabungan.';
 if(!invoice||invoice.billingCancelled)return 'Belum punya invoice aktif.';
 if(invoice.paidAmountIdr||invoice.creditAmountIdr)return 'Sudah ada pembayaran.';
}
export function GroupInvoiceDialog({orders,invoices,customers,onClose}:{orders:SalesOrder[];invoices:Invoice[];customers:Customer[];onClose:()=>void}){
 const {currentUser,notify}=useApp();
 const [list]=useState(()=>orders.map(order=>{const invoice=invoices.find(i=>i.salesOrderId===order.id&&!i.billingCancelled);return {order,invoice,problem:groupBlocker(order,invoice)};}));
 const [requestId]=useState(generateId),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const ready=list.filter(x=>!x.problem),names=[...new Set(ready.map(x=>x.order.customerId))].map(id=>customers.find(c=>c.id===id)?.name??'Pelanggan');
 const blocked=names.length>1?'Satu invoice hanya untuk satu pelanggan. Pilihan Anda berisi: '+names.join(', ')+'.':ready.length<2?'Pilih minimal dua pesanan yang belum dibayar.':'';
 const save=async()=>{
  if(busy||blocked)return;setBusy(true);setError('');
  let invoice:Invoice;
  try{invoice=await groupInvoicesTx({requestId,invoiceIds:ready.map(x=>x.invoice!.id),expectedUpdatedAts:ready.map(x=>x.invoice!.updatedAt)},currentUser);}
  catch(e){setError(e instanceof Error?e.message:'Gagal menggabungkan invoice.');setBusy(false);return;}
  notify('Invoice gabungan dibuat untuk '+ready.length+' pesanan.');onClose();
  try{await printInvoice({invoice,customer:customers.find(c=>c.id===invoice.customerId),orders:ready.map(x=>x.order)});}
  catch{notify('Invoice sudah dibuat, tetapi PDF gagal diunduh. Unduh ulang lewat klik kanan pesanan.','error');}
 };
 return <Modal open title="Gabungkan jadi satu invoice" maxWidth="md" onClose={()=>{if(!busy)onClose();}}><div className="space-y-4">
  {error&&<ErrorBanner message={error}/>}
  {blocked?<ErrorBanner message={blocked}/>:<p className="text-sm text-ink-secondary">Untuk <strong>{names[0]}</strong>. Invoice masing-masing pesanan digantikan satu invoice baru, dan jatuh temponya mengikuti yang paling awal. Bisa dipisahkan lagi di Piutang selama belum dibayar.</p>}
  <ul className="max-h-64 overflow-y-auto divide-y divide-line rounded-input border border-line text-sm">{list.map(({order,problem})=><li key={order.id} className="flex justify-between gap-3 px-3 py-2"><span><strong>{order.orderCode}</strong><span className="block text-xs text-ink-secondary">{formatDateShort(order.orderDate)}{problem&&' · dilewati: '+problem}</span></span><span className={'tabular-nums '+(problem?'line-through text-ink-muted':'')}>{formatCurrency(order.totalIdr)}</span></li>)}</ul>
  {!blocked&&<p className="flex justify-between font-semibold"><span>Total invoice</span><span className="tabular-nums">{formatCurrency(ready.reduce((n,x)=>n+x.invoice!.originalAmountIdr,0))}</span></p>}
  <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onClose}>{blocked?'Tutup':'Batal'}</Button>{!blocked&&<Button disabled={busy} onClick={()=>void save()}>{busy?'Membuat…':'Buat & unduh PDF'}</Button>}</div>
 </div></Modal>;
}
