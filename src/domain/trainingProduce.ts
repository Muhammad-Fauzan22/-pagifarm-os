import {z} from 'zod';
import type {PlantingCycle,TrainingEvent,HarvestRecord,Payment} from '@/types/entities';
import {money,paymentMethods} from './commercialWorkflow';
export interface TrainingProduceAllocation {id:string;eventId:string;date:string;grams:number;reversedAt?:string}
export interface TrainingProduceSale extends TrainingProduceAllocation {cycleId:string;packCount:number;unitPriceIdr:number;totalIdr:number;method:Payment['method'];cashId:string;reason?:string;replacesId?:string}
export const saleSchema=z.strictObject({requestId:z.uuid(),eventId:z.string().min(1),expectedUpdatedAt:z.string().nullable(),cycleId:z.string().min(1),packCount:z.number().int().min(1).max(100000),unitPriceIdr:money.min(1),method:z.enum(paymentMethods),priorSaleId:z.string().optional(),reason:z.string().trim().max(500).optional()}).refine(v=>v.packCount*v.unitPriceIdr<=1e12&&(!v.priorSaleId||(v.reason??'').length>=5),'Periksa total dan alasan koreksi.');
export type SaleInput=z.infer<typeof saleSchema>;
export const trainingProduceRevenue=(e:TrainingEvent)=>(e.produceSales??[]).filter(s=>!s.reversedAt).reduce((n,s)=>n+s.totalIdr,0);
export const trainingProduceGrams=(c:PlantingCycle)=>(c.trainingSales??[]).filter(s=>!s.reversedAt).reduce((n,s)=>n+s.grams,0);
export function forecastRemaining(c:PlantingCycle,harvests:HarvestRecord[]=[]){return c.originalEstimatedNetGrams==null?null:['SELESAI','GAGAL'].includes(c.status)?0:Math.max(0,c.originalEstimatedNetGrams-trainingProduceGrams(c)-harvests.filter(h=>h.plantingCycleId===c.id).reduce((n,h)=>n+h.saleableWeightGrams,0));}
