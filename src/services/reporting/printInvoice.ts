import type {Invoice,Customer,SalesOrder} from '@/types/entities';
import {formatCurrency,formatDateShort} from '@/utils/format';
import {calculateOutstandingReceivable} from '@/domain/calculations';
export async function printInvoice(inv:Invoice,customer:Customer|undefined,orders:SalesOrder[]){
 const {jsPDF}=await import('jspdf');
 const pdf=new jsPDF();let y=20;
 const line=(value:string,size=11)=>{pdf.setFontSize(size);for(const s of pdf.splitTextToSize(value,174) as string[]){if(y>274){pdf.addPage();y=20;}pdf.text(s,18,y);y+=7;}};
 line('PAGIFARM · INVOICE',18);line(inv.invoiceNumber);line('Pelanggan: '+(customer?.name??'—'));if(customer?.address)line(customer.address);line('Tanggal: '+formatDateShort(inv.invoiceDate)+' | Jatuh tempo: '+formatDateShort(inv.dueDate));y+=4;
 if(inv.billingCancelled||inv.supersededByInvoiceId)line('FAKTUR TIDAK AKTIF',15);
 if(inv.billingDescription)line(inv.billingDescription);if(inv.dpDueDate)line('DP wajib '+formatCurrency(inv.dpRequiredIdr??0)+' sebelum '+formatDateShort(inv.dpDueDate));
 for(const id of inv.salesOrderIds??[inv.salesOrderId]){const o=orders.find(r=>r.id===id);if(!o)continue;line(o.orderCode+' · '+formatDateShort(o.orderDate),12);for(const i of o.items)line(i.productName+' · '+(i.priceBasis==='pack'?i.packCount+' pack × '+i.packWeightGrams+' g':i.quantityKg+' kg')+' · '+formatCurrency(i.unitPriceIdr)+'/'+(i.priceBasis??'kg')+' = '+formatCurrency(i.subtotalIdr));line('Diskon '+formatCurrency(o.discountIdr)+' | Ongkir '+formatCurrency(o.deliveryFeeIdr));line('Subtotal pesanan '+formatCurrency(o.totalIdr));}
 y+=3;line('Total '+formatCurrency(inv.originalAmountIdr),14);line('Dibayar '+formatCurrency(inv.paidAmountIdr));line('Sisa '+formatCurrency(calculateOutstandingReceivable(inv)),13);pdf.save(inv.invoiceNumber+'.pdf');
}
