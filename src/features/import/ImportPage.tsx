import {askConfirm} from '@/components/ui/confirm';
import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {cloudCommand,isCloud} from '@/repositories/cloud/client';
import {formats,validateBatch,type Kind} from '@/domain/importBatch';
import {readTable} from './readFile';
import {useApp} from '@/app/providers/AppContext';
import {buildCsv,downloadBlob} from '@/utils/csv';
import {Button,Card,Select,ErrorBanner,PageHeader} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
export default function ImportPage(){
 const {can,notify,isOnline}=useApp();
 const choices=(Object.keys(formats) as Kind[]).filter(k=>can(formats[k].permission));
 const [kind,setKind]=useState<Kind>(choices[0]??'customers'),[rows,setRows]=useState<string[][]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const refs=useLiveQuery(async()=>({customers:await db.customers.toArray(),areas:await db.areas.toArray(),inventory:await db.inventoryItems.toArray(),cash:await db.cashTransactions.toArray(),accounts:await db.financialAccounts.toArray()}),[]);
 if(!choices.includes(kind))return <Card>Tidak ada izin impor untuk modul ini.</Card>;
 const {headers,title}=formats[kind];
 const checked=validateBatch(kind,rows,refs?.[kind]??[],refs?.accounts??[]);
 const bad=checked.filter(r=>r.error).length;
 const save=async()=>{
 if(busy||bad||!rows.length||!refs||!isCloud||!isOnline)return;
 if(document.querySelector('[data-import-grid] input')){setError('Tekan Enter atau Escape di sel yang sedang diubah sebelum menyimpan.');return;}
 if(!await askConfirm('Simpan '+rows.length+' baris '+title+'? '+(kind==='cash'?'Transaksi akan dibukukan ke akun kas yang dipilih.':''),'Simpan'))return;
 setBusy(true);setError('');
 try{const result=await cloudCommand<{count:number}>('importBatch',[{kind,rows}]);notify(result.count+' baris tersimpan di Supabase.');setRows([]);}
 catch(e){setError((e as Error).message);}finally{setBusy(false);}
 };
 return <div className="space-y-4"><PageHeader title="Impor Data" subtitle="XLSX satu lembar atau CSV UTF-8, maksimal 100 baris dan 2 MB."/>
 <Card className="space-y-3"><Select label="Tujuan" disabled={busy} value={kind} options={choices.map(k=>({label:formats[k].title,value:k}))} onChange={e=>{setKind(e.target.value as Kind);setRows([]);setError('');}}/>
 <p className="text-sm">Kolom dapat diurutkan bebas. {headers.join(' · ')}</p>
 <p className="text-xs text-ink-secondary">{{customers:'Kategori misalnya RETAIL atau RESTORAN. Gunakan format teks untuk telepon. Termin 0–180 hari.',areas:'Tipe NFT, DFT, FLOATING_RAFT, WICK, NURSERY atau OTHER. Verifikasi posisi setelah impor.',inventory:'Gunakan kode kategori seperti BENIH atau PERALATAN dan satuan seperti pcs atau kg. Saldo awal tercatat nol.',cash:'Tanggal teks YYYY-MM-DD. Jenis PEMASUKAN atau PENGELUARAN. Nominal rupiah bulat, nama akun aktif dan metode TUNAI, TRANSFER_BANK, QRIS atau EWALLET.'}[kind]}</p>
 <Button variant="outline" onClick={()=>downloadBlob(new Blob([buildCsv(headers,[])],{type:'text/csv;charset=utf-8'}),'template-'+kind+'.csv')}>Unduh templat CSV</Button>
 <input className="block w-full text-sm" aria-label="Pilih XLSX atau CSV" type="file" disabled={busy} accept=".xlsx,.csv" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setRows([]);setError('');setBusy(true);try{if(!/\.(csv|xlsx)$/i.test(file.name)||file.size>2000000)throw Error('Pilih CSV atau XLSX hingga 2 MB.');setRows(readTable(new Uint8Array(await file.arrayBuffer()),/\.xlsx$/i.test(file.name),kind));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}/>
 {error&&<ErrorBanner message={error}/>}
 {!isCloud&&<p>Mode lokal hanya untuk pratinjau.</p>}</Card>
 {!!rows.length&&<Card className="space-y-3"><strong>{rows.length} baris · {bad} bermasalah</strong>
 <div className="overflow-auto max-h-[55vh]"><table data-import-grid className="text-sm w-full"><thead className="sticky top-0 bg-canvas"><tr>{['Baris','Validasi',...headers].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead>
 <tbody>{rows.map((r,i)=><tr className="border-b border-line" key={i}><td>{i+2}</td><td className="min-w-36">{checked[i].error||'Valid'}</td>{r.map((v,j)=><td key={j} className="min-w-32 p-2"><InlineEditableCell preview label={headers[j]+' baris '+(i+2)} value={v} required={false} editable={!busy} onSave={async value=>{setError('');setRows(old=>old.map((a,n)=>n===i?a.map((x,m)=>m===j?value:x):a));}}/></td>)}</tr>)}</tbody></table></div>
 <p className="text-xs">Perubahan pratinjau hanya berlaku di halaman ini. Seluruh baris harus valid sebelum disimpan.</p>
 <Button disabled={!isCloud||!refs||busy||!!bad||!isOnline} onClick={save}>{busy?'Menyimpan…':'Simpan ke Supabase'}</Button></Card>}</div>;
}
