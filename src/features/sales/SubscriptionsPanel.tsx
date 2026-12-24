import {CalendarPlus} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {WEEKDAYS,dueSubscriptions,type DueOrder} from '@/domain/subscriptions';
import type {WorkRow} from '@/domain/worktables';
import type {Customer,SalesOrder} from '@/types/entities';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {Button,Card} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {formatDateLong,getJakartaToday} from '@/utils/format';
import {formatQty} from '@/domain/stockWork';
const contents=(o?:SalesOrder)=>o?o.items.map(i=>i.productName+' '+(i.priceBasis==='pack'?i.packCount+' pack':formatQty(i.quantityKg)+' kg')).join(', '):'Pesanan contohnya tidak ditemukan';
/** Pesanan berulang. Tiap pekan hanya mengingatkan; pesanan dibuat setelah isinya diperiksa. */
export function SubscriptionsPanel({rows,orders,customers,prepare}:{rows:WorkRow[];orders:SalesOrder[];customers:Customer[];prepare:(d:DueOrder)=>void}){
 const {can}=useApp(),manage=can('sales.manage'),active=rows.filter(r=>!r.archivedAt),byId=new Map(orders.map(o=>[o.id,o])),source=(r:WorkRow)=>byId.get(String(r.values.orderId)),customer=(o?:SalesOrder)=>customers.find(c=>c.id===o?.customerId)?.name??'Pelanggan';
 const due=dueSubscriptions(active,orders,getJakartaToday()),save=(r:WorkRow,patch:Record<string,string|number>)=>saveWorkrow('subscriptions',{id:r.id,old:r},{...r.values,...patch});
 const tools=useRowTools<WorkRow>({name:'Pesanan langganan',rows:active,id:r=>r.id,label:r=>customer(source(r)),locked:(_,c)=>['Pelanggan','Isi pesanan'].includes(c)?'Isi langganan mengikuti pesanan contohnya. Untuk menggantinya, hapus langganan ini lalu jadikan pesanan lain sebagai langganan.':undefined,
  remove:manage?{askReason:false,verb:'Hapus',note:'Langganan berhenti. Pesanan yang sudah dibuat tetap ada.',run:r=>saveWorkrow('subscriptions',{id:r.id,old:r},null)}:undefined});
 return <div className="space-y-4">
  <Card className="space-y-2"><h2 className="font-semibold">Kiriman tujuh hari ke depan</h2>{due.length?<ul className="divide-y divide-line">{due.map(d=><li key={d.requestId} className="flex flex-wrap items-center justify-between gap-2 py-2"><div><strong className="text-sm">{customer(d.source)}</strong><p className="text-sm text-ink-secondary">{formatDateLong(d.deliveryDate)} · {contents(d.source)}</p></div>{manage&&<Button variant="outline" onClick={()=>prepare(d)}><CalendarPlus className="w-4 h-4"/> Buat Pesanan</Button>}</li>)}</ul>:<p className="text-sm text-ink-secondary">{active.length?'Semua pesanan langganan untuk pekan ini sudah dibuat.':'Belum ada langganan. Klik kanan sebuah pesanan, lalu pilih Jadikan langganan mingguan.'}</p>}</Card>
  {active.length>0&&<Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(r=>({title:customer(source(r)),amount:WEEKDAYS[Number(r.values.weekday)-1],detail:contents(source(r))}))}<table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Pelanggan','Isi pesanan','Hari kirim','Mulai','Catatan'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(r=>{const name=customer(source(r));return <tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}<td className="px-4 py-2.5 font-medium">{name}</td><td className="px-4 py-2.5">{contents(source(r))}</td><td className="px-4 py-2.5"><InlineEditableCell label={'Hari kirim '+name} value={String(r.values.weekday)} options={WEEKDAYS.map((label,i)=>({value:String(i+1),label}))} editable={manage} onSave={v=>save(r,{weekday:Number(v)})}>{WEEKDAYS[Number(r.values.weekday)-1]}</InlineEditableCell></td><td className="px-4 py-2.5"><InlineEditableCell label={'Mulai '+name} kind="date" value={String(r.values.startDate)} editable={manage} onSave={v=>save(r,{startDate:v})}/></td><td className="px-4 py-2.5"><InlineEditableCell label={'Catatan '+name} required={false} value={String(r.values.note??'')} editable={manage} onSave={v=>save(r,{note:v})}/></td>{tools.menuCell(r)}</tr>;})}</tbody></table>{tools.overlay}</Card>}
 </div>;
}
