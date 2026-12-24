import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {strFromU8,unzipSync} from 'fflate';
import {db} from '@/repositories/local/db';
import {generateDemoDataset} from '@/data/demo/seed';
import {buildInvoiceDocument} from '@/domain/invoiceDocument';
import {applyInvoiceDraft,emptyDraft} from '@/domain/invoiceDraft';
import {renderInvoiceDocx} from '@/services/reporting/invoiceDocx';
import {InvoiceEditorDialog} from '@/features/receivables/InvoiceEditorDialog';
import type {Invoice,SalesOrder} from '@/types/entities';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OWNER'},can:()=>true,notify:vi.fn(),isOnline:true,dataMode:'demo'}));
const dl=vi.hoisted(()=>vi.fn());
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.mock('@/utils/csv',async o=>({...await o<object>(),downloadBlob:dl}));vi.setConfig({testTimeout:60000});
const line=(o:object={})=>({productName:'Selada <A> & B',quantityKg:1.5,quantityGrams:1500,priceBasis:'kg',unitPriceIdr:20000,subtotalIdr:30000,...o}),order=(id:string,items:object[])=>({id,orderCode:id,customerId:'c',orderDate:'2026-12-01',deliveryDate:'2026-12-02',items,discountIdr:0,deliveryFeeIdr:0,totalIdr:30000*items.length}) as unknown as SalesOrder;
const orders=[order('a',[line()]),order('b',[line(),line({unitPriceIdr:10000,quantityKg:3})])],invoice={id:'v',invoiceNumber:'PF-261201-001',salesOrderId:'group:v',salesOrderIds:['a','b'],customerId:'c',originalAmountIdr:90000,paidAmountIdr:0,creditAmountIdr:0,invoiceDate:'2026-12-01',dueDate:'2026-12-08'} as Invoice;
beforeEach(async()=>{for(const t of db.tables)await t.clear();await db.salesOrders.bulkAdd(orders);await db.settings.add(generateDemoDataset().settings as never);globalThis.fetch=vi.fn(async()=>new Response('',{status:404})) as never;});
afterEach(()=>{cleanup();vi.clearAllMocks();});
const xml=(b:Uint8Array)=>strFromU8(unzipSync(b)['word/document.xml']);
it('baris yang sama digabung tanpa mengubah total, dan harga berbeda tetap terpisah',()=>{
 const plain=buildInvoiceDocument({invoice,orders}),one=buildInvoiceDocument({invoice,orders,combine:true});expect(one.totals).toEqual(plain.totals);expect(one.sections).toHaveLength(1);expect(one.sections[0].rows.map(r=>r.quantity)).toEqual(['3','3']);
});
it('berkas Word sah, angkanya sama, dan karakter khusus aman',()=>{
 const m=buildInvoiceDocument({invoice,orders}),made=renderInvoiceDocx(m,'data:image/png;base64,iVBORw0KGgo='),files=unzipSync(made),doc=new DOMParser().parseFromString(xml(made),'application/xml');expect(doc.querySelector('parsererror')).toBeNull();expect(Object.keys(files)).toContain('word/media/logo.png');
 for(const f of Object.keys(files).filter(f=>/xml|rels/.test(f)))expect(new DOMParser().parseFromString(strFromU8(files[f]),'application/xml').querySelector('parsererror')).toBeNull();
 expect(doc.documentElement.textContent).toContain('Selada <A> & B');for(const t of m.totals)expect(doc.documentElement.textContent).toContain(new Intl.NumberFormat('id-ID').format(Math.abs(t.amountIdr)));
 if(process.env.PF_SIMPAN_DOCX)return import('node:fs').then(fs=>fs.writeFileSync(process.env.PF_SIMPAN_DOCX!,renderInvoiceDocx(m,'data:image/png;base64,'+fs.readFileSync('public/assets/invoice-logo.png').toString('base64'))));
});
it('hanya teks yang berubah; kosong berarti kembali ke asalnya',()=>{
 const m=buildInvoiceDocument({invoice,orders}),d=emptyDraft(m),out=applyInvoiceDraft(m,{...d,title:' ',notes:'Satu\n\nDua',rows:{'0:0':{name:'Selada hijau',detail:'Segar'},'1:0':{name:''}}});
 expect(out).toMatchObject({title:m.title,notes:['Satu','Dua'],totals:m.totals});expect(out.sections[0].rows[0]).toMatchObject({name:'Selada hijau',detail:'Segar',subtotal:m.sections[0].rows[0].subtotal});expect(out.sections[1].rows[0].name).toBe('Selada <A> & B');
});
it('editor mengunduh Word dengan nama barang baru dan menyimpan template',async()=>{
 render(<InvoiceEditorDialog invoice={invoice} onClose={vi.fn()}/>);fireEvent.change((await screen.findAllByLabelText('Barang 1'))[0],{target:{value:'Selada hijau'}});fireEvent.change(screen.getByLabelText('Catatan'),{target:{value:'Terima kasih sudah berbelanja'}});
 fireEvent.click(screen.getByRole('button',{name:/Unduh Word/}));await waitFor(()=>expect(dl).toHaveBeenCalled());const [file,name]=dl.mock.calls[0];expect(name).toBe('PF-261201-001.docx');
 const buffer=await new Promise<ArrayBuffer>(ok=>{const r=new FileReader();r.onload=()=>ok(r.result as ArrayBuffer);r.readAsArrayBuffer(file);});expect(xml(new Uint8Array(buffer))).toContain('Selada hijau');
 fireEvent.click(await screen.findByRole('button',{name:/Jadikan template/}));fireEvent.change(screen.getByLabelText('Nama template'),{target:{value:'Toko'}});fireEvent.click(screen.getByRole('button',{name:'Simpan'}));
 await waitFor(async()=>expect((await db.settings.toCollection().first())?.worktables?.invoiceTemplates).toMatchObject([{values:{name:'Toko',notes:'Terima kasih sudah berbelanja'}}]));await screen.findByLabelText('Template');
});
