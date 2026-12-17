// Authoritative PagiFarm pilot API. In-memory transaction engine backed by a
// versioned PostgreSQL record. No browser-supplied actor, state or password hash.
import { createClient } from 'npm:@supabase/supabase-js@2.98.0';
import { db } from '../src/repositories/local/db.ts';
import * as engine from '../src/repositories/local/engine.ts';
import { BOGOR_BED_COORDS } from '../src/domain/farmLayout.ts';
import { hasPermission, ALL_PERMISSIONS } from '../src/domain/policies.ts';
import { generateId, generateCode } from '../src/utils/id.ts';
import { generateDemoDataset } from '../src/data/demo/seed.ts';
import { plantingCycleSchema, harvestRecordSchema, monitoringLogSchema, incidentSchema, cashTransactionSchema, customerSchema } from '../src/domain/validation.ts';
import { z } from 'zod';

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
const date=v=>z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d).parse(v);
const id=v=>txt(v,120);
const record=async(table,key)=>{const r=await db[table].get(id(key));if(!r)fail('Data referensi tidak ditemukan.');return r;};
const publicUser=(u,full=true)=>{const {passwordSalt,passwordHash, ...safe}=u;return full?safe:{id:safe.id,fullName:safe.fullName,role:safe.role,isActive:safe.isActive,createdAt:safe.createdAt,updatedAt:safe.updatedAt};};
const tableNames=db.tables.map(t=>t.name).filter(n=>!['syncQueue','authSessions','loginAttempts'].includes(n));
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
 const rules={areas:op,crops:op||can(u,'sales.manage'),nurseryBatches:can(u,'nursery.manage')||can(u,'planting.view'),plantingCycles:op,harvestRecords:op,monitoringLogs:can(u,'map.view')||can(u,'monitoring.record')||can(u,'reports.view'),incidents:can(u,'incidents.view'),incidentHistory:can(u,'incidents.view'),tasks:can(u,'tasks.view'),inventoryItems:can(u,'inventory.view')||can(u,'purchasing.manage'),inventoryMovements:can(u,'inventory.view'),suppliers:can(u,'purchasing.manage'),purchases:can(u,'purchasing.manage'),packingBatches:can(u,'packing.manage')||can(u,'reports.view'),customers:can(u,'customers.view')||can(u,'sales.manage')||can(u,'receivables.view'),salesOrders:can(u,'sales.view')||can(u,'receivables.view'),invoices:can(u,'receivables.view')||can(u,'sales.view'),payments:can(u,'receivables.view'),financialAccounts:can(u,'finance.view')||can(u,'receivables.manage'),cashTransactions:can(u,'finance.view'),auditLogs:can(u,'audit.view'),settings:true,staff:true,notifications:true};
 return !!rules[name];
};
function targeted(n,u){return n.senderId===u.id||n.targetUserId===u.id||(!n.targetUserId&&(!n.targetRole||n.targetRole==='ALL'||n.targetRole===u.role));}
async function filterSnapshot(state,u) {
 const result={};
 for(const name of tableNames){
  if(u.mustChangePassword&&name!=='staff')continue;
  if(!visible(u,name))continue;
  let rows=state[name]||[];
  if(name==='staff')rows=rows.map(r=>publicUser(r,r.id===u.id||can(u,'users.manage')));
  if(name==='tasks'&&!can(u,'tasks.manage'))rows=rows.filter(t=>t.assignedToId===u.id);
  if(name==='notifications')rows=rows.filter(t=>targeted(t,u));
  if(name==='inventoryItems'&&!can(u,'purchasing.manage')&&!can(u,'finance.view'))rows=rows.map(({purchasePriceIdr,...i})=>({...i,purchasePriceIdr:0}));
  if(name==='financialAccounts'&&!can(u,'finance.view'))rows=rows.map(a=>({...a,openingBalanceIdr:0}));
  result[name]=rows;
 }
 return result;
}
function overrides(v,actor){
 if(v==null)return undefined;
 const result={grant:[],revoke:[]};
 for(const k of ['grant','revoke'])if(v[k]!=null){if(!Array.isArray(v[k]))fail('Hak akses tidak valid.');result[k]=[...new Set(v[k])];for(const p of result[k]){en(p,ALL_PERMISSIONS);if(actor.role!=='OWNER'&&(p==='users.manage'||!can(actor,p)))fail('Tidak dapat mendelegasikan hak tersebut.',403);}}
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
 case 'updateUserPermissionsTx':{const target=await record('staff',a);manageRole(actor,target.role);if(target.id===actor.id)fail('Hak sendiri tidak dapat diubah.');return engine.updateUserPermissionsTx(a,overrides(b,actor),actor);}
 case 'toggleUserActiveTx':{const t=await record('staff',a);manageRole(actor,t.role);if(typeof b!=='boolean')fail('Status tidak valid.');return engine.toggleUserActiveTx(a,b,actor);}
 case 'resetUserPasswordTx':{const t=await record('staff',a);manageRole(actor,t.role);if(t.id===actor.id)fail('Gunakan menu ganti kata sandi.');const reset=await admin.auth.admin.updateUserById(t.id,{password:pw(b)});if(reset.error)fail('Reset kata sandi gagal.');await db.staff.update(t.id,{mustChangePassword:true,updatedAt:now()});return engine.writeAuditLog(actor,'RESET_PASSWORD','staff_profiles',t.id,'Kata sandi sementara diperbarui.');}
 case 'createPlantingCycleTx': {
  need('planting.manage');const v=plantingCycleSchema.parse({...a,transplantDate:a.transplantDate||''});
  const area=await record('areas',v.areaId),crop=await record('crops',v.cropVarietyId);await record('staff',v.responsibleId);
  if(area.verificationStatus!=='verified'||area.areaFunction!=='production'||area.isArchived||area.capacityHoles===null)fail('Verifikasi meja produksi terlebih dahulu.');
  if(!crop.isActive||v.transplantedPlants>v.occupiedHoles*crop.plantsPerHole)fail('Alokasi tanaman tidak valid.');
  return engine.createPlantingCycleTx({...v,transplantDate:v.transplantDate||null},actor);
 }
 case 'recordHarvestTx':{
  need('harvest.record');const v=harvestRecordSchema.parse(a),cycle=await record('plantingCycles',v.plantingCycleId);
  if(cycle.isArchived||['SELESAI','GAGAL'].includes(cycle.status))fail('Siklus sudah ditutup.');
  const prev=(await db.harvestRecords.toArray()).filter(h=>h.plantingCycleId===cycle.id).reduce((s,h)=>s+h.harvestedPlants,0);
  if(cycle.harvestMethod!=='repeated_cutting'&&v.harvestedPlants>cycle.transplantedPlants-cycle.confirmedMortality-prev)fail('Jumlah panen melebihi tanaman tersedia.');
  return engine.recordHarvestTx({...v,closeCycle:a.closeCycle===true},actor);
 }
 case 'createMonitoringLogTx':{
  need('monitoring.record');const v=monitoringLogSchema.parse(a),area=await record('areas',v.areaId);
  if(area.verificationStatus==='provisional'||area.isArchived)fail('Posisi meja harus diverifikasi terlebih dahulu.');
  return engine.createMonitoringLogTx({...v,employeeId:actor.id,ph:v.ph??null,ppm:v.ppm??null,ec:v.ec??null,waterTempC:v.waterTempC??null,ambientTempC:null,humidityPct:null,waterLevel:'CUKUP'},actor,false);
 }
 case 'createNurseryBatchTx':{
  need('nursery.manage');const crop=await record('crops',a.cropVarietyId),area=await record('areas',a.nurseryAreaId);
  if(area.areaFunction!=='nursery')fail('Pilih meja semai.');
  const seeds=int(a.seedsSown,1),ok=int(a.successfulSeedlings,0,seeds);
  return engine.createNurseryBatchTx({cropVarietyId:crop.id,nurseryAreaId:area.id,sowingDate:date(a.sowingDate),seedLot:opt(a.seedLot),seedsSown:seeds,successfulSeedlings:ok,failedSeedlings:seeds-ok,transplantedSeedlings:0,rejectedSeedlings:0,expectedTransplantDate:date(a.expectedTransplantDate),responsibleId:actor.id,notes:opt(a.notes)},actor);
 }
 case 'createPackingBatchTx': {
  need('packing.manage');const h=await record('harvestRecords',a.harvestRecordId),size=int(a.packSizeGrams,1),count=int(a.packCount,1),loss=int(a.lossWeightGrams);
  const prev=(await db.packingBatches.toArray()).filter(p=>p.harvestRecordId===h.id).reduce((s,p)=>s+p.packedWeightGrams+p.lossWeightGrams,0);
  const left=h.saleableWeightGrams-prev,weight=size*count;if(weight+loss>left)fail('Berat kemasan melebihi sisa panen.');
  return engine.createPackingBatchTx({harvestRecordId:h.id,cropVarietyId:h.cropVarietyId,packingDate:date(a.packingDate),availableInputGrams:left,packSizeGrams:size,packCount:count,packedWeightGrams:weight,remainingWeightGrams:left-weight-loss,lossWeightGrams:loss,responsibleId:actor.id},actor);
 }
 case 'createTaskTx':{
  need('tasks.manage');const staff=await record('staff',a.assignedToId);
  if(!staff.isActive)fail('Petugas tidak aktif.');
  const start=date(a.startDate),due=date(a.dueDate);if(due<start)fail('Tenggat mendahului tanggal mulai.');
  return engine.createTaskTx({title:txt(a.title,120),description:opt(a.description,1000),areaId:opt(a.areaId,120),assignedToId:staff.id,startDate:start,dueDate:due,priority:en(a.priority,['RENDAH','SEDANG','TINGGI']),status:'BELUM_DIKERJAKAN',isRecurring:a.isRecurring===true,recurrenceKey:opt(a.recurrenceKey,120)},actor);
 }
 case 'taskStatus':{need('tasks.view');const task=await record('tasks',a);if(task.assignedToId!==actor.id&&!can(actor,'tasks.manage'))fail('Tugas milik pegawai lain.',403);const status=en(b,['SELESAI','BELUM_DIKERJAKAN','SEDANG_DIKERJAKAN','MENUNGGU_VERIFIKASI']);await db.tasks.update(a,{status,completedAt:status==='SELESAI'?now():null,updatedAt:now()});return engine.writeAuditLog(actor,'TASK_STATUS','tasks',a,status);}
 case 'createIncident':{need('incidents.view');const v=incidentSchema.parse(a);await record('areas',v.areaId);await record('staff',v.responsibleId);const key=generateId(),stamp=now();await db.incidents.add({...v,id:key,incidentCode:generateCode('TMN',await db.incidents.count()+1),detectedAt:stamp,reporterId:actor.id,status:'BARU_DILAPORKAN',createdAt:stamp,updatedAt:stamp});await db.incidentHistory.add({id:generateId(),incidentId:key,actorId:actor.id,fromStatus:null,toStatus:'BARU_DILAPORKAN',note:'Temuan baru.',createdAt:stamp});return engine.writeAuditLog(actor,'CREATE_INCIDENT','incidents',key,v.title);}
 case 'updateIncidentStatusTx':need('incidents.manage');return engine.updateIncidentStatusTx(id(a),en(b,['BARU_DILAPORKAN','DALAM_PEMERIKSAAN','DALAM_PENANGANAN','MENUNGGU_TINDAK_LANJUT','SELESAI']),opt(c)||'',actor);
 case 'recordInventoryMovementTx':{need('inventory.manage');return engine.recordInventoryMovementTx({itemId:id(a.itemId),movementDate:date(a.movementDate),type:en(a.type,['PURCHASE_RECEIPT','OPERATIONAL_USE','HARVEST_RECEIPT','SALES_DISPATCH','STOCK_ADJUSTMENT','DISPOSAL','RETURN','TRANSFER']),direction:en(a.direction,['IN','OUT']),quantity:num(a.quantity,0.000001),notes:opt(a.notes),idempotencyKey:opt(a.idempotencyKey,120)},actor);}
 case 'createCustomer':{need('customers.manage');const v=customerSchema.parse(a),key=generateId();await db.customers.add({...v,id:key,customerCode:generateCode('PLG',await db.customers.count()+1),isActive:true,createdAt:now(),updatedAt:now()});return engine.writeAuditLog(actor,'CREATE_CUSTOMER','customers',key,v.name);}
 case 'createSalesOrderTx':{
  need('sales.manage');const customer=await record('customers',a.customerId);
  if(!Array.isArray(a.items)||!a.items.length||a.items.length>100)fail('Barang pesanan tidak valid.');
  const items=[];for(const item of a.items){const crop=await record('crops',item.cropVarietyId),qty=num(item.quantityKg,0.001),price=int(item.unitPriceIdr,1);items.push({cropVarietyId:crop.id,productName:crop.varietyName,quantityKg:qty,unitPriceIdr:price,subtotalIdr:int(Math.round(qty*price),1)});}
  return engine.createSalesOrderTx({customerId:customer.id,orderDate:date(a.orderDate),deliveryDate:date(a.deliveryDate),items,discountIdr:int(a.discountIdr),deliveryFeeIdr:int(a.deliveryFeeIdr),paymentTermsDays:customer.paymentTermsDays,notes:opt(a.notes)},actor);
 }
 case 'recordCustomerPaymentTx':{need('receivables.manage');await record('financialAccounts',a.cashAccountId);return engine.recordCustomerPaymentTx({invoiceId:id(a.invoiceId),paymentDate:date(a.paymentDate),amountIdr:int(a.amountIdr,1),method:en(a.method,['TRANSFER_BANK','TUNAI','QRIS','EWALLET']),cashAccountId:id(a.cashAccountId),notes:opt(a.notes),idempotencyKey:opt(a.idempotencyKey,120)},actor);}
 case 'createPurchaseTx': {
  need('purchasing.manage');await record('suppliers',a.supplierId);if(!Array.isArray(a.items)||!a.items.length||a.items.length>100)fail('Barang tidak valid.');
  const items=[];for(const line of a.items){const item=await record('inventoryItems',line.inventoryItemId),quantity=num(line.quantity,0.000001),unitPriceIdr=int(line.unitPriceIdr,1);items.push({inventoryItemId:item.id,itemName:item.name,unit:item.unit,quantity,unitPriceIdr,subtotalIdr:int(Math.round(quantity*unitPriceIdr),1)});}
  const discount=int(a.discountIdr),fee=int(a.additionalCostIdr),totalIdr=items.reduce((s,i)=>s+i.subtotalIdr,0)-discount+fee;int(totalIdr,1);
  return engine.createPurchaseTx({supplierId:a.supplierId,purchaseDate:date(a.purchaseDate),receivedDate:date(a.receivedDate),items,discountIdr:discount,additionalCostIdr:fee,totalIdr,paymentStatus:'BELUM_DIBAYAR',paidAmountIdr:0,inventoryReceived:true},actor);
 }
 case 'createCash':{
  need('finance.manage');const v=cashTransactionSchema.parse(a);int(v.amountIdr,1);await record('financialAccounts',v.accountId);
  if(v.type==='TRANSFER_INTERNAL'){if(!v.destinationAccountId||v.destinationAccountId===v.accountId)fail('Pilih akun tujuan yang berbeda.');await record('financialAccounts',v.destinationAccountId);}
  const key=generateId();await db.cashTransactions.add({...v,id:key,transactionCode:generateCode('KAS',await db.cashTransactions.count()+1,v.transactionDate),responsibleId:actor.id,approvalStatus:'DISETUJUI',createdAt:now()});return engine.writeAuditLog(actor,'CREATE_CASH_TX','cash_transactions',key,'Transaksi kas dicatat.');
 }
 case 'reverseCashTransactionTx':need('finance.manage');return engine.reverseCashTransactionTx(id(a),txt(b),actor);
 case 'updateAreaVerificationTx':{
  need('areas.manage');const area=await record('areas',a),cap=b.capacityHoles===undefined?area.capacityHoles:b.capacityHoles===null?null:int(b.capacityHoles);
  if(cap!==null&&cap<area.occupiedHoles)fail('Kapasitas lebih kecil dari lubang terisi.');
  if(b.code&&(await db.areas.toArray()).some(x=>x.id!==a&&x.code===b.code.trim().toUpperCase()))fail('Kode meja sudah ada.');
  return engine.updateAreaVerificationTx(a,{code:opt(b.code,30),name:opt(b.name,120),areaFunction:b.areaFunction?en(b.areaFunction,['production','nursery','display','support']):undefined,capacityHoles:cap,verificationStatus:en(b.verificationStatus,['verified','unverified','provisional']),notes:opt(b.notes)},actor);
 }
 case 'saveArea':{
  need('areas.manage');const code=txt(b.code,30).toUpperCase(),name=opt(b.name,120)||'Meja '+code,cap=b.capacityHoles===null?null:int(b.capacityHoles),type=en(b.installationType,['NFT','DFT','FLOATING_RAFT','WICK','NURSERY','OTHER']),verificationStatus=en(b.verificationStatus,['verified','unverified','provisional']);
  const current=a?await record('areas',a):null;if(current&&cap!==null&&cap<current.occupiedHoles)fail('Kapasitas lebih kecil dari lubang terisi.');
  if((await db.areas.toArray()).some(r=>r.id!==a&&r.code===code))fail('Kode area sudah digunakan.');
  const key=current?.id||generateId(),up={code,name,zone:txt(b.zone,20),installationType:type,capacityHoles:cap,verificationStatus,notes:opt(b.notes),updatedAt:now()};
  if(current)await db.areas.update(key,up);else await db.areas.add({...up,id:key,areaFunction:type==='NURSERY'?'nursery':'production',occupiedHoles:0,operationalStatus:verificationStatus==='verified'?'empty':'unverified',mapX:80,mapY:80,mapW:54,mapH:42,isArchived:false,createdAt:now()});return engine.writeAuditLog(actor,'SAVE_AREA','areas',key,code);
 }
 case 'saveCrop':{need('crops.manage');const key=a?id(a):generateId(),v={cropName:txt(b.cropName,100),varietyName:txt(b.varietyName,120),category:txt(b.category,80),nurseryDays:b.nurseryDays==null?null:int(b.nurseryDays,1,365),harvestDays:b.harvestDays==null?null:int(b.harvestDays,1,365),targetWeightGrams:b.targetWeightGrams==null?null:int(b.targetWeightGrams,1),expectedSurvivalPct:b.expectedSurvivalPct==null?null:num(b.expectedSurvivalPct,0,100),expectedLossPct:b.expectedLossPct==null?null:num(b.expectedLossPct,0,100),verificationStatus:en(b.verificationStatus,['verified','unverified','provisional']),updatedAt:now()};
  if(a){await record('crops',a);await db.crops.update(a,v);}else await db.crops.add({...v,id:key,harvestAgeBasis:'transplant',plantsPerHole:1,phMin:null,phMax:null,ecMin:null,ecMax:null,ppmMin:null,ppmMax:null,waterTempMin:null,waterTempMax:null,harvestMethod:'single',isActive:true,createdAt:now()});return engine.writeAuditLog(actor,'SAVE_CROP','crops',key,v.varietyName);}
 case 'createSupplier':{need('purchasing.manage');const key=generateId();await db.suppliers.add({id:key,name:txt(a.name,120),contactPerson:opt(a.contactPerson,120),phone:opt(a.phone,30),address:opt(a.address),isActive:true,createdAt:now(),updatedAt:now()});return engine.writeAuditLog(actor,'CREATE_SUPPLIER','suppliers',key,'Pemasok ditambahkan.');}
 case 'createInventoryItem':{need('inventory.manage');const sku=txt(a.sku,40).toUpperCase();if((await db.inventoryItems.toArray()).some(i=>i.sku===sku))fail('SKU sudah digunakan.');const key=generateId();await db.inventoryItems.add({id:key,sku,name:txt(a.name,120),category:en(a.category,['BENIH','NUTRISI_A','NUTRISI_B','ROCKWOOL','NET_POT','KEMASAN','KEBERSIHAN','POMPA','SUKU_CADANG','PERALATAN','HASIL_PANEN']),unit:en(a.unit,['gram','kg','ml','liter','pcs','pack','lembar','botol']),openingBalance:0,currentStock:0,minStock:num(a.minStock||0),storageLocation:opt(a.storageLocation,120),purchasePriceIdr:0,isActive:true,createdAt:now(),updatedAt:now()});return engine.writeAuditLog(actor,'CREATE_INVENTORY','inventory_items',key,sku);}
 case 'createNotificationDirectiveTx':{if(!isAdmin(actor))fail('Akses ditolak.',403);if(a.targetUserId)await record('staff',a.targetUserId);return engine.createNotificationDirectiveTx({title:txt(a.title,120),message:txt(a.message,1000),priority:en(a.priority,['RENDAH','SEDANG','TINGGI']),targetUserId:opt(a.targetUserId,120),targetRole:a.targetRole?en(a.targetRole,[...roles,'ALL']):'ALL',linkPath:typeof a.linkPath==='string'&&/^\/[a-z-]+$/.test(a.linkPath)?a.linkPath:'/notifikasi'},actor);}
 case 'notificationRead':{const n=await record('notifications',a);if(!targeted(n,actor))fail('Akses ditolak.',403);await db.notifications.update(n.id,{readByUserIds:[...new Set([...(n.readByUserIds||[]),actor.id])]});return;}
 default:fail('Perintah tidak dikenal.',400);
 }
}
let queue=Promise.resolve();
async function handle(req){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:CORS});
 if(req.method!=='POST')return reply({error:'Metode tidak diizinkan.'},405);
 try{
  const raw=await req.text();if(raw.length>40000)fail('Permintaan terlalu besar.',413);
  const body=JSON.parse(raw),command=txt(body.command,80),args=Array.isArray(body.args)?body.args:[];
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
   const result=await admin.from('pf_runtime_state').update({payload:next,version:ver+1,bootstrap_hash:bootstrapHash,updated_at:now()}).eq('id',1).eq('version',ver).select('version').maybeSingle();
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
  if(command==='snapshot'){
   return reply({user:publicUser(actor),version:ver,data:body.version===ver?undefined:await filterSnapshot(state,actor)});
  }
  if(body.version!==ver)fail('Data telah berubah. Perbarui halaman dan coba kembali.',409);
  const result=await run(admin,actor,command,args);
  const next=await serialize();
  try{await save(next);}catch(e){if(command==='createUserTx'&&result?.id)await admin.auth.admin.deleteUser(result.id);throw e;}
  const updated=await db.staff.get(actor.id);
  return reply({user:publicUser(updated),version:ver+1,result,data:await filterSnapshot(next,updated)});
 }catch(e){return reply({error:e?.name==='ZodError'?(e.issues[0]?.message||'Input tidak valid.'):e.status?e.message:(e?.message||'Permintaan gagal.')},e.status||400);}
}
Deno.serve(req=>{const result=queue.then(()=>handle(req));queue=result.then(()=>undefined,()=>undefined);return result;});
