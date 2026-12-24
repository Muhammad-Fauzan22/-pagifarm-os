import type {InvoiceDocument} from './invoiceDocument';
/** Hanya teks yang bisa diubah sebelum diunduh. Jumlah, harga, dan total selalu dari transaksi. */
export interface InvoiceDraft {title:string;signer:string;notes:string;rows:Record<string,{name?:string;detail?:string}>;hideBenefits:boolean}
export const emptyDraft=(m:InvoiceDocument):InvoiceDraft=>({title:m.title,signer:m.signer,notes:m.notes.join('\n'),rows:{},hideBenefits:false});
export function applyInvoiceDraft(m:InvoiceDocument,d:InvoiceDraft):InvoiceDocument{
 return {...m,title:d.title.trim()||m.title,signer:d.signer.trim()||m.signer,notes:d.notes.split('\n').map(t=>t.trim()).filter(Boolean),benefits:d.hideBenefits?[]:m.benefits,
  sections:m.sections.map((s,i)=>({...s,rows:s.rows.map((r,k)=>{const e=d.rows[i+':'+k];return e?{...r,name:e.name?.trim()||r.name,detail:e.detail===undefined?r.detail:e.detail.trim()||undefined}:r;})}))};
}
