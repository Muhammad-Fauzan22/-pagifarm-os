import {db} from '@/repositories/local/db';
import {saveBookingTx,setTrainingPackageTx} from '@/repositories/local/store';
import type {Invoice,SalesOrder} from '@/types/entities';
import {facilities as allFacilities} from '@/domain/commercialWorkflow';
import {addCalendarDays,getJakartaToday} from '@/utils/format';

/** Melengkapi data contoh dengan format pencatatan terbaru, supaya edit langsung di sel dan invoice gabungan bisa dicoba.
 * Hanya mode demo, dan hanya baris contoh bawaan yang belum pernah diubah formatnya. */
export async function upgradeDemoRows():Promise<void>{
 await db.transaction('rw',[db.monitoringLogs,db.nurseryBatches,db.plantingCycles,db.harvestRecords,db.salesOrders,db.invoices,db.customers,db.crops],async()=>{
  await db.nurseryBatches.filter(b=>/^nursery-\d+$/.test(b.id)&&b.recordingVersion===undefined).modify(b=>{b.recordingVersion=2;b.trayCount=Math.max(1,Math.round((b.seedsSown??100)/100));});
  await db.plantingCycles.filter(c=>/^cycle-act-\d+$/.test(c.id)&&c.recordingVersion===undefined).modify(c=>{c.recordingVersion=2;if(c.status==='PINDAH_TANAM')c.confirmedMortality=0;});
  await db.harvestRecords.filter(h=>/^hrv-\d+$/.test(h.id)&&h.recordingVersion===undefined).modify(h=>{h.recordingVersion=2;h.gradeWeights={A:h.saleableWeightGrams,B:0,OFF:h.rejectedWeightGrams,ROMPESAN:h.lossWeightGrams};h.gradeDisposition={A:'saleable',B:'saleable',OFF:'reject',ROMPESAN:'loss'};h.inventoryPosted=false;});
  await db.monitoringLogs.filter(l=>/^mon-\d+$/.test(l.id)&&l.measurementVersion===undefined&&!l.correctionHistory?.length).modify(l=>{
   const n=Number(l.id.slice(4)),before=l.ph??6,ppm=l.ppm??1000,up=before<5.95?10:0,down=before>6.2?8:0,feed=ppm<1040?120:0;
   l.measurementVersion=2;l.phBefore=before;l.ppmBefore=ppm;l.nutrientAddedMl=feed;l.phUpAddedMl=up;l.phDownAddedMl=down;l.phAfter=Number((before+(up?0.15:0)-(down?0.15:0)).toFixed(2));l.ppmAfter=ppm+(feed?60:0);if(n%17===0)l.notes='Hujan sebelum pemeriksaan';
   l.ph=null;l.ppm=null;});
  const customer=await db.customers.get('cust-1'),crop=await db.crops.toCollection().first();
  if(!customer||!crop||await db.salesOrders.get('ord-new-1'))return;
  const today=getJakartaToday();
  for(const [i,packs] of [40,60,25].entries()){
   const date=addCalendarDays(today,-(i+1)*2),stamp=date+'T08:00:00.000Z',total=packs*4500,id='ord-new-'+(i+1);
   const order:SalesOrder={id,orderCode:'PJL-B0'+(i+1),customerId:customer.id,orderDate:date,deliveryDate:addCalendarDays(date,1),recordingVersion:2,
    items:[{cropVarietyId:crop.id,productName:crop.varietyName,quantityKg:packs*0.25,quantityGrams:packs*250,priceBasis:'pack',packCount:packs,packWeightGrams:250,unitPriceIdr:4500,subtotalIdr:total}],
    discountIdr:0,deliveryFeeIdr:0,totalIdr:total,paymentTermsDays:customer.paymentTermsDays,orderStatus:'DIKONFIRMASI',paymentStatus:'BELUM_DIBAYAR',inventoryDispatched:false,createdById:'staff-marketing',createdAt:stamp,updatedAt:stamp};
   const invoice:Invoice={id:'inv-new-'+(i+1),invoiceNumber:'INV-CONTOH-00'+(i+1),salesOrderId:id,customerId:customer.id,invoiceDate:date,dueDate:addCalendarDays(date,customer.paymentTermsDays),originalAmountIdr:total,paidAmountIdr:0,creditAmountIdr:0,createdAt:stamp,updatedAt:stamp};
   await db.salesOrders.add(order);await db.invoices.add(invoice);
  }
 });
 const settings=await db.settings.toCollection().first(),owner=await db.staff.where('role').equals('OWNER').filter(u=>u.isActive&&!u.mustChangePassword).first();
 if(!settings||!owner||await db.trainingEvents.count())return;
 const facilities=['Materi dasar hidroponik','Praktik langsung (hands-on)','Snack'].flatMap(name=>allFacilities.filter(f=>f.toLowerCase()===name.toLowerCase()));
 const pkg={id:'paket-contoh',name:'Kunjungan Edukasi Sekolah',syllabus:'Pengenalan hidroponik dan praktik tanam',basis:'peserta' as const,priceIdr:75000,facilities,active:true};
 if(!settings.trainingPackages?.length)await setTrainingPackageTx({expectedUpdatedAt:settings.updatedAt,pkg},owner);
 const today=getJakartaToday();
 for(const [i,participants] of [40,25].entries())await saveBookingTx({id:crypto.randomUUID(),expectedUpdatedAt:null,customerId:'cust-'+(i+1),packageId:settings.trainingPackages?.length?null:pkg.id,title:i?'Kunjungan Kafe Kebun Pagi':'Kunjungan Edukasi Kelas 5',syllabus:pkg.syllabus,bookingDate:today,eventDate:addCalendarDays(today,14+i*7),participants,companions:4,basis:'peserta',priceIdr:75000,facilities,dpRequiredIdr:500000,dpDueDate:addCalendarDays(today,5),dueDate:addCalendarDays(today,14+i*7)},owner);
}
