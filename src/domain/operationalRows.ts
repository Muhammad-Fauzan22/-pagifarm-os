import {z} from 'zod';
import type {HarvestRecord,NurseryBatch,PackingBatch,PlantingCycle,StaffProfile} from '@/types/entities';
import {hasPermission,type Permission} from './policies';
type EntityMap={nursery:NurseryBatch;planting:PlantingCycle;harvest:HarvestRecord;packing:PackingBatch};
export type OperationalEntity=keyof EntityMap;
export type OperationalRow={ [K in OperationalEntity]: {kind:K;row:EntityMap[K]} }[OperationalEntity];
const permission:Record<OperationalEntity,Permission>={nursery:'nursery.manage',planting:'planting.manage',harvest:'harvest.record',packing:'packing.manage'};
export const operationalCode=(v:OperationalRow)=>v.kind==='harvest'?v.row.harvestCode:v.kind==='packing'?v.row.packingCode:v.row.batchCode;
export function mayEditOperational(actor:StaffProfile,v:OperationalRow){
 return actor.isActive&&!actor.mustChangePassword&&hasPermission(actor.role,permission[v.kind],!!actor.financeDelegated,actor.permissionOverrides)&&(actor.role==='OWNER'||actor.role==='MANAGER'||v.row.responsibleId===actor.id);
}
const base={id:z.string().min(1).max(120),expectedUpdatedAt:z.string().min(1).max(100),reason:z.string().trim().min(5).max(500)};
const fields=z.strictObject({notes:z.string().trim().max(500),responsibleId:z.string().min(1).max(120)});
const packingQuantity=z.strictObject({packSizeGrams:z.number().int().min(1).max(1000000),packCount:z.number().int().min(1).max(10000000),lossWeightGrams:z.number().int().min(0).max(1e12)});
export const operationalEditSchema=z.discriminatedUnion('kind',[
 z.strictObject({...base,kind:z.literal('nursery'),fields:fields.extend({seedLot:z.string().trim().max(120),trayCount:z.number().int().min(1).max(100000).nullable()})}),
 z.strictObject({...base,kind:z.literal('planting'),fields}),
 z.strictObject({...base,kind:z.literal('harvest'),fields}),
 z.strictObject({...base,kind:z.literal('packing'),fields:fields.extend({quantity:packingQuantity.nullable()})}),
]);
export type OperationalEditInput=z.input<typeof operationalEditSchema>;
