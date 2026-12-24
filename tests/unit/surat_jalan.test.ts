import {expect,it} from 'vitest';
import {buildDeliveryNote,deliveryChoices} from '@/domain/deliveryNote';
import {renderDeliveryNote} from '@/services/reporting/deliveryNotePdf';
import type {Customer,SalesOrder} from '@/types/entities';
const order=(o:object={})=>({orderCode:'PO-7',orderStatus:'DIKONFIRMASI',deliveryDate:'2026-12-26',inventoryDispatched:false,notes:'Titip di pos',items:[{productName:'Selada',quantityKg:2.5,quantityGrams:2500,priceBasis:'kg',unitPriceIdr:30000,subtotalIdr:75000},{productName:'Bayam',quantityKg:1,quantityGrams:1000,priceBasis:'pack',packWeightGrams:250,packCount:4,unitPriceIdr:9999,subtotalIdr:39996}],...o}) as unknown as SalesOrder;
const customer={name:'Rina',businessName:'Toko Segar',phone:'0812',address:'Bogor'} as Customer,sent={deliveryDate:'2026-12-24',items:[{lineIndex:0,quantityGrams:1500},{lineIndex:1,quantityGrams:1000}]};
it('sebelum dikirim berisi seluruh pesanan, tanpa harga',()=>{
 const n=buildDeliveryNote(order(),customer,null);expect(n).toMatchObject({number:'SJ-PO-7-1',planned:true,totalWeight:'3,5 kg',recipient:expect.arrayContaining([['Kontak','Rina']])});
 expect(n.rows).toEqual([{name:'Selada',unit:'kg',quantity:'2,5',weight:'2,5 kg'},{name:'Bayam',unit:'pack 250 g',quantity:'4',weight:'1 kg'}]);expect(JSON.stringify(n)).not.toMatch(/30000|9999|Rp/);
});
it('kiriman sebagian dan sisanya dicetak terpisah',()=>{
 const o=order({dispatchEntries:[sent]});expect(deliveryChoices(o).map(c=>c.entry)).toEqual([0,null]);
 expect(buildDeliveryNote(o,customer,0)).toMatchObject({number:'SJ-PO-7-1',planned:false,totalWeight:'2,5 kg'});expect(buildDeliveryNote(o,customer,null)).toMatchObject({number:'SJ-PO-7-2',rows:[{name:'Selada',quantity:'1'}]});
});
it('pesanan selesai hanya menawarkan kirimannya, yang batal tidak menawarkan apa pun',()=>{
 expect(deliveryChoices(order({inventoryDispatched:true,dispatchEntries:[sent]})).map(c=>c.entry)).toEqual([0]);expect(deliveryChoices(order({inventoryDispatched:true}))).toHaveLength(1);expect(deliveryChoices(order({orderStatus:'DIBATALKAN'}))).toEqual([]);
});
it('PDF tetap rapi untuk pesanan panjang',async()=>{
 const many=order({items:Array.from({length:45},(_,i)=>({...order().items[0],productName:'Sayur dengan nama cukup panjang '+i}))});const doc=await renderDeliveryNote(buildDeliveryNote(many,customer,null));expect(doc.getNumberOfPages()).toBeGreaterThan(1);
 if(process.env.PF_SIMPAN_PDF){const fs=await import('node:fs');fs.writeFileSync(process.env.PF_SIMPAN_PDF,Buffer.from((await renderDeliveryNote(buildDeliveryNote(order(),customer,null))).output('arraybuffer')));}
});
