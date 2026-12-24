import {askConfirm} from '@/components/ui/confirm';
import {useEffect,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {FileText,FileType,Save} from 'lucide-react';
import {serverReady} from '@/app/serverReady';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {applyInvoiceDraft,emptyDraft,type InvoiceDraft} from '@/domain/invoiceDraft';
import type {InvoiceDocument} from '@/domain/invoiceDocument';
import type {Customer,Invoice} from '@/types/entities';
import {invoiceDocxFile,invoicePdfFile,loadInvoiceModel} from '@/services/reporting/printInvoice';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {Button,ErrorBanner,Input,LoadingState,Modal,Select,Textarea} from '@/components/ui';
import {downloadBlob} from '@/utils/csv';
import {formatCurrency} from '@/utils/format';
import {generateId} from '@/utils/id';

const CELL='w-full min-w-24 bg-transparent px-2 py-2 text-sm focus:outline focus:outline-2 focus:outline-forest';
/** Merapikan teks invoice sebelum diunduh. Angka tidak pernah bisa diubah dari sini. */
export function InvoiceEditorDialog({invoice,customer,onClose}:{invoice:Invoice;customer?:Customer;onClose:()=>void}){
 const {can,notify}=useApp(),settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [model,setModel]=useState<InvoiceDocument|null>(null),[draft,setDraft]=useState<InvoiceDraft|null>(null),[combine,setCombine]=useState(false),[template,setTemplate]=useState(''),[name,setName]=useState<string|null>(null),[busy,setBusy]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let live=true;void (async()=>{try{
  const next=await loadInvoiceModel({invoice,customer,orders:await db.salesOrders.toArray(),event:invoice.trainingEventId?await db.trainingEvents.get(invoice.trainingEventId):undefined,combine});
  if(live){setModel(next);setDraft(d=>d?{...d,rows:{}}:emptyDraft(next));}
 }catch(e){if(live)setError(e instanceof Error?e.message:'Invoice tidak bisa dibuka.');}})();return()=>{live=false;};},[invoice,customer,combine]);
 const templates=serverReady?(settings?.worktables?.invoiceTemplates??[]).filter(r=>!r.archivedAt):[],chosen=templates.find(t=>t.id===template);
 const use=(id:string)=>{setTemplate(id);const t=templates.find(x=>x.id===id);if(t&&model)setDraft(d=>({...(d??emptyDraft(model)),title:String(t.values.title),notes:String(t.values.notes),signer:String(t.values.signer),hideBenefits:t.values.hideBenefits===1}));};
 const run=async(label:string,work:()=>Promise<void>)=>{if(busy)return;setBusy(label);setError('');try{await work();}catch(e){setError(e instanceof Error?e.message:'Gagal membuat berkas.');}finally{setBusy('');}};
 const get=(kind:'pdf'|'docx')=>run(kind,async()=>{const m=applyInvoiceDraft(model!,draft!),file=await(kind==='pdf'?invoicePdfFile(m):invoiceDocxFile(m));downloadBlob(file,file.name);notify(file.name+' sudah diunduh.');});
 const saveTemplate=()=>run('template',async()=>{if(!name?.trim())throw new Error('Beri nama templatenya.');if(draft!.notes.length>200)throw new Error('Catatan template paling panjang 200 huruf.');const id=generateId();await saveWorkrow('invoiceTemplates',{id},{name:name.trim(),title:draft!.title,notes:draft!.notes,signer:draft!.signer,hideBenefits:draft!.hideBenefits?1:0});setTemplate(id);setName(null);notify('Template disimpan.');});
 const dropTemplate=()=>run('template',async()=>{if(!chosen||!await askConfirm('Hapus template '+chosen.values.name+'?','Hapus template',true))return;await saveWorkrow('invoiceTemplates',{id:chosen.id,old:chosen},null);setTemplate('');});
 const edit=(key:string,patch:object)=>setDraft(d=>d&&{...d,rows:{...d.rows,[key]:{...d.rows[key],...patch}}});
 return <Modal open onClose={()=>{if(!busy)onClose();}} title={'Atur invoice '+invoice.invoiceNumber} maxWidth="lg">{error&&<ErrorBanner message={error}/>}{!model||!draft?!error&&<LoadingState/>:<div className="space-y-4">
  <p className="text-sm text-ink-secondary">Ketik langsung di kotaknya. Perubahan hanya berlaku untuk berkas yang diunduh dari sini; jumlah, harga, dan total tetap mengikuti transaksi.</p>
  {templates.length>0&&<div className="flex items-end gap-2"><div className="grow"><Select label="Template" value={template} onChange={e=>use(e.target.value)} options={[{value:'',label:'Tanpa template'},...templates.map(t=>({value:t.id,label:String(t.values.name)}))]}/></div>{chosen&&can('receivables.manage')&&<Button variant="outline" disabled={!!busy} onClick={()=>void dropTemplate()}>Hapus</Button>}</div>}
  <Input label="Judul" maxLength={80} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
  {(invoice.salesOrderIds?.length??0)>1&&<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={combine} onChange={e=>setCombine(e.target.checked)}/>Satukan barang yang sama dari semua pesanan</label>}
  <div className="overflow-x-auto rounded-input border border-line"><table className="w-full text-sm"><thead className="bg-canvas text-xs text-ink-secondary"><tr>{['Barang','Keterangan','Satuan','Qty','Harga','Subtotal'].map((h,i)=><th key={h} className={'px-2 py-2 font-medium '+(i>2?'text-right':'text-left')}>{h}</th>)}</tr></thead>
   {model.sections.map((s,i)=><tbody key={i} className="divide-y divide-line">{s.heading&&<tr className="bg-canvas"><td colSpan={6} className="px-2 py-1.5 text-xs font-semibold">{s.heading}</td></tr>}{s.rows.map((r,k)=>{const key=i+':'+k,e=draft.rows[key];return <tr key={key} className="divide-x divide-line"><td><input aria-label={'Barang '+(k+1)} maxLength={120} className={CELL} value={e?.name??r.name} onChange={x=>edit(key,{name:x.target.value})}/></td><td><input aria-label={'Keterangan '+(k+1)} maxLength={160} className={CELL} value={e?.detail??r.detail??''} onChange={x=>edit(key,{detail:x.target.value})}/></td><td className="whitespace-nowrap px-2">{r.unit}</td><td className="px-2 text-right tabular-nums">{r.quantity}</td><td className="whitespace-nowrap px-2 text-right tabular-nums">{r.unitPrice}</td><td className="whitespace-nowrap px-2 text-right tabular-nums">{r.subtotal}</td></tr>;})}</tbody>)}</table></div>
  <dl className="ml-auto max-w-xs space-y-1 text-sm">{model.totals.map(t=><div key={t.label} className={'flex justify-between gap-4 '+(t.emphasis?'font-semibold':'')}><dt>{t.label}</dt><dd className="tabular-nums">{formatCurrency(t.amountIdr)}</dd></div>)}</dl>
  <Textarea label="Catatan" rows={3} maxLength={800} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/>
  <Input label="Penanda tangan" maxLength={80} value={draft.signer} onChange={e=>setDraft({...draft,signer:e.target.value})}/>
  {model.benefits.length>0&&<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={!draft.hideBenefits} onChange={e=>setDraft({...draft,hideBenefits:!e.target.checked})}/>Tampilkan fasilitas</label>}
  {name!==null&&<div className="flex items-end gap-2"><div className="grow"><Input label="Nama template" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></div><Button disabled={!!busy} onClick={()=>void saveTemplate()}>Simpan</Button></div>}
  <div className="flex flex-wrap justify-end gap-2">{serverReady&&can('receivables.manage')&&name===null&&<Button variant="outline" disabled={!!busy} onClick={()=>setName('')}><Save className="w-4 h-4"/> Jadikan template</Button>}<Button variant="outline" disabled={!!busy} onClick={()=>void get('docx')}><FileType className="w-4 h-4"/> {busy==='docx'?'Menyiapkan…':'Unduh Word'}</Button><Button disabled={!!busy} onClick={()=>void get('pdf')}><FileText className="w-4 h-4"/> {busy==='pdf'?'Menyiapkan…':'Unduh PDF'}</Button></div>
 </div>}</Modal>;
}
