import {expect,it} from 'vitest';
import {strFromU8,unzipSync} from 'fflate';
import {SLOGAN} from '@/domain/brand';
import {renderInvoicePdf} from '@/services/reporting/invoicePdf';
import {renderInvoiceDocx} from '@/services/reporting/invoiceDocx';
import type {InvoiceDocument} from '@/domain/invoiceDocument';
const model={category:'Invoice',title:'Penjualan',number:'PF-UJI-001',inactive:false,statusLabel:'Belum dibayar',billedTo:[['Nama','Uji']],meta:[['Tanggal','25 Des 2026']],sections:[{rows:Array.from({length:60},(_,i)=>({name:'Bayam '+i,unit:'pack',quantity:'1',unitPrice:'Rp 1.000',subtotal:'Rp 1.000'}))}],totals:[{label:'Total',amountIdr:60000,emphasis:true}],benefits:[],dueLabel:'',paymentLines:[],notes:[],signer:'Uji'} as unknown as InvoiceDocument;
it('slogan ada di invoice PDF dan Word, tanpa simbol merek terdaftar',async()=>{
 expect(SLOGAN).toBe('Fresh from farm to your table');
 const doc=await renderInvoicePdf(model),pages=(doc.internal as unknown as {pages:string[][]}).pages.slice(1);expect(pages.length).toBeGreaterThan(1);for(const p of pages)expect(p.join('\n').split(SLOGAN).length).toBe(2);
 expect(strFromU8(unzipSync(renderInvoiceDocx(model))['word/document.xml']).split(SLOGAN).length).toBe(2);
});
