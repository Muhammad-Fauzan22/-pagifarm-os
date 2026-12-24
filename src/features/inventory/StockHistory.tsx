import {useApp} from '@/app/providers/AppContext';
import {recordInventoryMovementTx} from '@/repositories/local/store';
import {Card} from '@/components/ui';
import {useRowTools} from '@/components/ui/useRowTools';
import {MOVEMENT_LABELS,activeMovements,cancelBlocked,cancelKey,formatQty} from '@/domain/stockWork';
import type {InventoryItem,InventoryMovement,StaffProfile} from '@/types/entities';
import {formatDateShort} from '@/utils/format';

/** Semua barang masuk dan keluar. Baris yang salah dibatalkan, dan stoknya kembali. */
export function StockHistory({items,movements,staff,create}:{items:InventoryItem[];movements:InventoryMovement[];staff:Pick<StaffProfile,'id'|'fullName'>[];create?:()=>void}){
 const {currentUser,can}=useApp(),itemById=new Map(items.map(i=>[i.id,i])),staffById=new Map(staff.map(s=>[s.id,s.fullName]));
 const rows=activeMovements(movements).sort((a,b)=>b.movementDate.localeCompare(a.movementDate)||b.createdAt.localeCompare(a.createdAt));
 const name=(m:InventoryMovement)=>itemById.get(m.itemId)?.name??'Barang lama',amount=(m:InventoryMovement)=>formatQty(m.quantity)+' '+(itemById.get(m.itemId)?.unit??'');
 const tools=useRowTools<InventoryMovement>({name:'Riwayat stok',rows,date:m=>m.movementDate,id:m=>m.id,label:m=>name(m)+' '+formatDateShort(m.movementDate),create,
  locked:()=>'Riwayat stok tidak ditimpa. Batalkan baris yang salah, lalu catat ulang dengan jumlah yang benar.',
  remove:can('inventory.manage')?{verb:'Batalkan',note:'Stoknya kembali seperti sebelum catatan ini. Jejaknya tetap ada di riwayat audit.',blocked:cancelBlocked,
   run:(m,reason)=>recordInventoryMovementTx({itemId:m.itemId,movementDate:m.movementDate,type:'STOCK_ADJUSTMENT',direction:m.direction==='IN'?'OUT':'IN',quantity:m.quantity,notes:('Pembatalan: '+reason).slice(0,500),idempotencyKey:cancelKey(m.id)},currentUser)}:undefined});
 return <Card padding="none" className="overflow-x-auto">{tools.bar}
  {tools.cards(m=>({title:name(m),amount:(m.direction==='IN'?'+':'−')+amount(m),detail:<>{formatDateShort(m.movementDate)} · {MOVEMENT_LABELS[m.type]}{m.notes&&<><br/>{m.notes}</>}</>}))}
  <table className="w-full text-sm"><thead className="bg-canvas border-b border-line text-xs text-ink-secondary"><tr>{tools.head}{['Tanggal','Barang','Jenis'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}<th className="px-4 py-3 text-right font-medium">Masuk</th><th className="px-4 py-3 text-right font-medium">Keluar</th>{['Keterangan','Dicatat oleh'].map(h=><th key={h} className="px-4 py-3 text-left font-medium">{h}</th>)}{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{tools.view.map(m=><tr key={m.id} {...tools.rowProps(m)}>{tools.cell(m)}<td className="px-4 py-2.5 whitespace-nowrap">{formatDateShort(m.movementDate)}</td><td className="px-4 py-2.5 font-medium">{name(m)}</td><td className="px-4 py-2.5">{MOVEMENT_LABELS[m.type]}</td><td className="px-4 py-2.5 text-right tabular-nums">{m.direction==='IN'?amount(m):''}</td><td className="px-4 py-2.5 text-right tabular-nums">{m.direction==='OUT'?amount(m):''}</td><td className="px-4 py-2.5">{m.notes}</td><td className="px-4 py-2.5">{staffById.get(m.actorId)??''}</td>{tools.menuCell(m)}</tr>)}
   {!rows.length&&<tr><td colSpan={9} className="p-5 text-ink-secondary">Belum ada barang masuk atau keluar.</td></tr>}</tbody></table>{tools.overlay}
 </Card>;
}
