import {db} from './db';
import type {PackingBatch} from '@/types/entities';
import {receiptUsableGrams} from '@/domain/supplierReceipts';
/** Sayur yang dikemas berasal dari satu catatan panen atau satu kiriman pemasok, tidak pernah keduanya. */
export type PackingRef=Pick<PackingBatch,'harvestRecordId'|'supplierReceiptId'>;
export interface PackingSource {cropVarietyId:string;date:string;grams:number;label:string}
export async function packingSource(ref:PackingRef):Promise<PackingSource>{
 if(!!ref.harvestRecordId===!!ref.supplierReceiptId)throw new Error('Pilih satu asal sayur: panen sendiri atau kiriman pemasok.');
 if(ref.supplierReceiptId){
  const r=await db.supplierReceipts.get(ref.supplierReceiptId);if(!r)throw new Error('Kiriman pemasok tidak ditemukan.');
  return {cropVarietyId:r.cropVarietyId,date:r.receivedDate,grams:receiptUsableGrams(r),label:'kiriman pemasok'};
 }
 const h=await db.harvestRecords.get(ref.harvestRecordId!);if(!h)throw new Error('Panen sumber tidak ditemukan.');
 return {cropVarietyId:h.cropVarietyId,date:h.harvestDate,grams:h.saleableWeightGrams,label:'panen'};
}
/** Semua batch kemas dari sumber yang sama, urut dari yang pertama dicatat. */
export async function packingSiblings(ref:PackingRef):Promise<PackingBatch[]>{
 const rows=ref.supplierReceiptId?await db.packingBatches.filter(b=>b.supplierReceiptId===ref.supplierReceiptId).toArray():await db.packingBatches.where('harvestRecordId').equals(ref.harvestRecordId!).toArray();
 return rows.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
}
