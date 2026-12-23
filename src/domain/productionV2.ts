import { z } from 'zod';
import { getJakartaToday } from '@/utils/format';
import type { HarvestRecord } from '@/types/entities';

const actualDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const d = new Date(v+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===v && v<=getJakartaToday();
}, 'Tanggal kegiatan tidak valid atau di masa depan.');
const key = z.string().trim().min(1).max(120);
const grams = z.number().int().min(0).max(1_000_000_000);
export const harvestGrades = ['A','B','OFF','ROMPESAN'] as const;
export type HarvestGrade = typeof harvestGrades[number];
export const gradeLabels: Record<HarvestGrade,string> = {A:'Grade A',B:'Grade B',OFF:'Off Grade',ROMPESAN:'Rompesan'};
export const gradeWeightsSchema = z.strictObject({A:grams,B:grams,OFF:grams,ROMPESAN:grams});
export type GradeWeights = z.infer<typeof gradeWeightsSchema>;
export const gradeDispositionSchema = z.strictObject({
  A:z.enum(['saleable','reject','loss']), B:z.enum(['saleable','reject','loss']),
  OFF:z.enum(['saleable','reject','loss']), ROMPESAN:z.enum(['saleable','reject','loss']),
});
export type GradeDisposition = z.infer<typeof gradeDispositionSchema>;
// Existing convention; explicit editable setting. Snapshot on every new record.
export const defaultGradeDisposition: GradeDisposition = {A:'saleable',B:'saleable',OFF:'reject',ROMPESAN:'loss'};
export function gradeDisposition(value: unknown): GradeDisposition {
  if(value==null) return {...defaultGradeDisposition};
  return gradeDispositionSchema.parse(value);
}
export function gramsFromKg(input:string):number {
  const s=input.trim();
  if(!s) return 0;
  if(!/^\d+(?:[.,]\d{1,3})?$/.test(s)) throw new Error('Berat wajib angka non-negatif, maksimal 3 desimal kg.');
  const [w,d='']=s.replace(',','.').split('.');
  const result=Number(w)*1000+Number(d.padEnd(3,'0'));
  return grams.parse(result);
}
export function calculateGradeMass(weights:GradeWeights,disposition:GradeDisposition) {
  const g=gradeWeightsSchema.parse(weights), d=gradeDispositionSchema.parse(disposition);
  const totals={grossWeightGrams:0,saleableWeightGrams:0,rejectedWeightGrams:0,lossWeightGrams:0};
  for(const grade of harvestGrades) {
    const value=g[grade]; totals.grossWeightGrams+=value;
    const bucket=d[grade];
    if(bucket==='saleable')totals.saleableWeightGrams+=value;
    else if(bucket==='reject')totals.rejectedWeightGrams+=value;
    else totals.lossWeightGrams+=value;
  }
  return totals;
}
export const harvestV2Schema=z.strictObject({
  requestId:z.uuid(), plantingCycleId:key, harvestDate:actualDate, gradeWeights:gradeWeightsSchema,
  inventoryItemId:key.nullable(),closeCycle:z.boolean(),notes:z.string().trim().max(500),
}).refine(d=>Object.values(d.gradeWeights).some(g=>g>0),'Masukkan berat panen lebih dari nol.');
export type HarvestV2Input=z.infer<typeof harvestV2Schema>;
export const nurseryV2Schema=z.strictObject({
  requestId:z.uuid(),sowingDate:actualDate,cropVarietyId:key,nurseryAreaId:key,
  trayCount:z.number().int().min(1).max(100000),seedLot:z.string().trim().max(120),notes:z.string().trim().max(500),
});
export type NurseryV2Input=z.infer<typeof nurseryV2Schema>;
export function harvestGradeLabel(h:HarvestRecord):string {
  return h.gradeWeights ? harvestGrades.filter(k=>h.gradeWeights![k]>0).map(k=>gradeLabels[k]).join(', ') : h.qualityGrade ? 'Grade '+h.qualityGrade : 'Tidak tercatat';
}

const count = z.number().int().min(0).max(10_000_000);
export const plantingV2Schema = z.strictObject({
  requestId:z.uuid(), cropVarietyId:key, areaId:key, sowingDate:actualDate.nullable(),
  transplantDate:actualDate, occupiedHoles:count.min(1), transplantedPlants:count.min(1).nullable(),
  responsibleId:key, nurseryBatchId:key.nullable(), sourceUpdatedAt:key.optional(), notes:z.string().trim().max(500),
}).refine(v=>v.sowingDate===null||v.sowingDate<=v.transplantDate,'Tanggal semai tidak boleh setelah pindah tanam.')
  .refine(v=>v.transplantedPlants===null||v.transplantedPlants>=v.occupiedHoles,'Tanaman terukur tidak boleh kurang dari lubang terisi.')
  .refine(v=>v.nurseryBatchId===null||v.transplantedPlants!==null,'Alokasi dari batch semai membutuhkan jumlah bibit aktual.');
export type PlantingV2Input=z.infer<typeof plantingV2Schema>;
export const nurseryCensusSchema=z.strictObject({
  batchId:key, expectedUpdatedAt:z.string().min(1).max(80),
  seedsSown:count.nullable(), successfulSeedlings:count, failedSeedlings:count.nullable(),
  transplantedSeedlings:count, rejectedSeedlings:count,
}).refine(v=>v.successfulSeedlings>=v.transplantedSeedlings+v.rejectedSeedlings,'Bibit dipindah dan ditolak melebihi jumlah bibit berhasil.')
  .refine(v=>v.seedsSown===null||v.successfulSeedlings+(v.failedSeedlings??0)<=v.seedsSown,'Hasil pengukuran melebihi jumlah benih disemai.');
export type NurseryCensusInput=z.infer<typeof nurseryCensusSchema>;
export const harvestStockPostingSchema=z.strictObject({harvestId:key,inventoryItemId:key});
export type HarvestStockPostingInput=z.infer<typeof harvestStockPostingSchema>;

export const rowRevision=z.strictObject({expectedUpdatedAt:key,reason:z.string().trim().min(5,'Tuliskan alasan minimal 5 karakter.').max(500)});
export type RowRevision=z.infer<typeof rowRevision>;
export const removeProductionSchema=rowRevision.extend({kind:z.enum(['nursery','planting']),id:key});
export type RemoveProduction=z.infer<typeof removeProductionSchema>;
export const nurseryEditSchema=rowRevision.extend({fields:nurseryV2Schema,responsibleId:key});
export type NurseryEdit=z.infer<typeof nurseryEditSchema>;
export const plantingEditSchema=rowRevision.extend({fields:plantingV2Schema});
export type PlantingEdit=z.infer<typeof plantingEditSchema>;

export const harvestEditSchema=rowRevision.extend({
 id:key,harvestDate:actualDate,gradeWeights:gradeWeightsSchema,notes:z.string().trim().max(500),responsibleId:key,
}).refine(v=>Object.values(v.gradeWeights).some(g=>g>0),'Masukkan berat panen lebih dari nol.');
export type HarvestEdit=z.infer<typeof harvestEditSchema>;
export const harvestRemoveSchema=rowRevision.extend({id:key,reopenCycle:z.boolean()});
export type HarvestRemove=z.infer<typeof harvestRemoveSchema>;
