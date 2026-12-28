import {removeManagedRowTx} from '../src/repositories/local/removeManagedRowEngine.ts';
import {removeOperationalRowTx} from '../src/repositories/local/removeOperationalEngine.ts';
import * as produce from '../src/repositories/local/trainingProduceEngine.ts';
import * as workflow from '../src/repositories/local/commercialWorkflowEngine.ts';
import {serveImage,mediaBase,previews} from './cmsMedia.mjs';
import {batchSchema,formats,validateBatch} from '../src/domain/importBatch.ts';
// Authoritative PagiFarm pilot API. In-memory transaction engine backed by a
// versioned PostgreSQL record. No browser-supplied actor, state or password hash.
import { clientVersionAllowed } from '../src/domain/appRelease.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.98.0';
import { db } from '../src/repositories/local/db.ts';
import * as engine from '../src/repositories/local/engine.ts';
import { editTaskRowTx, setTaskStatusTx, setTaskStepTx } from '../src/repositories/local/taskRowEngine.ts';
import { repeatSchema, stepsSchema } from '../src/domain/taskRepeat.ts';
import { cropLimitsSchema } from '../src/domain/validation.ts';
import { correctIncidentTx } from '../src/repositories/local/incidentCorrectionEngine.ts';
import { editOperationalRowTx } from '../src/repositories/local/operationalRowEngine.ts';
import { correctMonitoringTx } from '../src/repositories/local/monitoringCorrectionEngine.ts';
import * as master from '../src/repositories/local/masterDataEngine.ts';
import {saveFinancialAccount} from '../src/repositories/local/financialAccountEngine.ts';
import * as commerce from '../src/repositories/local/commerceEngine.ts';
import * as receipts from '../src/repositories/local/supplierReceiptEngine.ts';
import { packingSiblings, packingSource } from '../src/repositories/local/packingSource.ts';
import * as returns from '../src/repositories/local/salesReturnEngine.ts';
import { BOGOR_BED_COORDS } from '../src/domain/farmLayout.ts';
import { isDirective, isScheduled, jakartaDateTime, visibleNotification } from '../src/domain/coordination.ts';
import { hasPermission, ALL_PERMISSIONS } from '../src/domain/policies.ts';
import { generateId, generateCode } from '../src/utils/id.ts';
import { generateDemoDataset } from '../src/data/demo/seed.ts';
import { monitoringLogSchema, incidentSchema, customerSchema } from '../src/domain/validation.ts';
import { z } from 'zod';
import { parseCmsMutation } from '../src/domain/websiteCms.ts';
import { cmsRpcError } from '../src/domain/catalogMapping.ts';
import { monitoringV2Schema } from '../src/domain/monitoringMeasurements.ts';
import { mayRunConcurrently, SAVE_ATTEMPTS } from '../src/domain/concurrentSave.ts';
import { getJakartaToday } from '../src/utils/format.ts';
import { rememberPrices } from '../src/domain/priceBook.ts';
import { checkWorkrow, parseWorkrow, updateWorktable, visibleWorktables, worktableDefinition } from '../src/domain/worktables.ts';
import { projectStaff, projectSharedSettings, readCommandEnvelope } from '../src/domain/cloudBoundary.ts';

