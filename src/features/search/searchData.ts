import {filters} from '@/domain/workPreferences';
import {db} from '@/repositories/local/db';
import type {Permission} from '@/domain/policies';
import type {StaffProfile} from '@/types/entities';
import type {SearchEntry} from '@/domain/globalSearch';
import {notebookReady} from '@/app/serverReady';
import {mayReadNote,workTotals} from '@/domain/notebook';
import {NAV_GROUPS,QUICK_ACTIONS} from '@/app/layouts/navigation';
import {formatCurrency,formatDateShort} from '@/utils/format';

const newest=<T,>(rows:T[],key:(r:T)=>string)=>rows.sort((a,b)=>key(b).localeCompare(key(a)));
const line=(...parts:(string|undefined|null|false)[])=>parts.filter(Boolean).join(' · ');
const find=(page:string,text:string)=>page+'?cari='+encodeURIComponent(text);
const open=(page:string,id:string)=>page+'?buka='+encodeURIComponent(id);

export function menuEntries(can:(p:Permission)=>boolean):SearchEntry[]{
 return [
  ...NAV_GROUPS.flatMap(g=>g.items.filter(i=>!i.permission||can(i.permission)).map(i=>({id:'menu'+i.to,kind:'Menu',title:i.label,words:i.words,to:i.to}))),
  ...QUICK_ACTIONS.filter(a=>can(a.permission)).map(a=>({id:'aksi'+a.to,kind:'Tindakan',title:a.label,to:a.to})),
  ...(notebookReady&&can('dashboard.view')?[
   {id:'ruang-inbox',kind:'Tindakan',title:'Ruang kerja · Kotak masuk',words:'catat cepat catatan agenda prioritas',to:'/catatan?bagian=ruang'},
   {id:'ruang-views',kind:'Tindakan',title:'Tampilan pekerjaan',words:'linimasa kalender tabel papan ringkasan',to:'/catatan?bagian=ruang&menu=lihat'},
   {id:'ruang-form',kind:'Tindakan',title:'Formulir kebun',words:'templat catatan konsultasi panen',to:'/catatan?bagian=ruang&menu=form'},
   {id:'ruang-stars',kind:'Tindakan',title:'Pintasan ruang kerja',words:'menu favorit',to:'/catatan?bagian=ruang&menu=pintasan'},
   {id:'ruang-detail',kind:'Tindakan',title:'Detail pekerjaan',words:'cari kartu tugas',to:'/catatan?bagian=ruang&menu=detail'},
   ...filters.map(x=>({id:'ruang-'+x.key,kind:'Tindakan',title:x.label,words:x.words,to:'/catatan?bagian=ruang&menu='+x.key})),
   {id:'ruang-plan',kind:'Tindakan',title:'Rencana pekan ini',words:'target mingguan',to:'/catatan?bagian=ruang&menu=rencana'}
  ]:[]),
 ];
}
/** Semua data yang boleh dilihat akun ini, dibaca dari salinan di perangkat sehingga tetap bisa dicari saat offline. */
export async function dataEntries(can:(p:Permission)=>boolean,user:StaffProfile):Promise<SearchEntry[]>{
 const load=<T,>(allowed:boolean,read:()=>Promise<T[]>):Promise<T[]>=>allowed?read():Promise.resolve([]);
 const planting=can('planting.view'),money=can('receivables.view');
 const [areas,customers,orders,invoices,items,tasks,incidents,cycles,nursery,harvests,crops,suppliers,purchases,events,agenda,staff,cash,names,logs]=await Promise.all([
  load(can('map.view'),()=>db.areas.toArray()),load(can('customers.view'),()=>db.customers.toArray()),load(can('sales.view'),()=>db.salesOrders.toArray()),load(money,()=>db.invoices.toArray()),
  load(can('inventory.view'),()=>db.inventoryItems.toArray()),load(can('tasks.view'),()=>db.tasks.toArray()),load(can('incidents.view'),()=>db.incidents.toArray()),load(planting,()=>db.plantingCycles.toArray()),
  load(planting,()=>db.nurseryBatches.toArray()),load(can('harvest.view'),()=>db.harvestRecords.toArray()),load(planting,()=>db.crops.toArray()),load(can('purchasing.manage'),()=>db.suppliers.toArray()),load(can('purchasing.manage'),()=>db.purchases.toArray()),
  load(can('training.view'),()=>db.trainingEvents.toArray()),load(can('dashboard.view'),()=>db.agendaEvents.toArray()),load(can('users.manage'),()=>db.staff.toArray()),load(can('finance.view'),()=>db.cashTransactions.toArray()),db.areas.toArray(),load(can('monitoring.record'),()=>db.monitoringLogs.toArray()),
 ]);
 const tables=notebookReady&&can('dashboard.view')?(await db.settings.toCollection().first())?.worktables:undefined;
 const buyer=new Map(customers.map(c=>[c.id,c.name])),code=new Map(names.map(a=>[a.id,a.code])),veg=new Map(crops.map(c=>[c.id,c.varietyName])),seller=new Map(suppliers.map(s=>[s.id,s.name]));
 return [
  ...areas.filter(a=>!a.isArchived).sort((a,b)=>a.code.localeCompare(b.code,'id',{numeric:true})).map(a=>({id:a.id,kind:'Meja',title:'Meja '+a.code,detail:line(a.name!==a.code&&a.name!=='Meja '+a.code&&a.name,cycles.filter(c=>c.areaId===a.id&&!c.isArchived&&!['SELESAI','GAGAL'].includes(c.status)).map(c=>c.varietyNameSnapshot).join(', ')),to:'/meja/'+encodeURIComponent(a.id)})),
  ...customers.filter(c=>c.isActive).map(c=>({id:c.id,kind:'Pelanggan',title:c.name,detail:line(c.contactPerson,c.phone),words:line(c.businessName,c.customerCode,c.address,c.phone),to:find('/pelanggan',c.name)})),
  ...newest(orders.filter(o=>o.orderStatus!=='DIBATALKAN'),o=>o.orderDate).map(o=>({id:o.id,kind:'Pesanan',title:o.orderCode,detail:line(buyer.get(o.customerId),formatDateShort(o.orderDate),formatCurrency(o.totalIdr)),words:o.notes,to:find('/penjualan',o.orderCode)})),
  ...newest(invoices.filter(i=>!i.billingCancelled&&!i.supersededByInvoiceId),i=>i.invoiceDate).map(i=>({id:i.id,kind:'Invoice',title:i.invoiceNumber,detail:line(buyer.get(i.customerId),formatDateShort(i.invoiceDate),formatCurrency(i.originalAmountIdr)),to:find('/piutang',i.invoiceNumber)})),
  ...items.filter(i=>i.isActive).map(i=>({id:i.id,kind:'Barang',title:i.name,detail:line(i.sku,!i.stockInitializationPending&&'stok '+new Intl.NumberFormat('id-ID').format(i.currentStock)+' '+i.unit),words:i.storageLocation,to:find('/persediaan',i.name)})),
  ...newest(tasks.filter(t=>t.status!=='DIBATALKAN'&&(can('tasks.manage')||t.assignedToId===user.id)),t=>(t.status==='SELESAI'?'0':'1')+t.dueDate).map(t=>({id:t.id,kind:'Tugas',title:t.title,detail:line(t.status==='SELESAI'?'Selesai':'Tenggat '+formatDateShort(t.dueDate)),words:line(t.taskCode,t.description),to:open('/tugas',t.id)})),
  ...newest(incidents,i=>i.detectedAt).map(i=>({id:i.id,kind:'Temuan',title:i.title,detail:line(code.get(i.areaId),i.status==='SELESAI'?'Selesai':'Belum selesai'),words:line(i.incidentCode,i.description),to:open('/temuan',i.id)})),
  ...newest(cycles.filter(c=>!c.isArchived),c=>c.transplantDate??'').map(c=>({id:c.id,kind:'Tanaman',title:c.batchCode,detail:line(c.varietyNameSnapshot,code.get(c.areaId)&&'Meja '+code.get(c.areaId),c.transplantDate&&'tanam '+formatDateShort(c.transplantDate)),to:find('/penanaman',c.batchCode)})),
  ...newest(nursery,n=>n.sowingDate).map(n=>({id:n.id,kind:'Persemaian',title:n.batchCode,detail:line(veg.get(n.cropVarietyId),'semai '+formatDateShort(n.sowingDate)),to:find('/persemaian',n.batchCode)})),
  ...newest(harvests,h=>h.harvestDate).map(h=>({id:h.id,kind:'Panen',title:h.harvestCode,detail:line(formatDateShort(h.harvestDate),new Intl.NumberFormat('id-ID',{maximumFractionDigits:1}).format(h.saleableWeightGrams/1000)+' kg layak jual'),to:find('/realisasi-panen',h.harvestCode)})),
  ...newest(logs.filter(l=>l.notes?.trim()),l=>l.inspectionDate).map(l=>({id:l.id,kind:'Monitoring',title:l.notes!.trim().slice(0,80),detail:line(code.get(l.areaId)&&'Meja '+code.get(l.areaId),formatDateShort(l.inspectionDate)),words:l.notes,to:'/monitoring?dari='+l.inspectionDate+'&sampai='+l.inspectionDate})),
  ...crops.filter(c=>c.isActive).map(c=>({id:c.id,kind:'Komoditas',title:c.varietyName,detail:c.cropName,to:find('/komoditas',c.varietyName)})),
  ...suppliers.filter(s=>s.isActive).map(s=>({id:s.id,kind:'Pemasok',title:s.name,detail:line(s.contactPerson,s.phone),words:s.phone,to:find('/pembelian',s.name)})),
  ...newest(purchases.filter(p=>!p.cancelledAt),p=>p.purchaseDate).map(p=>({id:p.id,kind:'Pembelian',title:p.purchaseCode,detail:line(seller.get(p.supplierId),formatDateShort(p.purchaseDate)),to:find('/pembelian',p.purchaseCode)})),
  ...newest(events.filter(e=>!e.archivedAt),e=>e.eventDate).map(e=>({id:e.id,kind:'Pelatihan',title:e.title,detail:formatDateShort(e.eventDate),words:line(e.packageName,e.historicalReference?.organization),to:'/pelatihan'})),
  ...newest(agenda.filter(e=>!e.cancelledAt&&!e.source&&(e.category!=='PERSONAL'||e.creatorId===user.id)),e=>e.date).map(e=>({id:e.id,kind:'Agenda',title:e.title,detail:line(formatDateShort(e.date),e.time?.replace(':','.')),words:e.notes,to:'/?agenda='+e.date+'#agenda'})),
  ...newest(cash,t=>t.transactionDate).map(t=>({id:t.id,kind:'Arus Kas',title:t.description||t.category,detail:line(formatDateShort(t.transactionDate),formatCurrency(t.amountIdr)),words:line(t.category,t.transactionCode),to:find('/arus-kas',t.transactionCode)+`&dari=${t.transactionDate}&sampai=${t.transactionDate}`})),
  ...newest((tables?.notes??[]).filter(r=>!r.archivedAt&&mayReadNote(r,user.id)),r=>String(r.values.date)).map(r=>{const title=String(r.values.title)||String(r.values.body).split('\n')[0].replace(/^\[( |x)\] ?/,'').slice(0,60)||'Catatan';return {id:r.id,kind:'Catatan',title,detail:formatDateShort(String(r.values.date)),words:String(r.values.body),to:find('/catatan',title)};}),
  ...workTotals((tables?.workdays??[]).filter(r=>!r.archivedAt)).map(t=>({id:'hari-kerja-'+t.worker,kind:'Hari kerja',title:t.worker,detail:t.days.toLocaleString('id-ID')+' hari, terakhir '+formatDateShort(t.last),words:t.jobs.join(' ')+' tukang pekerja',to:'/catatan?bagian=hari-kerja&cari='+encodeURIComponent(t.worker)})),
  ...staff.filter(s=>s.isActive).map(s=>({id:s.id,kind:'Pengguna',title:s.fullName,detail:s.username,to:find('/pengguna',s.fullName)})),
 ];
}
