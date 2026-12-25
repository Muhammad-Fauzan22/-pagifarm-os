import {Tabs} from '@/components/ui/Tabs';
import { expiryReady, serverReady } from '@/app/serverReady';
import { RequestsPanel } from '@/features/purchasing/RequestsPanel';
import { CELL_EDIT_REASON } from '@/components/ui/reasons';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import { WorktablePanel } from '@/features/worktables/WorktablePanel';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeftRight, ClipboardCheck, PackageMinus, Plus } from 'lucide-react';
import { StockUseDialog, type UseKind } from './StockUseDialog';
import { StockFromWork } from './StockFromWork';
import { StockCountDialog } from './StockCountDialog';
import { StockHistory } from './StockHistory';
import { useRowTools } from '@/components/ui/useRowTools';
import { ReasonField } from '@/components/ui/ReasonField';
import { generateId } from '@/utils/id';
import type { InventoryItem } from '@/types/entities';
import { db } from '@/repositories/local/db';
import { removeManagedRowTx, createInventoryItem, updateInventoryMasterTx } from '@/repositories/local/store';
import { useApp } from '@/app/providers/AppContext';
import { INVENTORY_CATEGORY_LABELS } from '@/domain/constants';
import { formatDateShort, formatNumber, getJakartaToday } from '@/utils/format';
import { Badge, Button, CancelButton, Card, EmptyState, ErrorBanner, Input, KpiCard, LoadingState, Modal, PageHeader, Select } from '@/components/ui';

