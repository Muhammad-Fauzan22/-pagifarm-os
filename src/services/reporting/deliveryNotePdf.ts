import { SLOGAN } from '@/domain/brand';
import type {jsPDF as JsPdf} from 'jspdf';
import type {DeliveryNote} from '@/domain/deliveryNote';
import {loadLogo} from './printInvoice';
type Rgb=[number,number,number];
const DARK:Rgb=[9, 98, 47],GREEN:Rgb=[4, 122, 47],INK:Rgb=[23,43,33],MUTED:Rgb=[92,108,98],LINE:Rgb=[205,219,208],M=15,BOTTOM=18;
export async function renderDeliveryNote(note:DeliveryNote,logo?:string):Promise<JsPdf>{
 const {jsPDF}=await import('jspdf'),{default:autoTable}=await import('jspdf-autotable');
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true}),width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight(),inner=width-M*2;
 const font=(size:number,color:Rgb=INK,bold=false)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);};
 if(logo)doc.addImage(logo,'PNG',width-M-24,8,24,25.6);
 font(18,DARK,true);doc.text('Surat Jalan',M,18);font(9.5,MUTED);doc.text('No. '+note.number,M,25);doc.text('Pesanan '+note.orderCode,M,30);
 doc.setFillColor(...DARK);doc.rect(M,37,inner,0.6,'F');doc.setFillColor(249,221,70);doc.rect(M,37.6,inner,0.5,'F');
 let y=45;const block=(title:string,rows:[string,string][],x:number,w:number)=>{let at=45;font(8.5,GREEN,true);doc.text(title,x,at);at+=5.5;for(const [k,v] of rows){font(9,MUTED);doc.text(k,x,at);font(9);const lines=doc.splitTextToSize(v,w-24) as string[];doc.text(lines,x+24,at);at+=lines.length*4.2+1.2;}y=Math.max(y,at);};
 block('Dikirim kepada',note.recipient,M,105);block('Pengiriman',[[note.planned?'Rencana':'Tanggal',note.date],['Berat total',note.totalWeight]],M+113,67);
 autoTable(doc,{startY:y+3,head:[['No','Barang','Satuan','Jumlah','Berat','Diterima']],body:note.rows.map((r,i)=>[String(i+1),r.name,r.unit,r.quantity,r.weight,'']),theme:'grid',showHead:'everyPage',rowPageBreak:'avoid',
  margin:{left:M,right:M,top:18,bottom:BOTTOM+2},styles:{font:'helvetica',fontSize:9.5,cellPadding:2.6,textColor:INK,lineColor:LINE,lineWidth:0.15,overflow:'linebreak',valign:'middle'},headStyles:{fillColor:DARK,textColor:[255,255,255],fontStyle:'bold'},
  columnStyles:{0:{cellWidth:11,halign:'center'},2:{cellWidth:28},3:{cellWidth:20,halign:'right'},4:{cellWidth:24,halign:'right'},5:{cellWidth:28}},didParseCell:({section,column,cell})=>{if(section==='head'&&(column.index===3||column.index===4))cell.styles.halign='right';}});
 y=(doc as unknown as {lastAutoTable:{finalY:number}}).lastAutoTable.finalY+7;
 font(9);const notes=note.notes?doc.splitTextToSize('Catatan: '+note.notes,inner) as string[]:[];
 if(y+notes.length*4.4+44>height-BOTTOM){doc.addPage();y=18;}
 if(notes.length){doc.text(notes,M,y);y+=notes.length*4.4+4;}
 font(8.5,MUTED);doc.text('Mohon periksa barang saat diterima dan tulis jumlahnya bila berbeda.',M,y);y+=9;
 const w=(inner-20)/3;['Disiapkan oleh','Pengirim','Penerima'].forEach((label,i)=>{const x=M+i*(w+10);font(9);doc.text(label,x,y);doc.setDrawColor(...MUTED);doc.setLineWidth(0.2);doc.line(x,y+23,x+w,y+23);font(8,MUTED);doc.text('Nama dan tanda tangan',x,y+27);});
 const pages=doc.getNumberOfPages();for(let p=1;p<=pages;p++){doc.setPage(p);font(7.5,MUTED);doc.text(note.number,M,height-9);font(8.5,GREEN);doc.setFont('helvetica','italic');doc.text(SLOGAN,width/2,height-9,{align:'center'});font(7.5,MUTED);doc.text(`Halaman ${p} dari ${pages}`,width-M,height-9,{align:'right'});}
 doc.setProperties({title:'Surat Jalan '+note.number,creator:'PagiFarm OS'});return doc;
}
export async function printDeliveryNote(note:DeliveryNote){(await renderDeliveryNote(note,await loadLogo())).save(note.number+'.pdf');}
