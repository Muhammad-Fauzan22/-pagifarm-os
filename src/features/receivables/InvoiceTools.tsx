import {InvoiceEditorDialog} from './InvoiceEditorDialog';
import {SendInvoiceDialog} from './SendInvoiceDialog';
import {printInvoice} from '@/services/reporting/printInvoice';
import {useState} from 'react';
import {FileDown,Files,Pencil,Send} from 'lucide-react';
import {useRowTools} from '@/components/ui/useRowTools';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {groupInvoicesTx,setPaymentMappingTx,splitInvoiceGroupTx} from '@/repositories/local/store';
import {useApp} from '@/app/providers/AppContext';
import {Badge,Button,Card,Modal,Select,ErrorBanner} from '@/components/ui';
import {paymentMethods,methodLabels,compatibleAccount,type PaymentMapping} from '@/domain/commercialWorkflow';
import {formatCurrency,formatDateShort} from '@/utils/format';
import {generateId} from '@/utils/id';
import type {Invoice} from '@/types/entities';
import {calculateOutstandingReceivable} from '@/domain/calculations';
const billState=(i:Invoice)=>i.supersededByInvoiceId?'Digabung':i.billingCancelled?'Dibatalkan':calculateOutstandingReceivable(i)===0?'Lunas':'Aktif';
export function InvoiceTools(){
 const {currentUser,can,notify}=useApp();
 const invoices=useLiveQuery(()=>db.invoices.toArray(),[])??[],orders=useLiveQuery(()=>db.salesOrders.toArray(),[])??[],customers=useLiveQuery(()=>db.customers.toArray(),[])??[],accounts=useLiveQuery(()=>db.financialAccounts.toArray(),[])??[],events=useLiveQuery(()=>db.trainingEvents.toArray(),[])??[],settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [shaping,setShaping]=useState<Invoice|null>(null);
 const [sending,setSending]=useState<Invoice|null>(null);
 const [group,setGroup]=useState(false),[choice,setChoice]=useState<string[]>([]),[request,setRequest]=useState(''),[filter,setFilter]=useState(''),[mapping,setMapping]=useState<PaymentMapping|null>(null),[revision,setRevision]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const eligible=invoices.filter(i=>!i.trainingEventId&&!i.salesOrderIds&&!i.supersededByInvoiceId&&!i.billingCancelled&&!i.paidAmountIdr&&!i.creditAmountIdr&&orders.some(o=>o.id===i.salesOrderId&&o.orderStatus!=='DIBATALKAN'&&!o.groupedInvoiceId));
 const first=eligible.find(i=>i.id===choice[0]);const total=eligible.filter(i=>choice.includes(i.id)).reduce((n,i)=>n+i.originalAmountIdr,0);
 const label=(i:Invoice)=>[i.invoiceNumber,orders.find(o=>o.id===i.salesOrderId)?.orderCode,customers.find(c=>c.id===i.customerId)?.name].filter(Boolean).join(' · ');
 const mayGroup=can('sales.manage')&&can('receivables.manage');
 const openGroup=(ids:string[])=>{setChoice(ids);setRequest(generateId());setFilter('');setError('');setGroup(true);};
 const rows=invoices.slice().sort((a,b)=>b.invoiceDate.localeCompare(a.invoiceDate));
 const tools=useRowTools<Invoice>({name:'Semua invoice', date:i=>i.invoiceDate,rows,id:i=>i.id,label:i=>i.invoiceNumber,
  actions:i=>[{label:'Atur isi, unduh Word',icon:<Pencil size={16}/>,run:()=>setShaping(i)},{label:'Unduh PDF',icon:<FileDown size={16}/>,run:()=>void printInvoice({invoice:i,customer:customers.find(c=>c.id===i.customerId),orders,event:events.find(e=>e.id===i.trainingEventId)}).catch(e=>notify(e.message,'error'))},{label:'Kirim invoice ke WhatsApp',icon:<Send size={16}/>,run:()=>setSending(i)}],
  bulk:list=>mayGroup&&list.length>1?[{label:'Gabungkan jadi satu invoice',icon:<Files size={16}/>,run:()=>{
   if(list.some(i=>!eligible.some(e=>e.id===i.id))){notify('Pilih hanya invoice pesanan yang belum dibayar dan belum digabung.','error');return;}
   if(new Set(list.map(i=>i.customerId)).size>1){notify('Invoice gabungan hanya untuk satu pelanggan yang sama.','error');return;}
   openGroup(list.map(i=>i.id));}}]:[],
  remove:mayGroup?{verb:'Batalkan',note:'Invoice gabungan dibatalkan dan invoice asalnya aktif kembali.',
   blocked:i=>i.billingCancelled?'Sudah dibatalkan.':!i.salesOrderIds?'Bukan invoice gabungan. Batalkan di bagian Belum lunas.':i.paidAmountIdr?'Sudah ada pembayaran. Batalkan pembayarannya dahulu.':undefined,
   run:(i,reason)=>splitInvoiceGroupTx({id:i.id,expectedUpdatedAt:i.updatedAt,reason},currentUser)}:undefined});
 return <>{shaping&&<InvoiceEditorDialog invoice={shaping} customer={customers.find(c=>c.id===shaping.customerId)} onClose={()=>setShaping(null)}/>}{sending&&<SendInvoiceDialog invoice={sending} customer={customers.find(c=>c.id===sending.customerId)} onClose={()=>setSending(null)}/>}<Card padding="none">
 <div className="flex flex-wrap justify-between gap-2 items-center p-4"><h2 className="font-semibold">Gabungkan atau kirim ulang</h2><div className="flex flex-wrap gap-2">{mayGroup&&<Button variant="outline" onClick={()=>openGroup([])}>Gabungkan invoice</Button>}{can('finance.manage')&&settings&&<Button variant="outline" onClick={()=>{setMapping(settings.paymentMapping??{});setRevision(settings.updatedAt);setError('');}}>Atur metode bayar</Button>}</div></div>
 <div className="overflow-x-auto">{tools.bar}{tools.cards(i=>({title:customers.find(c=>c.id===i.customerId)?.name??i.invoiceNumber,amount:formatCurrency(i.originalAmountIdr),detail:i.invoiceNumber+' · '+formatDateShort(i.invoiceDate),badges:<Badge tone={billState(i)==='Lunas'?'success':billState(i)==='Aktif'?'info':'neutral'}>{billState(i)}</Badge>}))}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['No. invoice','Sumber','Pelanggan','Tanggal','Total','Status'].map(t=><th key={t} className="text-left px-4 py-3 font-medium">{t}</th>)}{tools.menuHead}</tr></thead><tbody className="divide-y divide-line">{tools.view.map(i=><tr key={i.id} {...tools.rowProps(i)}>{tools.cell(i)}<td className="px-4 py-3 font-semibold">{i.invoiceNumber}</td><td className="px-4 py-3">{i.trainingEventId?'Pelatihan':(i.salesOrderIds??[i.salesOrderId]).map(id=>orders.find(o=>o.id===id)?.orderCode).filter(Boolean).join(', ')||'—'}</td><td className="px-4 py-3">{customers.find(c=>c.id===i.customerId)?.name??'—'}</td><td className="px-4 py-3">{formatDateShort(i.invoiceDate)}</td><td className="px-4 py-3">{formatCurrency(i.originalAmountIdr)}</td><td className="px-4 py-3">{billState(i)}</td>{tools.menuCell(i)}</tr>)}{!rows.length&&<tr><td colSpan={8} className="p-4 text-ink-secondary">Belum ada invoice.</td></tr>}</tbody></table></div></Card>{tools.overlay}
 <Modal open={group} onClose={()=>{if(!busy)setGroup(false);}} title="Gabungkan faktur pesanan"><div className="space-y-3">{error&&<ErrorBanner message={error}/>}<p className="text-sm">Pilih minimal dua faktur belum dibayar dari pelanggan yang sama. Faktur asal diarsipkan sebagai digabung, jatuh tempo mengikuti tanggal paling awal. Pembayaran dialokasikan sesuai urutan pilihan.</p><input className="w-full border border-line rounded-input p-2" placeholder="Cari kode atau pelanggan" value={filter} onChange={e=>setFilter(e.target.value)}/><div className="max-h-64 overflow-y-auto space-y-2">{eligible.filter(i=>label(i).toLowerCase().includes(filter.toLowerCase())).map(i=><label key={i.id} className="flex gap-2 text-sm"><input type="checkbox" checked={choice.includes(i.id)} disabled={!!first&&i.customerId!==first.customerId} onChange={e=>setChoice(a=>e.target.checked?[...a,i.id]:a.filter(id=>id!==i.id))}/><span>{label(i)} · {formatCurrency(i.originalAmountIdr)}</span></label>)}</div><strong>Total {formatCurrency(total)}</strong><Button disabled={busy||choice.length<2} onClick={async()=>{setBusy(true);setError('');try{await groupInvoicesTx({requestId:request,invoiceIds:choice,expectedUpdatedAts:choice.map(id=>eligible.find(i=>i.id===id)?.updatedAt??'')},currentUser);notify('Faktur gabungan dibuat.');setGroup(false);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Terbitkan faktur gabungan</Button></div></Modal>
 <Modal open={!!mapping} onClose={()=>{if(!busy)setMapping(null);}} title="Rekening penerima tiap metode bayar">{mapping&&<div className="space-y-3">{error&&<ErrorBanner message={error}/>}<p className="text-sm">Pilih akun kas yang benar untuk setiap metode. Pembayaran baru bisa dicatat setelah akunnya dipilih.</p>{paymentMethods.map(m=><Select key={m} label={methodLabels[m]} value={mapping[m]??''} options={[{value:'',label:'Belum diatur'},...accounts.filter(a=>compatibleAccount(a,m)).map(a=>({value:a.id,label:a.name}))]} onChange={e=>setMapping(a=>{const b={...a};if(e.target.value)b[m]=e.target.value;else delete b[m];return b;})}/>)}<Button disabled={busy} onClick={async()=>{setBusy(true);try{await setPaymentMappingTx({expectedUpdatedAt:revision,mapping},currentUser);notify('Pemetaan pembayaran tersimpan.');setMapping(null);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Simpan pemetaan</Button></div>}</Modal>
 </>;
}
