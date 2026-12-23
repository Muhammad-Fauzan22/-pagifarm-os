import 'fake-indexeddb/auto';
import {beforeEach,describe,expect,it} from 'vitest';
import {db} from '@/repositories/local/db';
import {editOperationalRowTx} from '@/repositories/local/operationalRowEngine';
import {correctIncidentTx} from '@/repositories/local/incidentCorrectionEngine';
import {createPackingBatchTx} from '@/repositories/local/engine';
import type {HarvestRecord,PlantingCycle,NurseryBatch,StaffProfile,Incident} from '@/types/entities';
import {getJakartaToday} from '@/utils/format';
const stamp='2026-12-20T00:00:00.000Z',today=getJakartaToday();
const actor={id:'qa-owner',fullName:'QA Owner',role:'OWNER',isActive:true} as StaffProfile;
const operator={...actor,id:'qa-op',role:'OPERATOR'} as StaffProfile;
const source={id:'qa-harvest',harvestCode:'QA-H',cropVarietyId:'qa-crop',harvestDate:today,saleableWeightGrams:1000,inventoryPosted:true,responsibleId:actor.id,createdAt:stamp} as HarvestRecord;
const packing=(count:number)=>createPackingBatchTx({harvestRecordId:source.id,cropVarietyId:source.cropVarietyId,packingDate:today,availableInputGrams:1000,packSizeGrams:100,packCount:count,packedWeightGrams:count*100,remainingWeightGrams:1000-count*100,lossWeightGrams:0,responsibleId:actor.id},actor);
describe('safe operational row correction',()=>{
 beforeEach(async()=>{for(const t of [db.harvestRecords,db.packingBatches,db.auditLogs,db.nurseryBatches,db.plantingCycles,db.staff,db.incidents,db.incidentHistory])await t.clear();await db.harvestRecords.put(source);});
 it('concurrent packaging cannot consume same harvest twice',async()=>{
  const results=await Promise.allSettled([packing(6),packing(6)]);expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);expect(await db.packingBatches.count()).toBe(1);
  const second=await packing(4);expect(second.availableInputGrams).toBe(400);expect(second.remainingWeightGrams).toBe(0);expect(await db.auditLogs.count()).toBe(2);
 });
 it('last packing batch quantity recalculates exact mass, earlier correction rejects, audit before preserved',async()=>{
  const a=await packing(3);const b=await packing(4);
  const edit=(id:string,expectedUpdatedAt:string,count:number)=>({kind:'packing' as const,id,expectedUpdatedAt,reason:'Hitung ulang QA',fields:{notes:'QA',responsibleId:actor.id,quantity:{packSizeGrams:100,packCount:count,lossWeightGrams:0}}});
  await expect(editOperationalRowTx(edit(a.id,a.createdAt,7),actor)).rejects.toThrow('batch lama');
  await expect(editOperationalRowTx(edit(b.id,b.createdAt,8),actor)).rejects.toThrow('melebihi');
  await editOperationalRowTx(edit(b.id,b.createdAt,5),actor);expect(await db.packingBatches.get(b.id)).toMatchObject({packedWeightGrams:500,availableInputGrams:700,remainingWeightGrams:200});
  await expect(editOperationalRowTx(edit(b.id,b.createdAt,6),actor)).rejects.toMatchObject({status:409});
  expect(await db.harvestRecords.get(source.id)).toEqual(source);
 });
 it('nursery, planting, harvest metadata do not modify historical quantities or snapshots',async()=>{
  const nursery={id:'qa-nursery',responsibleId:actor.id,createdAt:stamp,updatedAt:stamp,transplantedSeedlings:50,notes:'lama'} as NurseryBatch;
  const planting={id:'qa-planting',responsibleId:actor.id,createdAt:stamp,updatedAt:stamp,occupiedHoles:40,originalEstimatedNetGrams:5000,notes:'lama'} as PlantingCycle;
  await db.nurseryBatches.put(nursery);await db.plantingCycles.put(planting);
  const base={expectedUpdatedAt:stamp,reason:'Metadata QA',fields:{notes:'baru',responsibleId:actor.id}};
  await editOperationalRowTx({...base,kind:'nursery',id:nursery.id,fields:{...base.fields,seedLot:'QA Lot',trayCount:4}},actor);
  await editOperationalRowTx({...base,kind:'planting',id:planting.id},actor);
  await editOperationalRowTx({...base,kind:'harvest',id:source.id},actor);
  expect(await db.nurseryBatches.get(nursery.id)).toMatchObject({transplantedSeedlings:50,trayCount:4,seedLot:'QA Lot'});
  expect(await db.plantingCycles.get(planting.id)).toMatchObject({occupiedHoles:40,originalEstimatedNetGrams:5000,notes:'baru'});
  expect(await db.harvestRecords.get(source.id)).toMatchObject({saleableWeightGrams:1000,inventoryPosted:true,notes:'baru'});
  await expect(editOperationalRowTx({...base,kind:'harvest',id:source.id},operator)).rejects.toMatchObject({status:403});
 });
 it('incident correction retains reporter and appends status event, unauthorized and stale fail',async()=>{
  const inc={id:'qa-incident',createdAt:stamp,updatedAt:stamp,areaId:'qa-area',responsibleId:actor.id,reporterId:operator.id,status:'BARU_DILAPORKAN',title:'Temuan awal',description:'QA Test'} as Incident;await db.incidents.put(inc);
  const req={id:inc.id,expectedUpdatedAt:stamp,reason:'Koreksi QA',fields:{areaId:inc.areaId,category:'OPERASIONAL' as const,title:'Temuan baru',description:'QA Tindak lanjut',riskLevel:'SEDANG' as const,affectedPlants:null,responsibleId:actor.id,status:'SELESAI' as const,correctiveAction:'QA'}};
  await expect(correctIncidentTx(req,operator)).rejects.toMatchObject({status:403});
  await correctIncidentTx(req,actor);expect(await db.incidents.get(inc.id)).toMatchObject({reporterId:operator.id,status:'SELESAI',title:'Temuan baru'});expect(await db.incidentHistory.count()).toBe(1);
  await expect(correctIncidentTx(req,actor)).rejects.toMatchObject({status:409});
 });
});