const WHOLE_UNITS=['gram','pcs','pack','lembar','botol','roll','slab'];
export const InventoryPage: React.FC = () => {
  const { currentUser, can, notify } = useApp();
  const items = useLiveQuery(() => db.inventoryItems.toArray(), []);
  const movements = useLiveQuery(() => db.inventoryMovements.toArray(), []);
  const monitoring = useLiveQuery(() => db.monitoringLogs.toArray(), []);
  const staff = useLiveQuery(() => db.staff.toArray(), []);
  const [use, setUse] = useState<{ kind: UseKind; itemIds?: string[] } | null>(null);
  const [counting, setCounting] = useState(false);
  const [tab, setTab] = useState<'STOCK' | 'HISTORY' | 'REQUESTS' | 'OFFICE' | 'FARM' | 'ELECTRIC'>('STOCK');
  const [lowOnly, setLowOnly] = useState(false);
  const isLowStock = (i: InventoryItem) => !i.stockInitializationPending && i.currentStock <= i.minStock;
  const [itemOpen, setItemOpen] = useState(false);
  const [newItem, setNewItem] = useState({sku:'',name:'',category:'BENIH',unit:'pcs',minStock:'0',storageLocation:'',expiryDate:'',opening:''});
  const [edit,setEdit]=useState<{item:InventoryItem;sku:string;name:string;minimum:string;location:string;notes:string;stock:string;expiry:string;reason:string;requestId:string}|null>(null);
  const saveCell=async(item:InventoryItem,key:'sku'|'name'|'minStockMilli',raw:string)=>{
    const value=key==='minStockMilli'?Number(raw)*1000:raw;
    if(key==='minStockMilli'&&(!raw.trim()||!Number.isSafeInteger(Math.round(Number(value)))||Math.abs(Number(value)-Math.round(Number(value)))>1e-6))throw Error('Maksimal tiga angka desimal.');
    const fields={sku:item.sku,name:item.name,minStockMilli:Math.round(item.minStock*1000),storageLocation:item.storageLocation??'',notes:item.notes??'', [key]:key==='minStockMilli'?Math.round(Number(value)):value};
    await updateInventoryMasterTx({id:item.id,expectedUpdatedAt:item.updatedAt,expectedStockMilli:Math.round(item.currentStock*1000),fields,stockCorrection:null},currentUser);notify('Sel barang disimpan.');
  };
  /** Stok awal dicatat sebagai koreksi stok, jadi asal angkanya tetap terlihat di Riwayat stok. */
  const addItem=async()=>{
    const {opening,...fields}=newItem,milli=Math.round(Number(opening)*1000);
    await createInventoryItem({...fields,minStock:Number(newItem.minStock)},currentUser);
    if(!opening.trim()||!milli){notify('Barang ditambahkan.');return;}
    try{
      const sku=newItem.sku.trim().toUpperCase(),item=(await db.inventoryItems.toArray()).find(i=>i.sku===sku);
      if(!item)throw new Error('Barang belum terbaca.');
      await updateInventoryMasterTx({id:item.id,expectedUpdatedAt:item.updatedAt,expectedStockMilli:Math.round(item.currentStock*1000),fields:{sku:item.sku,name:item.name,minStockMilli:Math.round(item.minStock*1000),storageLocation:item.storageLocation??'',notes:item.notes??''},stockCorrection:{requestId:generateId(),targetMilli:milli,reason:'Stok awal saat barang ditambahkan'}},currentUser);
      notify('Barang dan stok awalnya ditambahkan.');
    }catch{notify('Barang sudah ditambahkan, tetapi stok awalnya belum tersimpan. Isi lewat Hitung Stok.','error');}
  };
  const saveExpiry=async(item:InventoryItem,raw:string)=>{
    await updateInventoryMasterTx({id:item.id,expectedUpdatedAt:item.updatedAt,expectedStockMilli:Math.round(item.currentStock*1000),fields:{sku:item.sku,name:item.name,minStockMilli:Math.round(item.minStock*1000),storageLocation:item.storageLocation??'',notes:item.notes??'',expiryDate:raw||null},stockCorrection:null},currentUser);notify('Tanggal kedaluwarsa disimpan.');
  };
  const saveStock=async(item:InventoryItem,raw:string)=>{
    const target=Math.round(Number(raw)*1000);
    await updateInventoryMasterTx({id:item.id,expectedUpdatedAt:item.updatedAt,expectedStockMilli:Math.round(item.currentStock*1000),fields:{sku:item.sku,name:item.name,minStockMilli:Math.round(item.minStock*1000),storageLocation:item.storageLocation??'',notes:item.notes??''},stockCorrection:{requestId:generateId(),targetMilli:target,reason:CELL_EDIT_REASON}},currentUser);notify('Saldo dikoreksi. Selisihnya tercatat sebagai mutasi stok.');
  };
  const openEdit=(item:InventoryItem)=>{setError('');setEdit({item,sku:item.sku,name:item.name,minimum:String(item.minStock),location:item.storageLocation??'',notes:item.notes??'',stock:item.stockInitializationPending?'':String(item.currentStock),expiry:item.expiryDate??'',reason:'',requestId:generateId()});};
  const [savingItem, setSavingItem] = useState(false);
  const [error, setError] = useState('');
  const manage = can('inventory.manage');
  const filtered = (items ?? []).filter((i) => i.isActive && (!lowOnly || isLowStock(i)));
  const tools = useRowTools<InventoryItem>({name:'Persediaan',
    rows: filtered, id: (i) => i.id, label: (i) => i.name,
    open: manage ? openEdit : undefined,
    actions: manage ? (i) => i.stockInitializationPending ? [] : [
      { label: 'Catat pemakaian', icon: <PackageMinus size={16} />, run: () => setUse({ kind: 'USE', itemIds: [i.id] }) },
      { label: 'Catat rusak atau hilang', icon: <PackageMinus size={16} />, run: () => setUse({ kind: 'LOSS', itemIds: [i.id] }) },
      { label: 'Catat barang masuk', icon: <ArrowLeftRight size={16} />, run: () => setUse({ kind: 'IN', itemIds: [i.id] }) },
    ] : undefined,
    bulk: manage ? (list) => [{ label: 'Catat pemakaian', icon: <PackageMinus size={16} />, run: () => setUse({ kind: 'USE', itemIds: list.filter((i) => !i.stockInitializationPending).map((i) => i.id) }) }] : undefined,
    locked: (_, c) => ['Kekurangan','Status'].includes(c) ? 'Kolom “' + c + '” dihitung otomatis dari saldo dan stok minimum.' : c === 'Kategori' ? 'Kategori ditetapkan saat barang dibuat. Bila salah, buat barang baru dengan kategori yang benar.' : undefined,
    remove: manage ? {
      note: 'Barang hilang dari daftar aktif. Mutasi stok dan riwayat audit tetap tersimpan.',
      blocked: (i) => i.currentStock !== 0 ? 'Stoknya masih '+formatNumber(i.currentStock,3)+' '+i.unit+'. Ubah kolom Saldo Saat Ini menjadi 0 dulu, baru hapus barangnya.' : undefined,
      run: (i, reason) => removeManagedRowTx({ kind: 'inventory', id: i.id, expectedUpdatedAt: i.updatedAt ?? i.createdAt, reason }, currentUser),
    } : undefined,
  });
  if (!items) return <LoadingState />;
  const pendingCount = items.filter(i=>i.isActive&&i.stockInitializationPending).length;
  const lowStockCount = items.filter((i) => i.isActive && isLowStock(i)).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Persediaan & Gudang"
        subtitle="Barang masuk, barang keluar, dan stok yang hampir habis."
        actions={
          can('inventory.manage') && (<div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setItemOpen(true)}><Plus className="w-4 h-4" /> Barang</Button>
            <Button variant="outline" onClick={() => setCounting(true)}><ClipboardCheck className="w-4 h-4" /> Hitung Stok</Button>
            <Button onClick={() => setUse({ kind: 'USE' })}><PackageMinus className="w-4 h-4" /> Catat Pemakaian</Button></div>
          )
        }
      />

      <Tabs label="Bagian persediaan" value={tab} onChange={setTab} options={[
        { k: 'STOCK', l: 'Stok barang' },
        { k: 'HISTORY', l: 'Riwayat stok' },
        ...(serverReady ? [{ k: 'REQUESTS', l: 'Permintaan belanja' }] as const : []),
        { k: 'OFFICE', l: 'Aset kantor' },
        { k: 'FARM', l: 'Sarana kebun' },
        { k: 'ELECTRIC', l: 'Listrik' },
      ]} />

      {tab === 'HISTORY' && <StockHistory items={items} movements={movements ?? []} staff={staff ?? []} create={manage ? () => setUse({ kind: 'USE' }) : undefined} />}
      {tab === 'REQUESTS' && <RequestsPanel />}
      {tab === 'OFFICE' && <WorktablePanel key="office" group="office"/>}
      {tab === 'FARM' && <WorktablePanel key="facilities" group="facilities"/>}
      {tab === 'ELECTRIC' && <WorktablePanel key="electricity" group="electricity"/>}

      {tab === 'STOCK' && (
      <>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <KpiCard label="Jenis barang" value={formatNumber(items.filter((i) => i.isActive).length)} />
        <KpiCard label="Stok hampir habis" value={formatNumber(lowStockCount)} tone={lowStockCount > 0 ? 'warning' : 'success'} active={lowOnly} onClick={() => setLowOnly(!lowOnly)} />
        <KpiCard label="Belum dihitung fisik" value={formatNumber(pendingCount)} tone={pendingCount>0?"warning":"success"} />
      </div>

      {manage && <StockFromWork items={items} movements={movements} logs={monitoring} />}
      {pendingCount>0&&<Card className="text-sm text-ink-secondary"><strong>Saldo awal belum diverifikasi.</strong> Master barang telah dipulihkan, bukan jumlah stok lama. Tekan Hitung Stok untuk mencatat jumlah yang ada di gudang (tulis 0 bila benar-benar kosong).</Card>}
      <Card padding="none">
        <div className="overflow-x-auto">
          {tools.bar}{tools.cards(i=>({title:i.name,amount:i.stockInitializationPending?'—':formatNumber(i.currentStock,['kg','liter','ml'].includes(i.unit)?3:0)+' '+i.unit,detail:<>{i.sku} · minimum {formatNumber(i.minStock)} {i.unit}{expiryReady&&i.expiryDate&&<><br/>Kedaluwarsa {formatDateShort(i.expiryDate)}</>}</>,badges:i.stockInitializationPending?<Badge tone="neutral">Belum dihitung</Badge>:i.currentStock<=i.minStock?<Badge tone="warning">Stok rendah</Badge>:undefined}))}<table className="w-full text-sm">
            <thead className="bg-canvas border-b border-line text-xs text-ink-secondary">
              <tr>{tools.head}
                <th className="text-left px-4 py-3 font-medium">SKU</th>
                <th className="text-left px-4 py-3 font-medium">Nama Item</th>
                <th className="text-left px-4 py-3 font-medium">Kategori</th>
                <th className="text-right px-4 py-3 font-medium">Saldo Saat Ini</th>
                <th className="text-right px-4 py-3 font-medium">Minimum</th>
                <th className="text-right px-4 py-3 font-medium">Kekurangan</th>
                {expiryReady&&<th className="text-left px-4 py-3 font-medium">Kedaluwarsa</th>}
                <th className="text-left px-4 py-3 font-medium">Status</th>{tools.menuHead}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!filtered.length&&<tr><td colSpan={12}><div className="sticky left-0 max-w-[880px] whitespace-normal"><EmptyState title={lowOnly?'Tidak ada stok yang hampir habis':'Belum ada barang'} description={lowOnly?'Semua barang masih di atas batas minimumnya.':'Tambahkan benih, nutrisi, atau kemasan supaya stoknya bisa dipantau.'} action={manage&&!lowOnly&&<Button onClick={()=>setItemOpen(true)}><Plus className="w-4 h-4"/> Tambah Barang</Button>}/></div></td></tr>}
              {tools.view.map((item) => {
                const isLow = item.currentStock <= item.minStock;
                return (
                  <tr key={item.id} {...tools.rowProps(item)}>{tools.cell(item)}
                    <td className="px-4 py-2.5 font-mono text-xs"><InlineEditableCell label={"SKU "+item.name} value={item.sku} editable={can("inventory.manage")} onSave={v=>saveCell(item,"sku",v)}/></td>
                    <td className="px-4 py-2.5 font-medium"><InlineEditableCell label={"Nama "+item.sku} value={item.name} editable={can("inventory.manage")} onSave={v=>saveCell(item,"name",v)}/></td>
                    <td className="px-4 py-2.5 text-xs text-ink-secondary">{INVENTORY_CATEGORY_LABELS[item.category]}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold whitespace-nowrap">
                      <InlineEditableCell label={"Saldo "+item.sku} kind="number" min={0} step={WHOLE_UNITS.includes(item.unit)?1:0.001} value={item.stockInitializationPending?"":item.currentStock} editable={can("inventory.manage")} onSave={v=>saveStock(item,v)}>{item.stockInitializationPending?"Belum dihitung":formatNumber(item.currentStock, ['kg','liter','ml'].includes(item.unit) ? 3 : 0)+" "+item.unit}</InlineEditableCell>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-muted">
                      <InlineEditableCell label={"Stok minimum "+item.sku} value={item.minStock} kind="number" min={0} step={0.001} editable={can("inventory.manage")} onSave={v=>saveCell(item,"minStockMilli",v)}>{formatNumber(item.minStock)} {item.unit}</InlineEditableCell>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-xs">
                      <span className={item.minStock - item.currentStock > 0 ? 'text-status-danger font-semibold' : 'text-ink-secondary'}>
                        {item.stockInitializationPending?"—":formatNumber(Math.max(0, item.minStock - item.currentStock))+" "+item.unit}
                      </span>
                    </td>
                    {expiryReady&&<td className="px-4 py-2.5 whitespace-nowrap"><InlineEditableCell label={"Kedaluwarsa "+item.sku} kind="date" required={false} value={item.expiryDate??''} editable={can("inventory.manage")} onSave={v=>saveExpiry(item,v)}>{item.expiryDate?<span className={item.expiryDate<getJakartaToday()?'font-semibold text-status-danger':''}>{formatDateShort(item.expiryDate)}{item.expiryDate<getJakartaToday()?' (lewat)':''}</span>:'—'}</InlineEditableCell></td>}
                    <td className="px-4 py-2.5">
                      <Badge tone={item.stockInitializationPending?"neutral":isLow?"warning":"success"}>{item.stockInitializationPending?"Belum diverifikasi":isLow?"Stok Rendah":"Aman"}</Badge>
                    </td>
                  {tools.menuCell(item)}</tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      </>
      )}

      {tools.overlay}
      <Modal open={!!edit} onClose={()=>{if(!savingItem)setEdit(null);}} title="Edit Barang dan Stok">{edit&&<form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(savingItem)return;setSavingItem(true);setError('');try{
       const toMilli=(v:string)=>{const n=Number(v)*1000;if(!v.trim()||!Number.isSafeInteger(Math.round(n))||n<0||Math.abs(n-Math.round(n))>0.000001)throw new Error('Kuantitas maksimal tiga desimal.');return Math.round(n);};
       const target=toMilli(edit.stock),expected=toMilli(String(edit.item.currentStock));await updateInventoryMasterTx({id:edit.item.id,expectedUpdatedAt:edit.item.updatedAt,expectedStockMilli:expected,fields:{sku:edit.sku,name:edit.name,minStockMilli:toMilli(edit.minimum),storageLocation:edit.location,notes:edit.notes,...(expiryReady?{expiryDate:edit.expiry||null}:{})},stockCorrection:target===expected&&!edit.item.stockInitializationPending?null:{requestId:edit.requestId,targetMilli:target,reason:edit.reason}},currentUser);notify('Perubahan barang tersimpan; koreksi stok masuk ke buku mutasi.');setEdit(null);
      }catch(err){setError((err as Error).message);}finally{setSavingItem(false);}}}>
       {error&&<ErrorBanner message={error}/>}
       <Input label="SKU" required value={edit.sku} onChange={e=>setEdit({...edit,sku:e.target.value})}/>
       <Input label="Nama barang" required value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/>
       <p className="text-xs text-ink-secondary">Kategori: {INVENTORY_CATEGORY_LABELS[edit.item.category]} · Satuan: {edit.item.unit}. Kategori/satuan transaksi yang sudah tercatat tidak diganti langsung.</p>
       <Input label="Lokasi penyimpanan" value={edit.location} onChange={e=>setEdit({...edit,location:e.target.value})}/>
       {expiryReady&&<Input label="Kedaluwarsa (opsional)" type="date" value={edit.expiry} onChange={e=>setEdit({...edit,expiry:e.target.value})}/>}
       <Input label="Stok minimum" required type="number" min="0" step="0.001" value={edit.minimum} onChange={e=>setEdit({...edit,minimum:e.target.value})}/>
       <Input label="Saldo fisik aktual" required type="number" min="0" step="0.001" value={edit.stock} onChange={e=>setEdit({...edit,stock:e.target.value})} hint="Isi saldo hasil hitung fisik hanya jika perlu koreksi. Selisih tercatat sebagai mutasi stok."/>
       {(edit.item.stockInitializationPending||Number(edit.stock)!==edit.item.currentStock)&&<ReasonField label="Alasan koreksi stok" options={['Hitung fisik','Salah input','Barang rusak atau hilang']} value={edit.reason} onChange={reason=>setEdit({...edit,reason})}/>}
       <Input label="Catatan" value={edit.notes} onChange={e=>setEdit({...edit,notes:e.target.value})}/>
       <div className="flex justify-end gap-2"><CancelButton disabled={savingItem} onClick={()=>setEdit(null)}>Batal</CancelButton><Button type="submit" disabled={savingItem}>Simpan Perubahan</Button></div>
      </form>}</Modal>
      <Modal open={itemOpen} onClose={() => setItemOpen(false)} title="Tambah Barang">
        <form className="space-y-4" onSubmit={async e=>{e.preventDefault();if(savingItem)return;setSavingItem(true);try {await addItem();setItemOpen(false);setNewItem({sku:'',name:'',category:'BENIH',unit:'pcs',minStock:'0',storageLocation:'',expiryDate:'',opening:''});}catch(err){notify(err instanceof Error?err.message:'Gagal menambahkan barang.','error');}finally{setSavingItem(false);}}}>
          <Input label="SKU" required value={newItem.sku} onChange={e=>setNewItem({...newItem,sku:e.target.value})}/>
          <Input label="Nama barang" required value={newItem.name} onChange={e=>setNewItem({...newItem,name:e.target.value})}/>
          <Select label="Kategori" value={newItem.category} onChange={e=>setNewItem({...newItem,category:e.target.value})} options={Object.entries(INVENTORY_CATEGORY_LABELS).map(([value,label])=>({value,label}))}/>
          <Select label="Satuan" value={newItem.unit} onChange={e=>setNewItem({...newItem,unit:e.target.value})} options={['gram','kg','ml','liter','pcs','pack','lembar','botol','roll','slab'].map(value=>({value,label:value==='pack'?'pak':value}))}/>
          <Input type="number" min="0" step="any" label="Stok minimum" required value={newItem.minStock} onChange={e=>setNewItem({...newItem,minStock:e.target.value})}/>
          <Input type="number" min="0" step={WHOLE_UNITS.includes(newItem.unit)?'1':'0.001'} label={`Stok awal (${newItem.unit}, opsional)`} hint="Isi jumlah yang ada di gudang sekarang. Kosongkan bila belum dihitung." value={newItem.opening} onChange={e=>setNewItem({...newItem,opening:e.target.value})}/>
          {expiryReady&&<Input type="date" label="Kedaluwarsa (opsional)" value={newItem.expiryDate} onChange={e=>setNewItem({...newItem,expiryDate:e.target.value})}/>}
          <div className="flex justify-end gap-2"><CancelButton disabled={savingItem} onClick={()=>setItemOpen(false)}>Batal</CancelButton><Button type="submit" disabled={savingItem}>{savingItem?'Menyimpan…':'Simpan Barang'}</Button></div>
        </form>
      </Modal>
      {use && <StockUseDialog items={items} movements={movements ?? []} monitoring={monitoring ?? []} start={use} onClose={() => setUse(null)} />}
      {counting && <StockCountDialog items={items} onClose={() => setCounting(false)} />}
    </div>
  );
};

export default InventoryPage;
