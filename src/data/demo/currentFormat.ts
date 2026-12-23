import {db} from '@/repositories/local/db';
import type {Invoice,SalesOrder} from '@/types/entities';
import {addCalendarDays,getJakartaToday} from '@/utils/format';

/** Melengkapi data contoh dengan format pencatatan terbaru, supaya edit langsung di sel dan invoice gabungan bisa dicoba.
 * Hanya mode demo, dan hanya baris contoh bawaan yang belum pernah diubah formatnya. */
export async function upgradeDemoRows():Promise<void>{
 await db.transaction('rw',[db.nurseryBatches,db.plantingCycles,db.harvestRecords,db.salesOrders,db.invoices,db.customers,db.crops],async()=>{
  await db.nurseryBatches.filter(b=>/^nursery-\d+$/.test(b.id)&&b.recordingVersion===undefined).modify(b=>{b.recordingVersion=2;b.trayCount=Math.max(1,Math.round((b.seedsSown??100)/100));});
  await db.plantingCycles.filter(c=>/^cycle-act-\d+$/.test(c.id)&&c.recordingVersion===undefined).modify(c=>{c.recordingVersion=2;if(c.status==='PINDAH_TANAM')c.confirmedMortality=0;});
  await db.harvestRecords.filter(h=>/^hrv-\d+$/.test(h.id)&&h.recordingVersion===undefined).modify(h=>{h.recordingVersion=2;h.gradeWeights={A:h.saleableWeightGrams,B:0,OFF:h.rejectedWeightGrams,ROMPESAN:h.lossWeightGrams};h.gradeDisposition={A:'saleable',B:'saleable',OFF:'reject',ROMPESAN:'loss'};h.inventoryPosted=false;});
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
}
