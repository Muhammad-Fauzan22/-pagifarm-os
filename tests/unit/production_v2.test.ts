import 'fake-indexeddb/auto';
import { beforeEach,afterEach,describe,it,expect } from 'vitest';
import { db } from '@/repositories/local/db';
import { createNurseryBatchV2Tx,recordHarvestV2Tx } from '@/repositories/local/engine';
import { gramsFromKg,calculateGradeMass,defaultGradeDisposition } from '@/domain/productionV2';
import type { StaffProfile,GrowingArea,CropVariety,PlantingCycle,InventoryItem } from '@/types/entities';
import { generateId } from '@/utils/id';
import { getJakartaToday } from '@/utils/format';

const owner={id:'owner',fullName:'QA',role:'OWNER',isActive:true} as StaffProfile;
const area={id:'p',code:'P',areaFunction:'production',verificationStatus:'verified',occupiedHoles:40,isArchived:false} as GrowingArea;
const crop={id:'c',isActive:true,verificationStatus:'verified',nurseryDays:9} as CropVariety;
const cycle={id:'cy',areaId:area.id,cropVarietyId:crop.id,sowingDate:'2026-01-01',occupiedHoles:40,status:'MASA_PERTUMBUHAN',isArchived:false} as PlantingCycle;
const stock={id:'stock',name:'QA',category:'HASIL_PANEN',unit:'kg',currentStock:1.001,isActive:true} as InventoryItem;
const nursery=()=>({requestId:generateId(),sowingDate:getJakartaToday(),cropVarietyId:crop.id,nurseryAreaId:'n',trayCount:3,seedLot:'',notes:''});
const harvest=()=>({requestId:generateId(),harvestDate:getJakartaToday(),plantingCycleId:cycle.id,gradeWeights:{A:1001,B:299,OFF:200,ROMPESAN:100},inventoryItemId:stock.id,closeCycle:true,notes:''});
const clear=async()=>{for(const t of [db.areas,db.crops,db.plantingCycles,db.inventoryItems,db.inventoryMovements,db.nurseryBatches,db.harvestRecords,db.auditLogs,db.settings])await t.clear();};
describe('production V2',()=>{
  beforeEach(async()=>{await clear();await db.areas.bulkPut([area,{...area,id:'n',areaFunction:'nursery'}]);await db.crops.put(crop);await db.plantingCycles.put(cycle);await db.inventoryItems.put(stock);});
  afterEach(clear);
  it('uses exact decimal kg conversion and rejects ambiguous/invalid values',()=>{
    expect(gramsFromKg('0,001')).toBe(1);expect(gramsFromKg('12.345')).toBe(12345);
    for(const v of ['-1','NaN','1.0001','12,3.4','1e4'])expect(()=>gramsFromKg(v)).toThrow();
    expect(calculateGradeMass(harvest().gradeWeights,defaultGradeDisposition)).toEqual({grossWeightGrams:1600,saleableWeightGrams:1300,rejectedWeightGrams:200,lossWeightGrams:100});
  });
  it('records actual trays and null counts; retries do not duplicate',async()=>{
    const input=nursery();const a=await createNurseryBatchV2Tx(input,owner);await createNurseryBatchV2Tx(input,owner);
    expect(a).toMatchObject({trayCount:3,seedsSown:null,successfulSeedlings:null,transplantedSeedlings:null});
    expect(await db.nurseryBatches.count()).toBe(1);expect(await db.auditLogs.count()).toBe(1);
    await expect(createNurseryBatchV2Tx({...input,trayCount:4},owner)).rejects.toThrow();
    await expect(createNurseryBatchV2Tx({...nursery(),nurseryAreaId:'p'},owner)).rejects.toThrow();
  });
  it('posts stock and closes the cycle exactly once despite concurrent retry',async()=>{
    const input=harvest();const [a,b]=await Promise.all([recordHarvestV2Tx(input,owner),recordHarvestV2Tx(input,owner)]);
    expect(a.id).toBe(b.id);expect(a).toMatchObject({harvestedPlants:null,qualityGrade:null,inventoryPosted:true,grossWeightGrams:1600});
    expect((await db.inventoryItems.get(stock.id))?.currentStock).toBe(2.301);expect(await db.inventoryMovements.count()).toBe(1);
    expect((await db.areas.get(area.id))?.occupiedHoles).toBe(0);expect((await db.plantingCycles.get(cycle.id))?.status).toBe('SELESAI');
    expect(await db.auditLogs.count()).toBe(1);
  });
  it('never posts to unknown product or closes inconsistent occupancy',async()=>{
    await expect(recordHarvestV2Tx({...harvest(),inventoryItemId:'missing'},owner)).rejects.toThrow();
    await db.areas.update(area.id,{occupiedHoles:1});
    await expect(recordHarvestV2Tx(harvest(),owner)).rejects.toThrow();
    expect(await db.harvestRecords.count()).toBe(0);expect(await db.inventoryMovements.count()).toBe(0);
    expect((await db.inventoryItems.get(stock.id))?.currentStock).toBe(1.001);
  });
  it('supports a recorded harvest with no stock and rejects inactive actor',async()=>{
    const input={...harvest(),inventoryItemId:null,closeCycle:false};
    await expect(recordHarvestV2Tx(input,{...owner,isActive:false})).rejects.toThrow();
    const a=await recordHarvestV2Tx(input,owner);expect(a.inventoryPosted).toBe(false);
    expect(await db.inventoryMovements.count()).toBe(0);
  });
});
