import {z} from 'zod';
import {db} from './db';
import {createCashReversalInTx,writeAuditLog} from './engine';
import {hasPermission} from '@/domain/policies';
import {saleSchema,type SaleInput,type TrainingProduceSale} from '@/domain/trainingProduce';
import {resolveAccount} from '@/domain/commercialWorkflow';
import {getJakartaToday} from '@/utils/format';
import type {StaffProfile,TrainingEvent,CashTransaction} from '@/types/entities';
const need=(a:StaffProfile)=>{if(!a.isActive||a.mustChangePassword||!['training.manage','finance.manage'].every(p=>hasPermission(a.role,p as 'training.manage'|'finance.manage',!!a.financeDelegated,a.permissionOverrides)))throw Error('Akses pelatihan dan keuangan diperlukan.');};
const tables=()=>[db.trainingEvents,db.plantingCycles,db.settings,db.financialAccounts,db.cashTransactions,db.auditLogs];
const stamp=(old?:string)=>new Date(Math.max(Date.now(),(Date.parse(old??'')||0)+1)).toISOString();
async function reverse(e:TrainingEvent,s:TrainingProduceSale,reason:string,actor:StaffProfile){
 const c=await db.plantingCycles.get(s.cycleId),cash=await db.cashTransactions.get(s.cashId);
 if(s.reversedAt||!c||!cash||cash.trainingSaleId!==s.id||cash.reversalTransactionId||!c.trainingSales?.some(x=>x.id===s.id&&!x.reversedAt))throw Error('Referensi penjualan tidak konsisten atau telah dikoreksi.');
 const at=stamp(e.updatedAt);await createCashReversalInTx(cash,reason,actor);
 await db.plantingCycles.update(c.id,{trainingSales:c.trainingSales.map(x=>x.id===s.id?{...x,reversedAt:at}:x),updatedAt:stamp(c.updatedAt)});
 e.produceSales=e.produceSales?.map(x=>x.id===s.id?{...x,reversedAt:at,reason}:x);e.updatedAt=at;
}
export async function saveTrainingProduceTx(input:SaleInput,actor:StaffProfile){
 need(actor);const v=saleSchema.parse(input);
 return db.transaction('rw',tables(),async()=>{
 const e=await db.trainingEvents.get(v.eventId);if(!e||e.archivedAt||e.historicalReference||e.booking?.status==='CANCELLED'||e.eventDate>getJakartaToday())throw Error('Pilih pelatihan yang sudah berlangsung.');
 const duplicate=e.produceSales?.find(x=>x.id===v.requestId);
 if(duplicate){if(duplicate.cycleId===v.cycleId&&duplicate.packCount===v.packCount&&duplicate.unitPriceIdr===v.unitPriceIdr&&duplicate.method===v.method&&duplicate.replacesId===v.priorSaleId)return duplicate;throw Error('Identitas transaksi sudah digunakan.');}
 if((e.updatedAt??null)!==v.expectedUpdatedAt)throw Error('Pelatihan berubah. Muat ulang.');
 const prior=v.priorSaleId?e.produceSales?.find(x=>x.id===v.priorSaleId):undefined;
 if(v.priorSaleId&&!prior)throw Error('Penjualan asal tidak ditemukan.');
 let c=await db.plantingCycles.get(v.cycleId);
 if(!c||c.isArchived||!c.transplantDate||c.transplantDate>e.eventDate||((c.status==='SELESAI'||c.status==='GAGAL')&&prior?.cycleId!==c.id))throw Error('Pilih siklus meja aktif pada tanggal pelatihan.');
 const settings=await db.settings.toCollection().first(),account=resolveAccount(await db.financialAccounts.toArray(),settings?.paymentMapping,v.method);
 if(!account)throw Error('Atur akun kas metode pembayaran di Pengaturan Sistem terlebih dahulu.');
 if(prior){await reverse(e,prior,v.reason!,actor);c=(await db.plantingCycles.get(v.cycleId))!;}
 const at=stamp(e.updatedAt),grams=v.packCount*250,totalIdr=v.packCount*v.unitPriceIdr,cashId='training-produce:'+v.requestId;
 const s:TrainingProduceSale={id:v.requestId,eventId:e.id,date:e.eventDate,cycleId:c.id,grams,packCount:v.packCount,unitPriceIdr:v.unitPriceIdr,totalIdr,method:v.method,cashId,replacesId:v.priorSaleId};
 const cash:CashTransaction={id:cashId,transactionCode:'KAS-PLT-'+v.requestId.toUpperCase(),transactionDate:e.eventDate,type:'PEMASUKAN',category:'Penjualan sayur pelatihan',description:e.title+' • '+c.batchCode+' • '+v.packCount+' pack',amountIdr:totalIdr,accountId:account.id,paymentMethod:v.method,responsibleId:actor.id,approvalStatus:'DISETUJUI',trainingSaleId:s.id,idempotencyKey:cashId,createdAt:at};
 await db.cashTransactions.add(cash);await db.plantingCycles.update(c.id,{trainingSales:[...c.trainingSales??[],{id:s.id,eventId:e.id,date:s.date,grams}],updatedAt:stamp(c.updatedAt)});
 await db.trainingEvents.update(e.id,{produceSales:[...e.produceSales??[],s],updatedAt:at});await writeAuditLog(actor,'TRAINING_PRODUCE','trainingEvents',e.id,cash.description);return s;
 });
}
export async function reverseTrainingProduceTx(input:{eventId:string;saleId:string;expectedUpdatedAt:string;reason:string},actor:StaffProfile){
 need(actor);const v=z.strictObject({eventId:z.string().min(1),saleId:z.string().min(1),expectedUpdatedAt:z.string(),reason:z.string().trim().min(5).max(500)}).parse(input);
 return db.transaction('rw',tables(),async()=>{const e=await db.trainingEvents.get(v.eventId),s=e?.produceSales?.find(x=>x.id===v.saleId);if(!e||!s||e.updatedAt!==v.expectedUpdatedAt)throw Error('Data berubah. Muat ulang.');await reverse(e,s,v.reason,actor);await db.trainingEvents.put(e);await writeAuditLog(actor,'REVERSE_TRAINING_PRODUCE','trainingEvents',e.id,v.reason);});
}
