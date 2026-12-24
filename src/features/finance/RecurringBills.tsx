import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {createCashV2Tx} from '@/repositories/local/store';
import {EXPENSE_CATEGORIES} from '@/domain/constants';
import {cashV2Schema} from '@/domain/commerceV2';
import {bills,periodLabel,periodOf,type Bill} from '@/domain/recurringBills';
import type {CashTransaction,FinancialAccount} from '@/types/entities';
import {Badge,Button,Card,ErrorBanner,Input,Modal,Select} from '@/components/ui';
import {formatCurrency,formatDateShort,getJakartaToday} from '@/utils/format';

const shift=(kind:Bill['kind'],p:string,by:number)=>{const d=new Date((kind==='fixed'?p+'-01':p)+'T00:00:00Z');if(kind==='fixed')d.setUTCMonth(d.getUTCMonth()+by);else d.setUTCDate(d.getUTCDate()+7*by);return d.toISOString().slice(0,kind==='fixed'?7:10);};
const guess=(b:Bill)=>{const n=b.name.toLowerCase(),word=b.kind==='payroll'?'gaji':/listrik|pln|air|internet|wifi/.test(n)?'listrik':/sewa/.test(n)?'sewa':/gaji|upah/.test(n)?'gaji':n;return EXPENSE_CATEGORIES.find(c=>c.toLowerCase().includes(word))??b.name;};

/** Tagihan rutin hanya mengingatkan. Kas baru berubah setelah pembayarannya dikonfirmasi di sini. */
export function RecurringBills({kind,cash,accounts}:{kind:Bill['kind'];cash:CashTransaction[];accounts:FinancialAccount[]}){
 const {currentUser,can,notify}=useApp(),settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const now=periodOf(kind,getJakartaToday()),[period,setPeriod]=useState(now),[pay,setPay]=useState<{bill:Bill;amount:string;date:string;account:string;method:CashTransaction['paymentMethod'];category:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const list=bills(kind,settings?.worktables?.[kind]??[],cash,period),open=list.filter(b=>!b.paid),active=accounts.filter(a=>a.isActive);
 if(!list.length)return null;
 const start=(bill:Bill)=>{setError('');setPay({bill,amount:String(bill.amountIdr),date:getJakartaToday(),account:active.length===1?active[0].id:'',method:'TRANSFER_BANK',category:guess(bill)});};
 const save=async(e:FormEvent)=>{
  e.preventDefault();if(!pay||busy)return;setError('');
  const v=cashV2Schema.safeParse({requestId:pay.bill.requestId,transactionDate:pay.date,type:'PENGELUARAN',category:pay.category,description:pay.bill.description,amountIdr:Number(pay.amount),accountId:pay.account,destinationAccountId:null,paymentMethod:pay.method});
  if(!v.success){setError(pay.account?v.error.issues[0].message:'Pilih akun kas yang dipakai membayar.');return;}
  setBusy(true);try{await createCashV2Tx(v.data,currentUser);notify(pay.bill.description+' tercatat di kas.');setPay(null);}catch(err){const m=err instanceof Error?err.message:'Gagal menyimpan.';setError(m.includes('Identitas transaksi')?'Tagihan ini sudah dicatat dari perangkat lain.':m);}finally{setBusy(false);}
 };
 return <Card className="space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">{kind==='fixed'?'Tagihan':'Gaji'} {periodLabel(kind,period)}</h2><p className="text-sm text-ink-secondary">{open.length?open.length+' belum dibayar, '+formatCurrency(open.reduce((n,b)=>n+b.amountIdr,0)):'Semua sudah dibayar'}</p></div>
   <div className="flex gap-1"><Button variant="outline" aria-label="Sebelumnya" onClick={()=>setPeriod(p=>shift(kind,p,-1))}><ChevronLeft className="w-4 h-4"/></Button><Button variant="outline" aria-label="Berikutnya" onClick={()=>setPeriod(p=>shift(kind,p,1))}><ChevronRight className="w-4 h-4"/></Button></div></div>
  <ul className="divide-y divide-line">{list.map(b=><li key={b.rowId} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><strong className="text-sm">{b.name}</strong><p className="text-sm tabular-nums">{formatCurrency(b.paid?.amountIdr??b.amountIdr)}</p></div>{b.paid?<Badge tone="success">Dibayar {formatDateShort(b.paid.transactionDate)}</Badge>:can('finance.manage')?<Button variant="outline" onClick={()=>start(b)}>Catat Bayar</Button>:<Badge tone="warning">Belum dibayar</Badge>}</li>)}</ul>
  <Modal open={!!pay} onClose={()=>{if(!busy)setPay(null);}} title="Catat Pembayaran">{pay&&<form className="space-y-4" onSubmit={save}>
   {error&&<ErrorBanner message={error}/>}<p className="text-sm">{pay.bill.description}</p>
   <div className="grid gap-3 sm:grid-cols-2"><Input label="Jumlah dibayar (Rp)" type="number" min="1" step="1" required disabled={busy} value={pay.amount} onChange={e=>setPay({...pay,amount:e.target.value})} hint={pay.bill.extra?'Bonus '+formatCurrency(Number(pay.bill.extra))+' belum termasuk.':undefined}/><Input label="Tanggal bayar" type="date" required max={getJakartaToday()} disabled={busy} value={pay.date} onChange={e=>setPay({...pay,date:e.target.value})}/>
    <Select label="Dari akun kas" required disabled={busy} value={pay.account} onChange={e=>setPay({...pay,account:e.target.value})} options={[{value:'',label:'Pilih akun kas'},...active.map(a=>({value:a.id,label:a.name}))]}/><Select label="Cara bayar" disabled={busy} value={pay.method} onChange={e=>setPay({...pay,method:e.target.value as CashTransaction['paymentMethod']})} options={[{value:'TRANSFER_BANK',label:'Transfer bank'},{value:'TUNAI',label:'Tunai'},{value:'QRIS',label:'QRIS'},{value:'EWALLET',label:'E-wallet'}]}/></div>
   <Select label="Kategori" disabled={busy} value={pay.category} onChange={e=>setPay({...pay,category:e.target.value})} options={[...new Set([...EXPENSE_CATEGORIES,pay.category])].map(c=>({value:c,label:c}))}/>
   <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>setPay(null)}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan ke Kas'}</Button></div>
  </form>}</Modal>
 </Card>;
}