const CORS = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const reply = (payload,status=200) => new Response(JSON.stringify(payload),{status,headers:CORS});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const roles=['OWNER','MANAGER','OPERATOR','FINANCE','MARKETING'];
const isAdmin=u=>u.role==='OWNER'||u.role==='MANAGER';
const can=(u,p)=>hasPermission(u.role,p,!!u.financeDelegated,u.permissionOverrides);
const requirePerm=(u,p)=>{if(!can(u,p)) fail('Akses ditolak.',403);};
const now=()=>new Date().toISOString();
const txt=(v,max=500)=>z.string().trim().min(1).max(max).parse(v);
const opt=(v,max=500)=>v==null||v===''?undefined:txt(v,max);
const int=(v,min=0,max=1e12)=>z.number().int().min(min).max(max).parse(v);
const num=(v,min=0,max=1e9)=>z.number().finite().min(min).max(max).parse(v);
const en=(v,values)=>{if(!values.includes(v))fail('Pilihan tidak valid.');return v;};
const time=v=>z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).parse(v);
const scheduled=v=>{if(v==null||v==='')return undefined;const ms=Date.parse(z.string().datetime({offset:true}).parse(v));if(!Number.isFinite(ms)||ms<=Date.now())fail('Waktu pengiriman/pengingat harus di masa depan.');return new Date(ms).toISOString();};
const date=v=>z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d).parse(v);
const id=v=>txt(v,120);
const record=async(table,key)=>{const r=await db[table].get(id(key));if(!r)fail('Data referensi tidak ditemukan.');return r;};
const publicUser=projectStaff;
const tableNames=db.tables.map(t=>t.name).filter(n=>!['syncQueue','authSessions','loginAttempts'].includes(n));
/** Harga paket dan tarif pelanggan yang berubah ikut dicatat ke Daftar Harga, apa pun perintah yang mengubahnya. */
const withPrices=(before,after,actor)=>rememberPrices(before,after,actor.id,getJakartaToday(),now(),generateId);
async function hydrate(state) {
 await db.transaction('rw',db.tables,async()=>{for(const t of db.tables){await t.clear();if(state[t.name]?.length) await t.bulkPut(state[t.name]);}});
}
async function serialize(){const state={};for(const name of tableNames)state[name]=await db[name].toArray();return state;}
function seed(){
 const data=generateDemoDataset();
 const stamp=now();
 const state=Object.fromEntries(tableNames.map(n=>[n,[]]));
 state.areas=BOGOR_BED_COORDS.map(b=>({id:'area-'+b.code.toLowerCase(),code:b.code,name:(b.areaFunction==='nursery'?'Meja Semai ':'Meja ')+b.code,zone:b.zone,installationType:b.installationType,areaFunction:b.areaFunction,capacityHoles:b.capacityHoles,occupiedHoles:0,verificationStatus:b.needsPositionCheck?'provisional':'unverified',operationalStatus:'unverified',notes:(b.notes||'')+' Kapasitas dari legenda; verifikasi sebelum tanam.',mapX:b.x,mapY:b.y,mapW:b.w,mapH:b.h,isArchived:false,createdAt:stamp,updatedAt:stamp}));
 // Reference varieties and item names only. All agronomic values and physical
 // balances require confirmation; no synthetic commercial or monitoring records.
 state.crops=data.crops.map(c=>({...c,nurseryDays:null,harvestDays:null,targetWeightGrams:null,expectedSurvivalPct:null,expectedLossPct:null,phMin:null,phMax:null,ecMin:null,ecMax:null,ppmMin:null,ppmMax:null,waterTempMin:null,waterTempMax:null,verificationStatus:'unverified',notes:'Referensi komoditas; parameter diisi manajemen.',createdAt:stamp,updatedAt:stamp}));
 state.inventoryItems=data.inventoryItems.map(i=>({...i,openingBalance:0,currentStock:0,minStock:0,purchasePriceIdr:0,createdAt:stamp,updatedAt:stamp}));
 state.financialAccounts=data.financialAccounts.map(a=>({...a,openingBalanceIdr:0}));
 state.settings=[{...data.settings,updatedAt:stamp}];
 return state;
}
const visible = (u,name) => {
 const op=can(u,'map.view')||can(u,'planting.view')||can(u,'forecast.view')||can(u,'harvest.view')||can(u,'monitoring.record')||can(u,'reports.view');
 const rules={areas:op,crops:op||can(u,'sales.manage'),nurseryBatches:can(u,'nursery.manage')||can(u,'planting.view'),plantingCycles:op,harvestRecords:op,monitoringLogs:can(u,'map.view')||can(u,'monitoring.record')||can(u,'reports.view'),incidents:can(u,'incidents.view'),incidentHistory:can(u,'incidents.view'),tasks:can(u,'tasks.view'),inventoryItems:can(u,'inventory.view')||can(u,'purchasing.manage'),inventoryMovements:can(u,'inventory.view'),suppliers:can(u,'purchasing.manage')||can(u,'packing.manage'),supplierReceipts:can(u,'packing.manage')||can(u,'purchasing.manage'),purchases:can(u,'purchasing.manage'),packingBatches:can(u,'packing.manage')||can(u,'reports.view'),customers:can(u,'customers.view')||can(u,'sales.manage')||can(u,'receivables.view')||can(u,'training.manage'),salesOrders:can(u,'sales.view')||can(u,'receivables.view'),invoices:can(u,'receivables.view')||can(u,'sales.view')||can(u,'training.view'),payments:can(u,'receivables.view'),financialAccounts:can(u,'finance.view')||can(u,'receivables.manage'),cashTransactions:can(u,'finance.view'),auditLogs:can(u,'audit.view'),settings:true,staff:true,notifications:true,agendaEvents:can(u,'dashboard.view'),trainingEvents:can(u,'training.view')};
 return !!rules[name];
};
function targeted(n,u,staff,includePending=false){return visibleNotification(n,u,staff,Date.now(),includePending);}
async function filterSnapshot(state,u) {
 const result={};
 for(const name of tableNames){
  if(u.mustChangePassword&&name!=='staff')continue;
  if(!visible(u,name))continue;
  let rows=state[name]||[];
  if(name==='staff')rows=rows.filter(r=>!u.mustChangePassword||r.id===u.id).map(r=>publicUser(r,r.id===u.id||can(u,'users.manage')));
  if(name==='settings')rows=rows.map(r=>({...projectSharedSettings(r),...(can(u,'receivables.manage')||can(u,'finance.manage')?{paymentMapping:r.paymentMapping}:{}),...(can(u,'receivables.view')||can(u,'sales.view')||can(u,'training.view')?{invoiceProfile:r.invoiceProfile}:{}),...(can(u,'training.view')?{trainingPackages:r.trainingPackages}:{}),worktables:visibleWorktables(r.worktables||{},permission=>can(u,permission),u.id)}));
  if(name==='tasks'&&!can(u,'tasks.manage'))rows=rows.filter(t=>t.assignedToId===u.id);
  if(name==='notifications')rows=rows.filter(t=>targeted(t,u,state.staff||[],true) && !(t.taskId&&t.scheduledAt&&(state.tasks||[]).some(x=>x.id===t.taskId&&['SELESAI','DIBATALKAN'].includes(x.status))));
  if(name==='agendaEvents')rows=rows.filter(t=>!t.cancelledAt&&(t.category!=='PERSONAL'||t.creatorId===u.id));
  if(name==='purchases')rows=rows.filter(t=>!t.cancelledAt);
  if(name==='trainingEvents')rows=rows.filter(t=>!t.archivedAt);
  if(name==='invoices'&&!can(u,'receivables.view')&&!can(u,'sales.view'))rows=rows.filter(t=>!!t.trainingEventId);
  // Historical workbook observations are reference-only. Retain source and corrections in private runtime; never expose old observations as daily records.
  if(name==='monitoringLogs')rows=rows.filter(r=>!r.historicalSource);
  if(name==='inventoryItems'&&!can(u,'purchasing.manage')&&!can(u,'finance.view'))rows=rows.map(({purchasePriceIdr,...i})=>({...i,purchasePriceIdr:0}));
  // Petugas kemas hanya perlu nama pemasok, bukan kontaknya.
  if(name==='suppliers'&&!can(u,'purchasing.manage'))rows=rows.map(({id,name,isActive,createdAt,updatedAt})=>({id,name,isActive,createdAt,updatedAt}));
  if(name==='financialAccounts'&&!can(u,'finance.view'))rows=rows.map(a=>({...a,openingBalanceIdr:0}));
  result[name]=rows;
 }
 return result;
}
function overrides(v,actor){
 if(v==null)return undefined;
 const result={grant:[],revoke:[]};
 for(const k of ['grant','revoke'])if(v[k]!=null){if(!Array.isArray(v[k]))fail('Hak akses tidak valid.');result[k]=[...new Set(v[k])];for(const p of result[k]){en(p,ALL_PERMISSIONS);if(actor.role!=='OWNER'&&(p==='users.manage'||p==='cms.manage'||p.startsWith('notifications.')||!can(actor,p)))fail('Tidak dapat mendelegasikan hak tersebut.',403);}}
 return result;
}
function manageRole(actor,role){
 requirePerm(actor,'users.manage');
 en(role,roles);
 if(actor.role!=='OWNER'&&(role==='OWNER'||role==='MANAGER'))fail('Hanya Owner dapat mengelola akun manajemen.',403);
 if(!isAdmin(actor))fail('Hak administrasi pengguna dibatasi untuk Owner dan Manager.',403);
}
const pw=v=>z.string().min(12,'Kata sandi minimal 12 karakter.').max(128).parse(v);
const email=v=>z.string().trim().email().max(254).transform(v=>v.toLowerCase()).parse(v);
async function addAccount(admin,input,role,actor){
 const address=email(input.email), username=txt(input.username,30).toLowerCase(), fullName=txt(input.fullName,100), password=pw(input.initialPassword);
 if(!/^[a-z0-9._-]{3,30}$/.test(username))fail('Username tidak valid.');
 if((await db.staff.toArray()).some(u=>u.email===address||u.username===username))fail('Email atau username telah digunakan.');
 const auth=await admin.auth.admin.createUser({email:address,password,email_confirm:true});
 if(auth.error||!auth.data.user)fail('Akun autentikasi gagal dibuat: '+(auth.error?.message||''));
 const profile={id:auth.data.user.id,username,email:address,fullName,phone:opt(input.phone,30),role,isActive:true,mustChangePassword:true,permissionOverrides:actor?overrides(input.permissionOverrides,actor):undefined,createdAt:now(),updatedAt:now()};
 await db.staff.add(profile);
 if(actor)await engine.writeAuditLog(actor,'CREATE_USER','staff_profiles',profile.id,'Akun '+username+' dibuat.');
 return profile;
}
async function run(admin,actor,command,args){
 const [a,b,c]=args;
 const need=p=>requirePerm(actor,p);
 if(actor.mustChangePassword&&command!=='changePassword')fail('Silakan ganti kata sandi sementara terlebih dahulu.',403);
 switch(command){
 case 'changePassword':{
  const old=txt(a,128),next=pw(b);if(old===next)fail('Gunakan kata sandi baru.');
  const anon=createClient(Deno.env.get('SUPABASE_URL'),Deno.env.get('SUPABASE_ANON_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  const valid=await anon.auth.signInWithPassword({email:actor.email,password:old});if(valid.error)fail('Kata sandi lama salah.');
  const update=await admin.auth.admin.updateUserById(actor.id,{password:next});if(update.error)fail('Kata sandi gagal diperbarui.');
  await db.staff.update(actor.id,{mustChangePassword:false,updatedAt:now()});await engine.writeAuditLog(actor,'CHANGE_PASSWORD','staff_profiles',actor.id,'Kata sandi diubah.');return;
 }
 case 'createUserTx':manageRole(actor,a.role);return publicUser(await addAccount(admin,a,a.role,actor));
 case 'updateUserRoleTx':{const target=await record('staff',a);manageRole(actor,target.role);manageRole(actor,b);if(target.id===actor.id)fail('Peran sendiri tidak dapat diubah.');return engine.updateUserRoleTx(a,b,actor);}
 case 'updateUserPermissionsTx':{const target=await record('staff',a);manageRole(actor,target.role);if(target.id===actor.id)fail('Hak sendiri tidak dapat diubah.');const next=overrides(b,actor)||{grant:[],revoke:[]};if(actor.role!=='OWNER'){for(const k of ['grant','revoke'])next[k]=[...(next[k]||[]),...(target.permissionOverrides?.[k]||[]).filter(p=>p==='cms.manage'||p.startsWith('notifications.'))];}return engine.updateUserPermissionsTx(a,next,actor);}
 case 'toggleUserActiveTx':{const t=await record('staff',a);manageRole(actor,t.role);if(typeof b!=='boolean')fail('Status tidak valid.');return engine.toggleUserActiveTx(a,b,actor);}
 case 'resetUserPasswordTx':{const t=await record('staff',a);manageRole(actor,t.role);if(t.id===actor.id)fail('Gunakan menu ganti kata sandi.');const reset=await admin.auth.admin.updateUserById(t.id,{password:pw(b)});if(reset.error)fail('Reset kata sandi gagal.');await db.staff.update(t.id,{mustChangePassword:true,updatedAt:now()});return engine.writeAuditLog(actor,'RESET_PASSWORD','staff_profiles',t.id,'Kata sandi sementara diperbarui.');}
 case 'createPlantingCycleTx':fail('Versi pencatatan penanaman lama tidak didukung. Muat ulang aplikasi.',409);break;
 case 'editNurseryTx':return engine.editNurseryTx(a,actor);
 case 'editPlantingTx':return engine.editPlantingTx(a,actor);
 case 'removeProductionTx':return engine.removeProductionTx(a,actor);
 case 'createPlantingV2Tx':{need('planting.manage');return engine.createPlantingV2Tx(a,actor);}
 case 'updateNurseryCensusTx':{need('nursery.manage');return engine.updateNurseryCensusTx(a,actor);}
 case 'postPendingHarvestStockTx':{need('inventory.manage');return engine.postPendingHarvestStockTx(a,actor);}
 case 'editHarvestTx':return engine.editHarvestTx(a,actor);
 case 'removeHarvestTx':return engine.removeHarvestTx(a,actor);
 case 'recordHarvestV2Tx':{need('harvest.record');return engine.recordHarvestV2Tx(a,actor);}
 case 'createNurseryBatchV2Tx':{need('nursery.manage');return engine.createNurseryBatchV2Tx(a,actor);}
 case 'setHarvestGradeDispositionTx':{return engine.setHarvestGradeDispositionTx(a,actor);}
 case 'recordHarvestTx':fail('Versi panen lama tidak didukung. Muat ulang aplikasi.',409);break;
 case 'createMonitoringLogTx':{
  need('monitoring.record');const v=monitoringLogSchema.parse(a),area=await record('areas',v.areaId);
  if(area.verificationStatus==='provisional'||area.isArchived)fail('Posisi meja harus diverifikasi terlebih dahulu.');
  return engine.createMonitoringLogTx({...v,employeeId:actor.id,ph:v.ph??null,ppm:v.ppm??null,ec:v.ec??null,waterTempC:v.waterTempC??null,ambientTempC:null,humidityPct:null,waterLevel:'CUKUP'},actor,false);
 }
 case 'createMonitoringLogV2Tx':{
  need('monitoring.record');const v=monitoringV2Schema.parse(a),area=await record('areas',v.areaId);
  if(area.verificationStatus==='provisional'||area.isArchived)fail('Posisi meja harus diverifikasi terlebih dahulu.');
  return engine.createMonitoringLogV2Tx(v,actor,false);
 }
 case 'createNurseryBatchTx':{
  need('nursery.manage');const crop=await record('crops',a.cropVarietyId),area=await record('areas',a.nurseryAreaId);
  if(area.areaFunction!=='nursery')fail('Pilih meja semai.');
  const seeds=int(a.seedsSown,1),ok=int(a.successfulSeedlings,0,seeds);
  return engine.createNurseryBatchTx({cropVarietyId:crop.id,nurseryAreaId:area.id,sowingDate:date(a.sowingDate),seedLot:opt(a.seedLot),seedsSown:seeds,successfulSeedlings:ok,failedSeedlings:seeds-ok,transplantedSeedlings:0,rejectedSeedlings:0,expectedTransplantDate:date(a.expectedTransplantDate),responsibleId:actor.id,notes:opt(a.notes)},actor);
 }
 case 'createPackingBatchTx': {
  need('packing.manage');const ref=a.supplierReceiptId?{supplierReceiptId:id(a.supplierReceiptId)}:{harvestRecordId:id(a.harvestRecordId)},source=await packingSource(ref),size=int(a.packSizeGrams,1),count=int(a.packCount,1),loss=int(a.lossWeightGrams);
  const prev=(await packingSiblings(ref)).reduce((s,p)=>s+p.packedWeightGrams+p.lossWeightGrams,0);
  const left=source.grams-prev,weight=size*count;if(weight+loss>left)fail('Berat kemasan melebihi sisa '+source.label+'.');
  return engine.createPackingBatchTx({...ref,cropVarietyId:source.cropVarietyId,packingDate:date(a.packingDate),availableInputGrams:left,packSizeGrams:size,packCount:count,packedWeightGrams:weight,remainingWeightGrams:left-weight-loss,lossWeightGrams:loss,responsibleId:actor.id},actor);
 }
 case 'recordSupplierReceiptTx':return receipts.recordSupplierReceiptTx(a,actor);
 case 'postSupplierReceiptStockTx':return receipts.postSupplierReceiptStockTx(a,actor);
 case 'removeSupplierReceiptTx':return receipts.removeSupplierReceiptTx(a,actor);
 case 'createTaskTx':{
  need('tasks.manage');const staff=await record('staff',a.assignedToId);
  if(!staff.isActive||!can(staff,'tasks.view'))fail('Petugas tidak aktif atau tidak memiliki akses tugas.');
  const start=date(a.startDate),due=date(a.dueDate),dueTime=a.dueTime?time(a.dueTime):undefined,reminderAt=scheduled(a.reminderAt);if(due<start)fail('Tenggat mendahului tanggal mulai.');if(reminderAt&&Date.parse(reminderAt)>Date.parse(jakartaDateTime(due,dueTime||'23:59')))fail('Pengingat tidak boleh setelah tenggat.');
  return engine.createTaskTx({title:txt(a.title,120),description:opt(a.description,1000),areaId:opt(a.areaId,120),assignedToId:staff.id,startDate:start,dueDate:due,dueTime,reminderAt,priority:en(a.priority,['RENDAH','SEDANG','TINGGI']),status:'BELUM_DIKERJAKAN',isRecurring:!!a.repeat,repeat:repeatSchema.parse(a.repeat??null)??undefined,steps:a.steps?stepsSchema.parse(a.steps):undefined},actor);
 }
 case 'taskStatus':return setTaskStatusTx(id(a),en(b,['SELESAI','BELUM_DIKERJAKAN','SEDANG_DIKERJAKAN','MENUNGGU_VERIFIKASI']),actor);
 case 'taskStep':return setTaskStepTx(id(a),int(b,0,29),args[2],actor);
 case 'createIncident':{need('incidents.view');const v=incidentSchema.parse(a);await record('areas',v.areaId);await record('staff',v.responsibleId);const key=generateId(),stamp=now();await db.incidents.add({...v,id:key,incidentCode:generateCode('TMN',await db.incidents.count()+1),detectedAt:stamp,reporterId:actor.id,status:'BARU_DILAPORKAN',createdAt:stamp,updatedAt:stamp});await db.incidentHistory.add({id:generateId(),incidentId:key,actorId:actor.id,fromStatus:null,toStatus:'BARU_DILAPORKAN',note:'Temuan baru.',createdAt:stamp});return engine.writeAuditLog(actor,'CREATE_INCIDENT','incidents',key,v.title);}
 case 'updateIncidentStatusTx':need('incidents.manage');return engine.updateIncidentStatusTx(id(a),en(b,['BARU_DILAPORKAN','DALAM_PEMERIKSAAN','DALAM_PENANGANAN','MENUNGGU_TINDAK_LANJUT','SELESAI']),opt(c)||'',actor);
 case 'recordInventoryMovementTx':{need('inventory.manage');return engine.recordInventoryMovementTx({itemId:id(a.itemId),movementDate:date(a.movementDate),type:en(a.type,['PURCHASE_RECEIPT','OPERATIONAL_USE','HARVEST_RECEIPT','SALES_DISPATCH','STOCK_ADJUSTMENT','DISPOSAL','RETURN','TRANSFER']),direction:en(a.direction,['IN','OUT']),quantity:num(a.quantity,0.000001),notes:opt(a.notes),idempotencyKey:opt(a.idempotencyKey,120)},actor);}
 case 'editTaskRowTx':return editTaskRowTx(a,actor);
 case 'correctIncidentTx':return correctIncidentTx(a,actor);
 case 'editOperationalRowTx':return editOperationalRowTx(a,actor);
 case 'removeManagedRowTx':{
  if(a?.kind==='inventory'){
   need('inventory.manage');const mapped=await admin.from('pf_cms_catalog_products').select('id').eq('data->>inventory_item_id',id(a.id)).limit(1);
   if(mapped.error)fail('Pemetaan katalog belum bisa diverifikasi. Coba kembali.',503);
   if(mapped.data?.length)fail('Barang terhubung dengan katalog website. Lepaskan pemetaan melalui Website Manager sebelum mengarsipkan.',409);
  }
  return removeManagedRowTx(a,actor);
 }
 case 'removeOperationalRowTx':return removeOperationalRowTx(a,actor);
 case 'correctMonitoringTx':return correctMonitoringTx(a,actor);
 case 'cancelSaleDraftTx':return workflow.cancelSaleDraftTx(a,actor);
 case 'archiveCustomerTx':return workflow.archiveCustomerTx(a,actor);
 case 'setInvoiceProfileTx':return workflow.setInvoiceProfileTx(a,actor);
 case 'setPaymentMappingTx':return workflow.setPaymentMappingTx(a,actor);
 case 'splitInvoiceGroupTx':return workflow.splitInvoiceGroupTx(a,actor);
 case 'groupInvoicesTx':return workflow.groupInvoicesTx(a,actor);
 case 'setTrainingPackageTx':return workflow.setTrainingPackageTx(a,actor);
 case 'saveTrainingProduceTx':return produce.saveTrainingProduceTx(a,actor);
 case 'reverseTrainingProduceTx':return produce.reverseTrainingProduceTx(a,actor);
 case 'saveBookingTx':return workflow.saveBookingTx(a,actor);
 case 'finishBookingTx':return workflow.finishBookingTx(a,actor);
 case 'updateCustomerMasterTx':return master.updateCustomerMasterTx(a,actor);
 case 'updateSupplierMasterTx':return master.updateSupplierMasterTx(a,actor);
 case 'updateInventoryMasterTx':return master.updateInventoryMasterTx(a,actor);
 case 'importBatch':{
  need('import.manage');const {kind,rows}=batchSchema.parse(a);need(formats[kind].permission);
  const table={customers:'customers',areas:'areas',inventory:'inventoryItems',cash:'cashTransactions'}[kind];
  const checked=validateBatch(kind,rows,await db[table].toArray(),kind==='cash'?await db.financialAccounts.toArray():[]);
  const bad=checked.findIndex(x=>x.error);if(bad>=0)fail('Baris '+(bad+2)+': '+checked[bad].error);
  for(const {record:r} of checked){
   if(kind==='areas')await run(admin,actor,'saveArea',[null,r]);
   else await run(admin,actor,{customers:'createCustomer',inventory:'createInventoryItem',cash:'createCashV2Tx'}[kind],[r]);
  }
  return {count:rows.length};
 }
 case 'createCustomer':{need('customers.manage');const v=customerSchema.parse(a),key=generateId();await db.customers.add({...v,id:key,customerCode:generateCode('PLG',await db.customers.count()+1),isActive:true,createdAt:now(),updatedAt:now()});return engine.writeAuditLog(actor,'CREATE_CUSTOMER','customers',key,v.name);}
 case 'createSalesOrderTx':fail('Versi penjualan lama tidak didukung. Muat ulang aplikasi.',409);break;
 case 'correctSaleDraftTx':return commerce.correctSaleDraftTx(a,actor);
 case 'correctPurchaseDraftTx':return commerce.correctPurchaseDraftTx(a,actor);
 case 'createSalesV2Tx':return commerce.createSalesV2Tx(a,actor);
 case 'dispatchSalesV2Tx':return commerce.dispatchSalesV2Tx(a,actor);
 case 'recordSalesReturnTx':return returns.recordSalesReturnTx(a,actor);
 case 'reverseSalesReturnTx':return returns.reverseSalesReturnTx(a,actor);
 case 'dispatchSalesPartialTx':return commerce.dispatchSalesPartialTx(a,actor);
 case 'recordCustomerPaymentTx':{need('receivables.manage');if(a.cashAccountId)await record('financialAccounts',a.cashAccountId);return engine.recordCustomerPaymentTx({invoiceId:id(a.invoiceId),paymentDate:date(a.paymentDate),amountIdr:int(a.amountIdr,1),method:en(a.method,['TRANSFER_BANK','TUNAI','QRIS','EWALLET']),cashAccountId:a.cashAccountId?id(a.cashAccountId):'',notes:opt(a.notes),idempotencyKey:opt(a.idempotencyKey,120)},actor);}
 case 'createPurchaseTx':fail('Versi pembelian lama tidak didukung. Muat ulang aplikasi.',409);break;
 case 'createPurchaseV2Tx':return commerce.createPurchaseV2Tx(a,actor);
 case 'receivePurchaseV2Tx':return commerce.receivePurchaseV2Tx(a,actor);
 case 'receivePurchasePartialTx':return commerce.receivePurchasePartialTx(a,actor);
 case 'payPurchaseV2Tx':return commerce.payPurchaseV2Tx(a,actor);
 case 'reversePurchasePaymentTx':return commerce.reversePurchasePaymentTx(a,actor);
 case 'reverseReimbursementTx':return commerce.reverseReimbursementTx(a,actor);
 case 'reimbursePurchaseV2Tx':return commerce.reimbursePurchaseV2Tx(a,actor);
 case 'createCash':fail('Versi pencatatan kas lama tidak didukung. Muat ulang aplikasi.',409);break;
 case 'createCashV2Tx':return commerce.createCashV2Tx(a,actor);
 case 'reverseCashTransactionTx':need('finance.manage');return engine.reverseCashTransactionTx(id(a),txt(b),actor);
 case 'reverseCustomerPaymentTx':return engine.reverseCustomerPaymentTx(id(a),txt(b),actor);
 case 'updateAreaVerificationTx':{
  need('areas.manage');const area=await record('areas',a),cap=b.capacityHoles===undefined?area.capacityHoles:b.capacityHoles===null?null:int(b.capacityHoles);
  if(cap!==null&&cap<area.occupiedHoles)fail('Kapasitas lebih kecil dari lubang terisi.');
  if(b.code&&(await db.areas.toArray()).some(x=>x.id!==a&&x.code===b.code.trim().toUpperCase()))fail('Kode meja sudah ada.');
  return engine.updateAreaVerificationTx(a,{code:opt(b.code,30),name:opt(b.name,120),areaFunction:b.areaFunction?en(b.areaFunction,['production','nursery','display','support']):undefined,capacityHoles:cap,verificationStatus:en(b.verificationStatus,['verified','unverified','provisional']),notes:opt(b.notes)},actor);
 }
 case 'saveArea':{
  need('areas.manage');const code=txt(b.code,30).toUpperCase(),name=opt(b.name,120)||'Meja '+code,cap=b.capacityHoles===null?null:int(b.capacityHoles),type=en(b.installationType,['NFT','DFT','FLOATING_RAFT','WICK','NURSERY','OTHER']),verificationStatus=en(b.verificationStatus,['verified','unverified','provisional']);
  const current=a?await record('areas',a):null;if(current&&b.expectedUpdatedAt!==undefined&&b.expectedUpdatedAt!==current.updatedAt)fail('Data telah berubah. Muat ulang.',409);if(current&&cap!==null&&cap<current.occupiedHoles)fail('Kapasitas lebih kecil dari lubang terisi.');
  if((await db.areas.toArray()).some(r=>r.id!==a&&r.code===code))fail('Kode area sudah digunakan.');
  const key=current?.id||generateId(),up={code,name,zone:txt(b.zone,20),installationType:type,capacityHoles:cap,verificationStatus,notes:opt(b.notes),updatedAt:now()};
  if(current)await db.areas.update(key,up);else await db.areas.add({...up,id:key,areaFunction:type==='NURSERY'?'nursery':'production',occupiedHoles:0,operationalStatus:verificationStatus==='verified'?'empty':'unverified',mapX:80,mapY:80,mapW:54,mapH:42,isArchived:false,createdAt:now()});return engine.writeAuditLog(actor,'SAVE_AREA','areas',key,code);
 }
 case 'saveCrop':{need('crops.manage');const key=a?id(a):generateId(),v={cropName:txt(b.cropName,100),varietyName:txt(b.varietyName,120),category:txt(b.category,80),nurseryDays:b.nurseryDays==null?null:int(b.nurseryDays,1,365),harvestDays:b.harvestDays==null?null:int(b.harvestDays,1,365),targetWeightGrams:b.targetWeightGrams==null?null:int(b.targetWeightGrams,1),expectedSurvivalPct:b.expectedSurvivalPct==null?null:num(b.expectedSurvivalPct,0,100),expectedLossPct:b.expectedLossPct==null?null:num(b.expectedLossPct,0,100),verificationStatus:en(b.verificationStatus,['verified','unverified','provisional']),updatedAt:now()},limits=cropLimitsSchema.parse(b.limits??{});Object.assign(v,limits);
  if(a){const old=await record('crops',a);if(b.expectedUpdatedAt!==undefined&&b.expectedUpdatedAt!==old.updatedAt)fail('Data telah berubah. Muat ulang.',409);await db.crops.update(a,v);}else await db.crops.add({phMin:null,phMax:null,ppmMin:null,ppmMax:null,...v,id:key,harvestAgeBasis:'transplant',plantsPerHole:1,ecMin:null,ecMax:null,waterTempMin:null,waterTempMax:null,harvestMethod:'single',isActive:true,createdAt:now()});return engine.writeAuditLog(actor,'SAVE_CROP','crops',key,v.varietyName);}
 case 'createSupplier':{need('purchasing.manage');const key=generateId();await db.suppliers.add({id:key,name:txt(a.name,120),contactPerson:opt(a.contactPerson,120),phone:opt(a.phone,30),address:opt(a.address),isActive:true,createdAt:now(),updatedAt:now()});return engine.writeAuditLog(actor,'CREATE_SUPPLIER','suppliers',key,'Pemasok ditambahkan.');}
 case 'createInventoryItem':{need('inventory.manage');const sku=txt(a.sku,40).toUpperCase();if((await db.inventoryItems.toArray()).some(i=>i.sku===sku))fail('SKU sudah digunakan.');const key=generateId();await db.inventoryItems.add({id:key,sku,name:txt(a.name,120),category:en(a.category,['BENIH','NUTRISI_A','NUTRISI_B','ROCKWOOL','NET_POT','KEMASAN','KEBERSIHAN','POMPA','SUKU_CADANG','PERALATAN','BAHAN_PERAWATAN','HASIL_PANEN']),unit:en(a.unit,['gram','kg','ml','liter','pcs','pack','lembar','botol','roll','slab']),openingBalance:0,currentStock:0,minStock:num(a.minStock||0),storageLocation:opt(a.storageLocation,120),expiryDate:a.expiryDate?date(a.expiryDate):undefined,purchasePriceIdr:0,isActive:true,createdAt:now(),updatedAt:now()});return engine.writeAuditLog(actor,'CREATE_INVENTORY','inventory_items',key,sku);}
 case 'createNotificationDirectiveTx':{need('notifications.create');if(a.targetUserId){const target=await record('staff',a.targetUserId);if(!target.isActive||!can(target,'notifications.view'))fail('Penerima tidak aktif atau tidak memiliki izin melihat pemberitahuan.');}return engine.createNotificationDirectiveTx({title:txt(a.title,120),message:txt(a.message,1000),priority:en(a.priority,['RENDAH','SEDANG','TINGGI']),targetUserId:opt(a.targetUserId,120),targetRole:a.targetRole?en(a.targetRole,[...roles,'ALL']):'ALL',scheduledAt:scheduled(a.scheduledAt),linkPath:typeof a.linkPath==='string'&&/^\/[a-z-]+$/.test(a.linkPath)?a.linkPath:'/notifikasi'},actor);}
 case 'notificationRead':{const n=await record('notifications',a);if(!targeted(n,actor,await db.staff.toArray())||isScheduled(n))fail('Akses ditolak.',403);await db.notifications.update(n.id,{readByUserIds:[...new Set([...(n.readByUserIds||[]),actor.id])]});return;}
 case 'cancelNotification':{const n=await record('notifications',a);if(!isDirective(n)||!isScheduled(n)||!(actor.role==='OWNER'||(n.senderId===actor.id&&can(actor,'notifications.create'))))fail('Tidak dapat membatalkan arahan ini.',403);await db.notifications.update(n.id,{cancelledAt:now()});await engine.writeAuditLog(actor,'CANCEL_DIRECTIVE','notifications',n.id,'Membatalkan pengiriman terjadwal.');return;}
 case 'rescheduleNotification':{const n=await record('notifications',a);if(!isDirective(n)||!isScheduled(n)||!(actor.role==='OWNER'||(n.senderId===actor.id&&can(actor,'notifications.create'))))fail('Tidak dapat menjadwal ulang arahan ini.',403);const at=scheduled(b);if(!at)fail('Waktu jadwal wajib diisi.');await db.notifications.update(n.id,{scheduledAt:at});await engine.writeAuditLog(actor,'RESCHEDULE_DIRECTIVE','notifications',n.id,'Mengubah waktu pengiriman.');return;}
 case 'saveFinancialAccount':return saveFinancialAccount(a,actor);
 case 'saveWorktableRow':{
  const p=parseWorkrow(a);need(worktableDefinition(p.group).write);
  const cfg=await db.settings.toCollection().first();if(!cfg)fail('Pengaturan belum tersedia.');
  checkWorkrow(cfg.worktables||{},p,{id:actor.id,isOwner:actor.role==='OWNER',can:x=>can(actor,x)},getJakartaToday());
  if(p.group==='subscriptions'&&!p.archive){if(p.values.weekday>7)fail('Hari kirim tidak valid.');await record('salesOrders',p.values.orderId);}
  const stamp=now(),next=updateWorktable(cfg.worktables||{},p,stamp);
  await db.transaction('rw',db.settings,db.auditLogs,async()=>{
   await db.settings.update(cfg.id,{worktables:next,updatedAt:stamp});
   await engine.writeAuditLog(actor,p.archive?'ARCHIVE_WORKROW':p.expectedUpdatedAt?'UPDATE_WORKROW':'CREATE_WORKROW','worktable:'+p.group,p.id,'Catatan pendukung; tidak mengubah ledger atau stok.');
  });
  return;
 }
 case 'setPageGuide':{if(actor.role!=='OWNER')fail('Hanya Owner dapat mengubah panduan.',403);const cfg=await db.settings.toCollection().first();if(!cfg)fail('Pengaturan belum tersedia.');const key=txt(a.pageKey,80);if(!/^[a-z0-9_-]+$/i.test(key)||['__proto__','constructor','prototype'].includes(key))fail('Kunci panduan tidak valid.');if(!Array.isArray(a.fieldTips)||a.fieldTips.length>30)fail('Panduan terlalu panjang.');const guide={pageKey:key,title:txt(a.title,120),summary:opt(a.summary,2000)||'',fieldTips:a.fieldTips.map(v=>txt(v,500)),updatedAt:now()};await db.settings.update(cfg.id,{pageGuides:{...(cfg.pageGuides||{}),[key]:guide},updatedAt:now()});return;}
 case 'setReminderLead':{if(actor.role!=='OWNER')fail('Hanya Owner yang dapat mengatur pengingat default.',403);const config=await db.settings.toCollection().first();if(!config)fail('Pengaturan belum tersedia.');await db.settings.update(config.id,{reminderLeadMinutes:a===null?null:int(a,0,525600),updatedAt:now()});return;}
 case 'saveAgenda':{need('dashboard.view');const category=en(a.category,['KEBUN','PERSONAL','PANEN','PENGIRIMAN']);if(category!=='PERSONAL')need('agenda.manage');const r={id:generateId(),title:txt(a.title,120),date:date(a.date),time:a.time?time(a.time):undefined,category,notes:opt(a.notes,1000),creatorId:actor.id,reminderAt:scheduled(a.reminderAt)};if(r.reminderAt&&Date.parse(r.reminderAt)>Date.parse(jakartaDateTime(r.date,r.time||'23:59')))fail('Pengingat harus sebelum atau saat agenda.');await db.agendaEvents.add(r);if(r.reminderAt)await db.notifications.add({id:'agenda-'+r.id,type:'ANNOUNCEMENT',category:'SYSTEM',title:'Pengingat agenda: '+r.title,message:r.date+' '+(r.time||'')+' WIB',targetUserId:r.category==='PERSONAL'?actor.id:undefined,targetRole:r.category==='PERSONAL'?undefined:'ALL',privateToUser:r.category==='PERSONAL',agendaId:r.id,linkPath:'/',scheduledAt:r.reminderAt,isRead:false,readByUserIds:[],dedupKey:'agenda-'+r.id,createdAt:now()});return r;}
 case 'cancelAgenda':{const r=await record('agendaEvents',a);if(r.source||!(r.category==='PERSONAL'?r.creatorId===actor.id:can(actor,'agenda.manage')))fail('Akses ditolak.',403);await db.agendaEvents.update(r.id,{cancelledAt:now()});const n=await db.notifications.get('agenda-'+r.id);if(n)await db.notifications.update(n.id,{cancelledAt:now()});return;}
 case 'saveTraining':{need('training.manage');const existing=a.id?await db.trainingEvents.get(id(a.id)):null;if(a.id&&!existing)fail('Data pelatihan tidak ditemukan.');if(existing?.updatedAt&&a.expectedUpdatedAt!==existing.updatedAt)fail('Data telah berubah. Muat ulang sebelum menyimpan.',409);if(existing?.produceSales?.length&&existing.eventDate!==a.eventDate)fail('Tanggal pelatihan terkait penjualan tidak dapat diubah.',409);if(existing?.booking)fail('Gunakan editor booking pelatihan.',409);const key=existing?.id||generateId(),historical=existing?.historicalReference;const r={produceSales:existing?.produceSales,id:key,title:txt(a.title,120),packageName:opt(a.packageName,120),syllabus:opt(a.syllabus,2000),eventDate:date(a.eventDate),participants:int(a.participants,0,100000),revenueIdr:historical?0:int(a.revenueIdr),expenseIdr:historical?0:int(a.expenseIdr),teamFeeIdr:historical?0:int(a.teamFeeIdr||0),marketingBudgetIdr:historical?0:int(a.marketingBudgetIdr||0),primarySharePct:historical?0:num(a.primarySharePct,0,100),updatedAt:now(),...(historical?{historicalReference:historical}:{})};await db.trainingEvents.put(r);if(!historical)await db.agendaEvents.put({id:'training-'+key,title:r.title,date:r.eventDate,category:'PELATIHAN',source:'training',creatorId:actor.id,linkPath:'/pelatihan'});await engine.writeAuditLog(actor,'SAVE_TRAINING','trainingEvents',key,r.title);return r;}
 case 'archiveTraining':{need('training.manage');const ev=await record('trainingEvents',a);if(ev.produceSales?.some(s=>!s.reversedAt))fail('Balikkan penjualan sayur terlebih dahulu.',409);if(ev.booking)fail('Gunakan pembatalan booking.',409);await db.trainingEvents.update(a,{archivedAt:now()});await db.agendaEvents.update('training-'+a,{cancelledAt:now()});await engine.writeAuditLog(actor,'ARCHIVE_TRAINING','trainingEvents',a,'Arsip program pelatihan.');return;}
 default:fail('Perintah tidak dikenal.',400);
 }
}
let queue=Promise.resolve();
async function handle(req){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
 if(req.method==='GET' && new URL(req.url).searchParams.has('media')){
  const base=Deno.env.get('SUPABASE_URL');
  const client=createClient(base,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  return serveImage(client,base,new URL(req.url).searchParams.get('media')).catch(()=>new Response(null,{status:503}));
 }
 if(req.method!=='POST')return reply({error:'Metode tidak diizinkan.'},405);
 try{
  const body=await readCommandEnvelope(req),command=txt(body.command,80),args=body.args;
  const admin=createClient(Deno.env.get('SUPABASE_URL'),Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  let identity=null;
  if(command!=='bootstrap'){
   const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)fail('Sesi tidak valid.',401);
   const result=await admin.auth.getUser(token);if(result.error||!result.data.user)fail('Sesi tidak valid.',401);identity=result.data.user;
  }
  const row=await admin.from('pf_runtime_state').select('version,payload,bootstrap_hash').eq('id',1).single();if(row.error)fail('Database belum siap.',503);
  const ver=row.data.version,state=row.data.payload;
  await hydrate(state);
  const save=async(next,bootstrapHash=row.data.bootstrap_hash)=>{
   if(JSON.stringify(next).length>6000000)fail('Batas data pilot tercapai. Hubungi administrator untuk pengarsipan.',507);
   const result=await admin.from('pf_runtime_state').update({payload:{...state,...next},version:ver+1,bootstrap_hash:bootstrapHash,updated_at:now()}).eq('id',1).eq('version',ver).select('version').maybeSingle();
   if(result.error)fail('Gagal menyimpan perubahan.',503);
   if(!result.data)fail('Data telah berubah. Perbarui halaman dan coba kembali.',409);
   return ver+1;
  };
  if(command==='bootstrap'){
   if(!row.data.bootstrap_hash||await db.staff.count())fail('Konfigurasi awal sudah ditutup.',403);
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(txt(args[0],256))))).map(x=>x.toString(16).padStart(2,'0')).join('');
   if(hash!==row.data.bootstrap_hash)fail('Kode konfigurasi tidak valid.',403);
   await hydrate(seed());const created=[];
   try{
    for(const input of args[1]){const role=en(input.role,['OWNER','MANAGER']);created.push(await addAccount(admin,input,role,null));}
    if(!created.some(u=>u.role==='OWNER'))fail('Owner wajib dibuat.');
    await save(await serialize(),null);
   }catch(e){for(const profile of created)await admin.auth.admin.deleteUser(profile.id);throw e;}
   return reply({created:created.map(u=>publicUser(u)),version:ver+1});
  }
  const actor=await db.staff.get(identity.id);if(!actor?.isActive)fail('Akun tidak memiliki akses ke PagiFarm.',403);
  const minimum=Deno.env.get('PF_MIN_CLIENT_VERSION');
  if(!clientVersionAllowed(command,body.clientVersion,minimum))fail('Versi aplikasi sudah tidak didukung. Simpan draf, tutup seluruh jendela PagiFarm OS, lalu buka kembali untuk memperbarui.',426);
  if(command==='cmsPrepareImage'){
   if(actor.mustChangePassword)fail('Ganti kata sandi sementara terlebih dahulu.',403);
   requirePerm(actor,'cms.manage');
   const type=en(args[0],['image/jpeg','image/png','image/webp']);int(args[1],1,5242880);
   if(args[2]!==true)fail('Konfirmasi izin media publik.',400);
   const path='public-images/'+generateId()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[type];
   const result=await admin.storage.from('pf-website-media').createSignedUploadUrl(path,{upsert:false});
   if(result.error)fail('Storage media belum tersedia.',503);
   return reply({user:publicUser(actor),version:ver,result:{path,token:result.data.token,url:mediaBase(Deno.env.get('SUPABASE_URL'))+path.split('/').pop()},data:body.version===ver?undefined:await filterSnapshot(state,actor)});
  }
  if(['cmsRead','cmsMutate','cmsPublish','cmsHistory'].includes(command)){
   if(actor.mustChangePassword)fail('Ganti kata sandi sementara terlebih dahulu.',403);
   requirePerm(actor,'cms.manage');
   if((command==='cmsPublish'||command==='cmsHistory')&&actor.role!=='OWNER')fail('Hanya Owner dapat menerbitkan website.',403);
   let rpc='pf_cms_read',params={p_actor:actor.id};
   if(command==='cmsMutate'){
    const v=parseCmsMutation(args[0],args[1],args[2]);
    if(v.data===null&&v.group.startsWith('catalog_'))fail('Arsipkan produk atau program untuk mempertahankan riwayat.',400);
    rpc='pf_cms_mutate';params={...params,p_expected:int(args[3],0,2147483646),p_group:v.group,p_id:v.id,p_data:v.data};
   }
   if(command==='cmsPublish'){rpc='pf_cms_publish';params={...params,p_expected:int(args[0],0,2147483646)};}
   if(command==='cmsHistory'){rpc='pf_cms_history';params={...params,p_limit:50};}
   const result=await admin.rpc(rpc,params);
   if(result.error){const err=cmsRpcError(result.error);fail(err.message,err.status);}
   await previews(admin,Deno.env.get('SUPABASE_URL'),result.data).catch(()=>undefined);
   return reply({user:publicUser(actor),version:ver,result:result.data,data:body.version===ver?undefined:await filterSnapshot(state,actor)});
  }
  // Historical workbook archives are no longer part of the application. Keep legacy
  // clients working during PWA rollout, but return no imported records.
  if(['moduleHistory','excelArchiveCatalog','excelArchiveRows'].includes(command)){
   if(actor.role!=='OWNER'||actor.mustChangePassword)fail('Akses ditolak.',403);
   return reply({user:publicUser(actor),version:ver,result:command==='excelArchiveRows'?{total:0,rows:[]}:[],data:body.version===ver?undefined:await filterSnapshot(state,actor)});
  }
  if(command==='snapshot'){
   const snapshotAt=now(),last=typeof body.snapshotAt==='string'?Date.parse(body.snapshotAt):NaN;
   const clockChanged=!Number.isFinite(last)||(state.notifications||[]).some(n=>n.scheduledAt&&Date.parse(n.scheduledAt)>last&&Date.parse(n.scheduledAt)<=Date.parse(snapshotAt));
   return reply({user:publicUser(actor),version:ver,snapshotAt,data:body.version===ver&&!clockChanged?undefined:await filterSnapshot(state,actor)});
  }
  if(mayRunConcurrently(command,args)){
   // Bila orang lain menyimpan di sela-sela, seluruh perintah diulang di atas data terbaru, bukan ditimpa.
   let base=ver,current=state,by=actor;
   for(let attempt=1;;attempt++){
    const result=await run(admin,by,command,args),next=withPrices(current,await serialize(),by);
    if(JSON.stringify(next).length>6000000)fail('Batas data pilot tercapai. Hubungi administrator untuk pengarsipan.',507);
    const saved=await admin.from('pf_runtime_state').update({payload:{...current,...next},version:base+1,updated_at:now()}).eq('id',1).eq('version',base).select('version').maybeSingle();
    if(saved.error)fail('Gagal menyimpan perubahan.',503);
    if(saved.data){const updated=await db.staff.get(by.id);return reply({user:publicUser(updated),version:base+1,snapshotAt:now(),result,data:await filterSnapshot(next,updated)});}
    if(attempt>=SAVE_ATTEMPTS)fail('Banyak yang menyimpan bersamaan. Coba simpan lagi.',409);
    await new Promise(done=>setTimeout(done,40*attempt+Math.random()*80));
    const fresh=await admin.from('pf_runtime_state').select('version,payload').eq('id',1).single();if(fresh.error)fail('Database belum siap.',503);
    base=fresh.data.version;current=fresh.data.payload;await hydrate(current);
    by=await db.staff.get(identity.id);if(!by?.isActive)fail('Akun tidak memiliki akses ke PagiFarm.',403);
   }
  }
  if(body.version!==ver)fail('Data telah berubah. Perbarui halaman dan coba kembali.',409);
  const result=await run(admin,actor,command,args);
  const next=withPrices(state,await serialize(),actor);
  try{await save(next);}catch(e){if(command==='createUserTx'&&result?.id)await admin.auth.admin.deleteUser(result.id);throw e;}
  const updated=await db.staff.get(actor.id);
  return reply({user:publicUser(updated),version:ver+1,snapshotAt:now(),result,data:await filterSnapshot(next,updated)});
 }catch(e){return reply({error:e?.name==='ZodError'?(e.issues[0]?.message||'Input tidak valid.'):e.status?e.message:(e?.message||'Permintaan gagal.')},e.status||400);}
}
Deno.serve(req=>{const result=queue.then(()=>handle(req));queue=result.then(()=>undefined,()=>undefined);return result;});
