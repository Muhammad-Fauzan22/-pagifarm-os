import type {AuditLog} from '@/types/entities';
/** Ringkasan audit lama menyimpan salinan data mentah (JSON). Data itu tetap utuh di basis data, tetapi layar hanya menampilkan kalimat pendek. */
type Row=Record<string,unknown>;
const KIND:Record<string,string>={nursery:'Semai',nursery_batches:'Semai',planting:'Penanaman',planting_cycles:'Penanaman',harvest:'Panen',harvest_records:'Panen',packing:'Pengemasan',packing_batches:'Pengemasan',supplier_receipts:'Kiriman pemasok',monitoring:'Monitoring',monitoring_logs:'Monitoring',crop:'Komoditas',area:'Meja',purchase:'Pembelian',supplier:'Pemasok',tasks:'Tugas',task:'Tugas',incidents:'Temuan',incident:'Temuan',incidentHistory:'Temuan',inventory:'Persediaan',user:'Pengguna'};
const FIELD:Record<string,string>={sowingDate:'tanggal semai',transplantDate:'tanggal pindah tanam',harvestDate:'tanggal panen',trayCount:'jumlah baki',seedLot:'lot benih',notes:'catatan',occupiedHoles:'lubang terisi',transplantedPlants:'jumlah bibit',grossWeightGrams:'berat bruto (g)',saleableWeightGrams:'layak jual (g)',packSizeGrams:'ukuran kemasan (g)',packCount:'jumlah kemasan',lossWeightGrams:'susut (g)',title:'judul',description:'keterangan',dueDate:'tenggat',priority:'prioritas',status:'status',severity:'tingkat'};
const isRow=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v).trim():'';
export function auditText(log:Pick<AuditLog,'action'|'entityType'|'summary'>):string{
 const at=log.summary.indexOf('{');if(at<0)return log.summary;
 let data:unknown;try{data=JSON.parse(log.summary.slice(at));}catch{data=null;}
 const lead=log.summary.slice(0,at).trim();
 const body=isRow(data)?data:{},before=isRow(body.before)?body.before:body,after=isRow(body.after)?body.after:null;
 const removed=/REMOVE|DELETE|HAPUS/.test(log.action),kind=KIND[log.entityType]??KIND[log.entityType.toLowerCase()]??'Data';
 if(log.action==='UPDATE_NURSERY_CENSUS')return 'Hasil hitung bibit diperbarui.';
 const code=['batchCode','harvestCode','packingCode','receiptCode','purchaseCode','incidentCode','taskCode','code','varietyName','name','title'].map(k=>text(before[k])).find(Boolean)
  ??[text(before.inspectionDate),text(before.inspectionTime)].filter(Boolean).join(' ');
 let reason=text(body.reason)||(code&&lead.startsWith(code)?lead.slice(code.length).trim():lead);
 reason=reason.replace(/[\s.;:]+$/,'');
 const changes=after&&!removed?Object.keys(FIELD).filter(k=>k in after&&text(before[k])!==text(after[k])).slice(0,3).map(k=>FIELD[k]+' '+(text(before[k])||'kosong')+' → '+(text(after[k])||'kosong')):[];
 return [kind,code,removed?'dihapus':'diubah'].filter(Boolean).join(' ')+(changes.length?': '+changes.join(', '):'')+'.'+(reason?' Alasan: '+reason+'.':'');
}
