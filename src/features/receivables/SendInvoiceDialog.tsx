import {useEffect,useState} from 'react';
import {Download,MessageCircle,Share2} from 'lucide-react';
import {db} from '@/repositories/local/db';
import {Button,ErrorBanner,Modal} from '@/components/ui';
import {createInvoicePdf} from '@/services/reporting/printInvoice';
import {invoiceMessage,whatsAppLink} from '@/domain/invoicePayment';
import type {Customer,Invoice} from '@/types/entities';

/** PDF disiapkan lebih dulu: iPhone hanya mengizinkan berbagi tepat setelah tombol ditekan. */
export function SendInvoiceDialog({invoice,customer,onClose}:{invoice:Invoice;customer?:Customer;onClose:()=>void}){
 const [file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[done,setDone]=useState('');
 useEffect(()=>{let live=true;void (async()=>{try{
  const orders=await db.salesOrders.toArray(),event=invoice.trainingEventId?await db.trainingEvents.get(invoice.trainingEventId):undefined;
  const made=await createInvoicePdf({invoice,customer,orders,event});if(live)setFile(made);
 }catch(e){if(live)setError(e instanceof Error?e.message:'Gagal membuat PDF.');}})();return()=>{live=false;};},[invoice,customer]);
 const text=invoiceMessage(invoice,customer),chat=whatsAppLink(customer?.phone,text);
 const shareable=!!file&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]})&&!!window.matchMedia?.('(pointer: coarse)').matches;
 const download=()=>{if(!file)return;const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);};
 const share=async()=>{setError('');try{await navigator.share({files:[file!],text});onClose();}catch(e){if((e as Error).name!=='AbortError')setError('HP ini menolak berbagi file. Unduh PDF-nya, lalu lampirkan di WhatsApp.');}};
 return <Modal open title={'Kirim invoice '+invoice.invoiceNumber} maxWidth="md" onClose={onClose}><div className="space-y-4">
  {error&&<ErrorBanner message={error}/>}
  <p className="whitespace-pre-line rounded-input border border-line bg-canvas p-3 text-sm">{text}</p>
  {shareable?<><Button className="w-full" onClick={()=>void share()}><Share2 className="w-4 h-4"/> Bagikan PDF</Button><p className="text-xs text-ink-secondary">Pilih WhatsApp, lalu pilih {customer?.name??'pelanggannya'}. PDF ikut terlampir.</p></>
  :<><Button className="w-full" disabled={!file} onClick={()=>{download();setDone('PDF sudah diunduh.');if(chat)window.open(chat,'_blank','noopener,noreferrer');}}><MessageCircle className="w-4 h-4"/> {file?chat?'Unduh PDF & buka WhatsApp':'Unduh PDF':'Menyiapkan PDF…'}</Button>
   <p className="text-xs text-ink-secondary">{chat?'Chat pelanggan terbuka dengan pesan di atas. Seret PDF yang baru diunduh ke chat, lalu kirim.':'Nomor WhatsApp pelanggan belum diisi atau tidak valid. Lengkapi di menu Pelanggan supaya chat-nya terbuka sendiri.'}</p></>}
  {shareable&&<Button variant="outline" className="w-full" onClick={download}><Download className="w-4 h-4"/> Unduh saja</Button>}
  {done&&<p role="status" className="text-sm text-status-success">{done}</p>}
 </div></Modal>;
}
