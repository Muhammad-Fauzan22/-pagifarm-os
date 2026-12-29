// Execute the compiled Edge handler with an in-memory, version-checked Supabase
// adapter. No real network/Auth/Postgres used; intentionally not staging E2E.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
const owner={id:'qa-owner',fullName:'QA only',role:'OWNER',isActive:true};
const op={id:'qa-op',fullName:'QA operator',role:'OPERATOR',isActive:true};
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let minimumClient,version=1, conflict=false, payload={staff:[owner,op],customers:[{id:'customer',name:'QA only',isActive:true,paymentTermsDays:7}],crops:[{id:'crop',varietyName:'QA only',isActive:true}],inventoryItems:[{id:'stock',name:'QA only',unit:'kg',category:'HASIL_PANEN',openingBalance:0,currentStock:0,isActive:true}],suppliers:[{id:'supplier',name:'QA only',isActive:true}],financialAccounts:[{id:'cash',name:'QA only',openingBalanceIdr:100000,isActive:true}]};
let handler;
globalThis.Deno={env:{get:key=>key==='PF_MIN_CLIENT_VERSION'?minimumClient:'isolated-test-not-a-secret'},serve:fn=>{handler=fn;}};
globalThis.__pfQaClient=()=>{
 const from=table=>{assert.equal(table,'pf_runtime_state');let expected, update;
  const q={select:()=>q,eq:(key,value)=>{if(key==='version')expected=value;return q;},single:async()=>({data:{version,payload:structuredClone(payload),bootstrap_hash:null},error:null}),update:v=>{update=v;return q;},maybeSingle:async()=>{assert(update);if(conflict||expected!==version){conflict=false;return {data:null,error:null};}payload=structuredClone(update.payload);version=update.version;return {data:{version},error:null};}};
  return q;
 };
 return {from,auth:{getUser:async token=>['qa-owner','qa-op','qa-manager'].includes(token)?{data:{user:{id:token}},error:null}:{data:{user:null},error:{message:'unauthorized'}}}};
};
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pf-edge-isolation-'));
try{
 const bundle=await fs.readFile('supabase/functions/pagifarm-api/index.js','utf8');
 const spec='npm:@supabase/supabase-js@2.98.0';
 assert(bundle.includes(spec));
 const mock=path.join(dir,'mock.mjs');await fs.writeFile(mock,'export function createClient(){return globalThis.__pfQaClient();}\n');
 const file=path.join(dir,'index.mjs');await fs.writeFile(file,bundle.replace(spec,pathToFileURL(mock).href));
 await import(pathToFileURL(file).href);assert.equal(typeof handler,'function');
 async function req(command,args=[],token='qa-owner',v=version,expected=200,clientVersion){
  const response=await handler(new Request('http://localhost/functions/v1/pagifarm-api',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({command,args,version:v,clientVersion})}));
  const json=await response.json();
  assert.equal(response.status,expected,JSON.stringify(json));return json;
 }
 const purchase={requestId:randomUUID(),supplierId:'supplier',purchaseDate:today,receivedDate:null,items:[{inventoryItemId:'stock',quantityMilli:1000,unitPriceIdr:10000}],discountIdr:0,additionalCostIdr:0,notes:'QA ONLY'};
 minimumClient='2.1.0';
 await req('snapshot',[],'qa-owner',null,200);
 await req('createPurchaseV2Tx',[purchase],'qa-owner',version,426,'2.0.1');
 await req('createPurchaseV2Tx',[purchase],'qa-owner',version,426);
 assert.equal(version,1);
 await req('createPurchaseV2Tx',[purchase],'qa-owner',version,200,'2.1.0');
 minimumClient=undefined;
 console.log('PASS compiled Edge optional minimum version gate; old/unversioned write denied without state mutation, read remains available');
 const r={requestId:randomUUID(),purchaseId:purchase.requestId,receivedDate:today,items:[{inventoryItemId:'stock',quantityMilli:400}]};
 const startV=version;
 await req('receivePurchasePartialTx',[r],'unknown',version,401);
 await req('receivePurchasePartialTx',[r],'qa-op',version,403);assert.equal(version,startV);
 await req('createSupplier',[{name:'QA lain'}],'qa-owner',version-1,409);assert.equal(version,startV);
 conflict=true;await req('createSupplier',[{name:'QA lain'}],'qa-owner',version,409);assert.equal(version,startV);assert.equal(payload.inventoryItems[0].currentStock,0);
 await req('receivePurchasePartialTx',[r]);await req('receivePurchasePartialTx',[r]);assert.equal(payload.inventoryItems[0].currentStock,.4);
 await req('receivePurchasePartialTx',[{...r,requestId:randomUUID(),items:[{inventoryItemId:'stock',quantityMilli:600}]}]);
 assert.equal(payload.inventoryItems[0].currentStock,1);assert.equal(payload.inventoryMovements.length,2);
 console.log('PASS compiled Edge receipt, auth denial, role denial, stale version, simulated CAS rejection, retry and exact stock');
 const sale={requestId:randomUUID(),customerId:'customer',orderDate:today,deliveryDate:today,items:[{cropVarietyId:'crop',inventoryItemId:'stock',quantityGrams:750,packCount:3,packWeightGrams:250,unitPriceIdr:10000}],discountIdr:0,deliveryFeeIdr:0,notes:'QA ONLY'};
 const created=await req('createSalesV2Tx',[sale]);const invoice=created.result.invoice;
 const d={requestId:randomUUID(),salesOrderId:sale.requestId,deliveryDate:today,items:[{lineIndex:0,inventoryItemId:'stock',quantityGrams:250}]};
 await req('dispatchSalesPartialTx',[d]);await req('dispatchSalesPartialTx',[d]);
 await req('dispatchSalesPartialTx',[{...d,requestId:randomUUID(),items:[{...d.items[0],quantityGrams:500}]}]);
 assert.equal(payload.inventoryItems[0].currentStock,.25);assert.deepEqual(payload.invoices[0],invoice);
 console.log('PASS compiled Edge dispatch retries and unchanged invoice');
 const ret={requestId:randomUUID(),salesOrderId:sale.requestId,returnDate:today,reason:'QA return',restock:true,credit:true,items:[{lineIndex:0,quantityGrams:250}]};
 await req('recordSalesReturnTx',[ret],'qa-op',version,403);await req('recordSalesReturnTx',[ret]);await req('recordSalesReturnTx',[ret]);
 assert.equal(payload.inventoryItems[0].currentStock,.5);assert.equal(payload.invoices[0].creditAmountIdr,10000);
 await req('recordSalesReturnTx',[{...ret,requestId:randomUUID(),items:[{lineIndex:0,quantityGrams:750}]}],undefined,version,400);
 await req('reverseSalesReturnTx',[{salesOrderId:sale.requestId,returnId:ret.requestId,reason:'QA undo'}]);assert.equal(payload.inventoryItems[0].currentStock,.25);assert.equal(payload.invoices[0].creditAmountIdr,0);
 payload.settings=payload.settings?.length?payload.settings:[{id:'qa-settings'}];
 const wish={group:'requests',id:randomUUID(),expectedUpdatedAt:null,archive:false,values:{date:today,item:'Net pot',qty:5,unit:'pcs',reason:'',status:'Disetujui',by:'qa-op',decision:''}};
 await req('saveWorktableRow',[wish],'qa-op',version,403);await req('saveWorktableRow',[{...wish,values:{...wish.values,status:'Menunggu'}}],'qa-op');
 const asked=payload.settings[0].worktables.requests[0];await req('saveWorktableRow',[{...wish,expectedUpdatedAt:asked.updatedAt}],'qa-op',version,403);await req('saveWorktableRow',[{...wish,expectedUpdatedAt:asked.updatedAt}]);
 console.log('PASS compiled Edge sales returns and purchase request approval');
 const pay={requestId:randomUUID(),purchaseId:purchase.requestId,paymentDate:today,amountIdr:10000,source:'FARM_CASH',cashAccountId:'cash',paidByStaffId:null,method:'TUNAI',notes:'QA ONLY'};
 await req('payPurchaseV2Tx',[pay]);const rev={requestId:randomUUID(),purchaseId:purchase.requestId,purchasePaymentId:pay.requestId,reason:'QA correction'};
 await req('reversePurchasePaymentTx',[rev],'qa-op',version,403);
 await req('reversePurchasePaymentTx',[rev]);await req('reversePurchasePaymentTx',[rev]);
 assert.equal(payload.purchases[0].paidAmountIdr,0);assert.equal(payload.cashTransactions.length,2);assert(payload.cashTransactions.some(c=>c.isReversal));
 const snap=await req('snapshot',[],'qa-op',null);assert(!snap.data.purchases&&!snap.data.cashTransactions);
 console.log('PASS compiled Edge supplier reversal and role-filtered snapshot; no real credentials, network or DB');
 // Sayur kiriman pemasok dicatat petugas kemas, lalu dikemas dari kiriman itu.
 payload.suppliers[0].phone='0800';const baseStock=payload.inventoryItems[0].currentStock,other={...payload.inventoryItems[0],id:'stock-2',sku:'QA2',currentStock:0};payload.inventoryItems.push(other);
 const got={requestId:randomUUID(),supplierId:'supplier',supplierName:'',cropVarietyId:'crop',receivedDate:today,receivedGrams:3000,rejectedGrams:500,inventoryItemId:'stock-2',createStock:false,notes:''},seenBy=version;
 await req('recordSupplierReceiptTx',[got],'unknown',version,401);await req('recordSupplierReceiptTx',[{...got,receivedGrams:0}],'qa-op',version,400);
 const sent1=await req('recordSupplierReceiptTx',[got],'qa-op');await req('recordSupplierReceiptTx',[got],'qa-op',seenBy);
 assert.equal(payload.supplierReceipts.length,1);assert.equal(payload.inventoryItems.find(i=>i.id==='stock-2').currentStock,2.5);assert.equal(payload.inventoryItems[0].currentStock,baseStock);
 assert.equal(sent1.data.supplierReceipts.length,1);assert.equal(sent1.data.suppliers.find(s=>s.id==='supplier').name,'QA only');assert(!('phone' in sent1.data.suppliers.find(s=>s.id==='supplier')));
 const wrap={supplierReceiptId:got.requestId,packingDate:today,packSizeGrams:250,packCount:8,lossWeightGrams:0};
 await req('createPackingBatchTx',[{...wrap,packCount:11}],'qa-op',version,400);const packed=(await req('createPackingBatchTx',[wrap],'qa-op')).result;assert.equal(packed.remainingWeightGrams,500);assert.equal(packed.cropVarietyId,'crop');assert(!packed.harvestRecordId);
 await req('removeSupplierReceiptTx',[{id:got.requestId,expectedUpdatedAt:sent1.result.updatedAt,reason:'QA hapus'}],'qa-op',version,400);
 await req('removeOperationalRowTx',[{kind:'packing',id:packed.id,expectedUpdatedAt:packed.createdAt,reason:'QA hapus'}],'qa-op');await req('removeSupplierReceiptTx',[{id:got.requestId,expectedUpdatedAt:sent1.result.updatedAt,reason:'QA hapus'}],'qa-op');
 assert.equal(payload.supplierReceipts.length,0);assert.equal(payload.inventoryItems.find(i=>i.id==='stock-2').currentStock,0);assert(!(payload.harvestRecords??[]).length);payload.inventoryItems=payload.inventoryItems.filter(i=>i.id!=='stock-2');
 console.log('PASS compiled Edge supplier produce: receipt, retry, packing limit, removal, contact details hidden from packing staff');
 const stamp=new Date().toISOString();
 payload.areas=[{id:'qa-area',code:'QA',name:'QA',verificationStatus:'verified',isArchived:false}];
 payload.monitoringLogs=[{id:'qa-monitor',areaId:'qa-area',employeeId:'qa-owner',inspectionDate:today,inspectionTime:'',shift:'PAGI',measurementVersion:2,phBefore:6.1,ppmBefore:700,phAfter:6.4,ppmAfter:800,ph:null,ppm:null,ec:null,waterTempC:null,ambientTempC:null,humidityPct:null,waterLevel:null,pumpCondition:'TIDAK_TERCATAT',waterCirculation:'TIDAK_TERCATAT',gullyCleanliness:'TIDAK_TERCATAT',areaCleanliness:'TIDAK_TERCATAT',plantCondition:'TIDAK_TERCATAT',syncStatus:'LOCAL_SAVED',createdAt:stamp,updatedAt:stamp}];
 const correction={id:'qa-monitor',expectedUpdatedAt:stamp,requestId:randomUUID(),reason:'QA correction',fields:{phAfter:6.6}};
 const oldVersion=version;
 await req('correctMonitoringTx',[correction],'qa-op',version,403);assert.equal(version,oldVersion);
 await req('correctMonitoringTx',[correction]);await req('correctMonitoringTx',[correction]);
 assert.equal(payload.monitoringLogs.length,1);assert.equal(payload.monitoringLogs[0].phAfter,6.6);assert.equal(payload.monitoringLogs[0].correctionHistory.length,1);
 await req('correctMonitoringTx',[{...correction,requestId:randomUUID(),fields:{phAfter:6.8}}],'qa-owner',version,409);
 const late=new Date();late.setHours(late.getHours()-2);const none='TIDAK_TERCATAT',sent={requestId:randomUUID(),recordedAt:late.toISOString(),inspectionDate:today,shift:'SORE',areaId:'qa-area',phBefore:null,ppmBefore:null,nutrientAddedMl:null,phUpAddedMl:null,phDownAddedMl:null,phAfter:6.2,ppmAfter:null,pumpCondition:none,waterCirculation:none,gullyCleanliness:none,areaCleanliness:none,plantCondition:none};
 await req('createMonitoringLogV2Tx',[sent],'qa-op');await req('createMonitoringLogV2Tx',[sent],'qa-op');assert.equal(payload.monitoringLogs.filter(l=>l.id===sent.requestId).length,1);
 await req('createMonitoringLogV2Tx',[{...sent,requestId:randomUUID()}],'qa-op',version,400);payload.monitoringLogs=payload.monitoringLogs.filter(l=>l.id!==sent.requestId);
 // Dua HP mencatat meja berbeda dari versi data yang sama, dan satu bentrokan di tengah penyimpanan.
 payload.areas.push({id:'qa-area-2',code:'QA2',name:'QA2',verificationStatus:'verified',isArchived:false});
 const seen=version,two=['qa-area','qa-area-2'].map(areaId=>({...sent,requestId:randomUUID(),areaId}));conflict=true;
 await Promise.all([req('createMonitoringLogV2Tx',[two[0]],'qa-op',seen),req('createMonitoringLogV2Tx',[two[1]],'qa-owner',seen)]);
 assert.equal(payload.monitoringLogs.filter(l=>two.some(t=>t.requestId===l.id)).length,2);assert.equal(version,seen+2);
 await req('createMonitoringLogV2Tx',[{...two[0],requestId:randomUUID()}],'qa-owner',seen,400);
 const adjust={itemId:'stock',movementDate:today,type:'STOCK_ADJUSTMENT',direction:'IN',quantity:1,notes:'QA',idempotencyKey:'qa-adjust'};await req('recordInventoryMovementTx',[adjust],'qa-owner',seen,409);
 payload.monitoringLogs=payload.monitoringLogs.filter(l=>!two.some(t=>t.requestId===l.id));
 console.log('PASS compiled Edge two people saving at the same time both succeed; stock count still needs fresh data');
 console.log('PASS compiled Edge delayed monitoring record is stored once');
 console.log('PASS compiled Edge monitoring row authorization, correction, replay and stale revision');
 const draftPurchase={...purchase,requestId:randomUUID()};const pd=(await req('createPurchaseV2Tx',[draftPurchase])).result;
 const pc={id:pd.id,expectedUpdatedAt:pd.createdAt,reason:'QA unit price correction',data:{...draftPurchase,requestId:randomUUID(),items:[{...draftPurchase.items[0],unitPriceIdr:12000}]}};
 await req('correctPurchaseDraftTx',[pc],'qa-op',version,403);
 await req('correctPurchaseDraftTx',[pc]);await req('correctPurchaseDraftTx',[pc]);
 const correctedP=payload.purchases.find(p=>p.id===pd.id);assert.equal(correctedP.totalIdr,12000);assert.equal(correctedP.draftCorrections.length,1);
 const draftSale={...sale,requestId:randomUUID()};const sd=(await req('createSalesV2Tx',[draftSale])).result;
 const sc={id:sd.order.id,expectedUpdatedAt:sd.order.updatedAt,reason:'QA unit price correction',data:{...draftSale,requestId:randomUUID(),items:[{...draftSale.items[0],unitPriceIdr:12000}]}};
 await req('correctSaleDraftTx',[sc],'qa-op',version,403);
 await req('correctSaleDraftTx',[sc]);await req('correctSaleDraftTx',[sc]);
 const correctedS=payload.salesOrders.find(o=>o.id===sd.order.id),correctedI=payload.invoices.find(i=>i.id===sd.invoice.id);
 assert.equal(correctedS.totalIdr,36000);assert.equal(correctedI.originalAmountIdr,36000);assert.equal(correctedS.draftCorrections.length,1);
 await req('correctSaleDraftTx',[{...sc,data:{...sc.data,requestId:randomUUID()}}],'qa-owner',version,409);
 assert.equal(payload.inventoryItems[0].currentStock,.25);assert.equal(payload.cashTransactions.length,2);
 console.log('PASS compiled Edge sale and purchase draft correction auth/role, replay, stale, invoice sync, no cash or inventory movement');

 payload.settings=[{id:'default',farmName:'QA only'}];
 const rowId=randomUUID(),wr={group:'fixed',id:rowId,expectedUpdatedAt:null,values:{label:'QA only',monthlyIdr:100},archive:false};
 await req('saveWorktableRow',[wr],'qa-op',version,403);
 await req('saveWorktableRow',[wr]);const first=payload.settings[0].worktables.fixed[0];assert.equal(first.values.monthlyIdr,100);
 await req('saveWorktableRow',[{...wr,expectedUpdatedAt:first.updatedAt,values:{label:'QA only',monthlyIdr:200}}]);
 assert.equal(payload.settings[0].worktables.fixed[0].values.monthlyIdr,200);
 const operatorSnap=await req('snapshot',[],'qa-op',null);assert.equal(operatorSnap.data.settings[0].worktables.fixed,undefined);
 const acc={id:randomUUID(),expected:null,name:'QA account',type:'KAS_TUNAI',openingBalanceIdr:0,isActive:true};
 await req('saveFinancialAccount',[acc],'qa-op',version,403);
 await req('saveFinancialAccount',[acc]);assert(payload.financialAccounts.some(a=>a.id===acc.id));
 console.log('PASS worktable create/edit, permission denial, per-role projection and cash account setup');



 payload.staff.push({...op,id:'qa-manager',role:'MANAGER'});
 const batch={kind:'inventory',rows:[['NEW01','QA item','BENIH','pcs','0',''],['NEW02','QA item 2','BENIH','pcs','0','']]};
 await req('importBatch',[batch],'invalid',version,401);
 await req('importBatch',[batch],'qa-op',version,403);
 const before=version;
 await req('importBatch',[{...batch,rows:[batch.rows[0],batch.rows[0]]}],'qa-owner',version,400);
 assert.equal(version,before);
 await req('importBatch',[batch],'qa-manager');
 await req('importBatch',[batch],'qa-manager',version,400);
 const snap2=await req('snapshot',[],'qa-owner',null);
 assert.equal(snap2.data.inventoryItems.filter(i=>i.sku?.startsWith('NEW')).length,2);
 await req('importBatch',[{kind:'cash',rows:[['2026-01-01','PEMASUKAN','QA','QA test','100','QA','TUNAI']]}],'qa-manager',version,403);
 console.log('PASS imports atomic and duplicate rejection, manager stock, owner reload, manager cash forbidden, unauthenticated 401');
 {
  const find=async(name,test)=>(await req('snapshot',[],'qa-owner',null)).data[name].filter(test);
  await req('createTaskTx',[{title:'Rutin QA',assignedToId:'qa-op',startDate:today,dueDate:today,dueTime:'17:00',priority:'SEDANG',repeat:{every:'HARIAN',day:1},steps:[{text:'Satu',done:false}]}]);
  const [task]=await find('tasks',t=>t.title==='Rutin QA');
  await req('taskStep',[task.id,0,true],'qa-op');await req('taskStep',[task.id,5,true],'qa-op',version,400);
  await req('taskStatus',[task.id,'SELESAI'],'qa-op');await req('taskStatus',[task.id,'BELUM_DIKERJAKAN'],'qa-op');await req('taskStatus',[task.id,'SELESAI'],'qa-op');
  assert.equal((await find('tasks',t=>t.title==='Rutin QA')).length,2);
  await req('createTaskTx',[{title:'Buruk',assignedToId:'qa-op',startDate:today,dueDate:today,priority:'SEDANG',repeat:{every:'TAHUNAN',day:1}}],'qa-owner',version,400);
  const crop={cropName:'QA',varietyName:'QA batas',category:'QA',verificationStatus:'unverified'};
  await req('saveCrop',[null,{...crop,limits:{phMin:5.5,phMax:6.5,ppmMin:null,ppmMax:900}}]);
  let [v]=await find('crops',c=>c.varietyName==='QA batas');assert.equal(v.phMax,6.5);
  await req('saveCrop',[v.id,{...crop,category:'QA 2'}]);[v]=await find('crops',c=>c.varietyName==='QA batas');assert.equal(v.phMax,6.5);assert.equal(v.category,'QA 2');
  await req('saveCrop',[v.id,{...crop,limits:{phMin:8,phMax:6}}],'qa-owner',version,400);await req('saveCrop',[v.id,{...crop,limits:{phMax:null}}],'qa-op',version,403);
  console.log('PASS recurring tasks create one next schedule, steps are checked, crop water limits kept when absent and validated');
 }
 {
  const get=async()=>(await req('snapshot',[],'qa-owner',null)).data.inventoryItems.find(i=>i.sku==='EXP1'),save=async(expiryDate,status)=>{const i=await get();return req('updateInventoryMasterTx',[{id:i.id,expectedUpdatedAt:i.updatedAt,expectedStockMilli:0,fields:{sku:i.sku,name:i.name,minStockMilli:0,storageLocation:'',notes:'',...expiryDate},stockCorrection:null}],'qa-owner',version,...(status?[status]:[]));};
  for(const i of payload.inventoryItems)i.sku??=i.id;
  await req('createInventoryItem',[{sku:'EXP1',name:'Benih QA',category:'BENIH',unit:'pcs',minStock:0,expiryDate:'2027-02-01'}]);assert.equal((await get()).expiryDate,'2027-02-01');
  await save({});assert.equal((await get()).expiryDate,'2027-02-01');await save({expiryDate:'2027-03-01'});assert.equal((await get()).expiryDate,'2027-03-01');await save({expiryDate:'besok'},400);await save({expiryDate:null});assert.equal((await get()).expiryDate,undefined);
  console.log('PASS item expiry date saved, kept when absent, validated and cleared');
 }
 {
  const tables=async token=>(await req('snapshot',[],token,null)).data.settings[0].worktables,put=(group,values,token='qa-owner',status,old)=>{const id=old?.id??randomUUID();return req('saveWorktableRow',[{group,id,expectedUpdatedAt:old?.updatedAt??null,values:values??{},archive:!values}],token,version,...(status?[status]:[]));};
  const note=(o={})=>({date:today,title:'Rahasia QA',body:'isi',color:'putih',pinned:0,shared:0,by:'qa-owner',...o});
  await put('notes',note());await put('notes',note({title:'Bersama QA',shared:1}));await put('notes',note({title:'Milik operator',by:'qa-op'}),'qa-op');await put('notes',note({by:'qa-owner'}),'qa-op',403);
  assert.deepEqual((await tables('qa-op')).notes.map(r=>r.values.title).sort(),['Bersama QA','Milik operator']);assert(!JSON.stringify((await req('snapshot',[],'qa-owner',null)).data).includes('Milik operator'));
  const day={date:today,until:today,worker:'Pak QA',days:1,job:'',by:'qa-op'};
  await put('workdays',day,'qa-op');await put('workdays',{...day,worker:'pak  qa',days:.5},'qa-op',400);await put('workdays',{...day,by:'qa-owner'},'qa-owner',400);
  await put('prices',{date:today,kind:'sayur',ref:'crop',name:'QA only',unit:'kg',priceIdr:20000,note:'',by:'qa-op'},'qa-op',403);await put('prices',{date:today,kind:'sayur',ref:'crop',name:'QA only',unit:'kg',priceIdr:20000,note:'',by:'qa-owner'});assert.equal((await tables('qa-op')).prices,undefined);
  await put('checks',{date:today,key:'foto-website',by:'qa-op'},'qa-op',403);await put('checks',{date:today,key:'foto-website',by:'qa-owner'});
  const pkg=priceIdr=>({id:'pkg-harga',name:'Private QA',syllabus:'',basis:'peserta',priceIdr,facilities:[],active:true}),setPkg=async n=>req('setTrainingPackageTx',[{expectedUpdatedAt:(await req('snapshot',[],'qa-owner',null)).data.settings[0].updatedAt,pkg:pkg(n)}]);
  await setPkg(500000);await setPkg(550000);await setPkg(550000);
  assert.deepEqual((await tables('qa-owner')).prices.filter(r=>r.values.ref==='pkg-harga').map(r=>r.values.priceIdr).sort(),[500000,550000]);
  console.log('PASS private notes stay private, work days cannot be counted twice, prices are remembered when packages change');
 }
 if(process.env.PF_IMPORT_BROWSER)await (await import("./import-browser.mjs")).exercise(handler);
}finally{await fs.rm(dir,{recursive:true,force:true});}
