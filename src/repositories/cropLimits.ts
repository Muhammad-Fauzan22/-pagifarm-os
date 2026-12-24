import {db} from './local/db';
import {cloudCommand,isCloud} from './cloud/client';
import {cropLimitsSchema} from '@/domain/validation';
import {readScale,withResearch,type CropWithLimits} from '@/domain/researchLimits';
import type {CropVariety} from '@/types/entities';

export const LIMITS=[['phMin','pH terendah',14,.1],['phMax','pH tertinggi',14,.1],['ppmMin','PPM terendah',10000,1],['ppmMax','PPM tertinggi',10000,1]] as const;
export type LimitKey=typeof LIMITS[number][0];
export type CropLimits=Record<LimitKey,number|null>;
export const limitsOf=(c:CropVariety):CropLimits=>({phMin:c.phMin??null,phMax:c.phMax??null,ppmMin:c.ppmMin??null,ppmMax:c.ppmMax??null});
export const checkLimits=(v:CropLimits)=>{const r=cropLimitsSchema.safeParse(v);if(!r.success)throw new Error(r.error.issues[0].message);return v;};
/** Sayuran beserta batas yang berlaku: milik kebun bila ada, selain itu angka sementara dari riset. */
export const cropsWithLimits=async():Promise<CropWithLimits[]>=>withResearch(await db.crops.toArray(),readScale((await db.settings.toCollection().first())?.pageGuides).scale);
/** Batas aman milik tiap sayuran. Dipakai halaman Komoditas dan grafik, supaya standarnya hanya satu. */
export async function saveCropLimits(c:CropVariety,next:CropLimits){
 const limits=checkLimits(next);
 if(isCloud){await cloudCommand('saveCrop',[c.id,{limits,cropName:c.cropName,varietyName:c.varietyName,category:c.category,nurseryDays:c.nurseryDays,harvestDays:c.harvestDays,targetWeightGrams:c.targetWeightGrams,expectedSurvivalPct:c.expectedSurvivalPct,expectedLossPct:c.expectedLossPct,verificationStatus:c.verificationStatus,expectedUpdatedAt:c.updatedAt}]);return;}
 const old=await db.crops.get(c.id);if(old?.updatedAt!==c.updatedAt)throw new Error('Data telah berubah. Muat ulang.');
 await db.crops.update(c.id,{...limits,updatedAt:new Date().toISOString()});
}
