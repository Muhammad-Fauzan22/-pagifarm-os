import type {GrowingArea} from '@/types/entities';

const LIVE='https://pagifarm-os.netlify.app';
/** Alamat yang dicetak harus tetap berlaku lama, jadi salinan di laptop tidak pernah ikut tercetak. */
export const areaUrl=(id:string,origin=window.location.origin)=>(/^https:/.test(origin)?origin:LIVE)+'/meja/'+encodeURIComponent(id);

/** Lembar A4 berisi 12 label per halaman, siap gunting. Kode QR digambar sebagai vektor supaya tajam. */
export async function areaLabelsPdf(areas:GrowingArea[]):Promise<Blob>{
 const [{jsPDF},qr]=await Promise.all([import('jspdf'),import('qrcode')]);
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true}),W=60,H=66,X=15,Y=16;
 [...areas].sort((a,b)=>a.code.localeCompare(b.code,'id',{numeric:true})).forEach((a,i)=>{
  if(i&&i%12===0)doc.addPage();
  const x=X+(i%3)*W,y=Y+Math.floor(i%12/3)*H,{modules}=qr.create(areaUrl(a.id),{errorCorrectionLevel:'Q'}),side=42,s=side/modules.size,left=x+(W-side)/2;
  doc.setDrawColor(200);doc.setLineDashPattern([1,1],0);doc.rect(x,y,W,H);
  doc.setFillColor(0,0,0);for(let r=0;r<modules.size;r++)for(let c=0;c<modules.size;c++)if(modules.get(r,c))doc.rect(left+c*s,y+5+r*s,s+0.02,s+0.02,'F');
  doc.setTextColor(20,83,45);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text(a.code,x+W/2,y+54,{align:'center'});
  doc.setTextColor(90);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text((doc.splitTextToSize(a.name===a.code?'Pagi Farm':a.name,W-8) as string[])[0],x+W/2,y+60,{align:'center'});
 });
 return doc.output('blob');
}
