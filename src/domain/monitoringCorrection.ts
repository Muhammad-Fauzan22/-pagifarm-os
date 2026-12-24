import {z} from 'zod';
import type {MonitoringLog,StaffProfile} from '@/types/entities';
import {hasPermission} from './policies';
import {getJakartaToday} from '@/utils/format';
import {measurementSchema,monitoringReadings,surroundingFields} from './monitoringMeasurements';
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d&&d<=getJakartaToday(),'Tanggal tidak valid atau di masa depan.');
const ph=z.number().finite().min(0).max(14).nullable();
const qty=z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER).nullable();
const temp=z.number().finite().min(-100).max(100).nullable();
const unknown='TIDAK_TERCATAT';
const clean=z.enum(['BERSIH','PERLU_DIBERSIHKAN','KOTOR',unknown]);
export const monitoringCorrectionFieldsSchema=measurementSchema.extend({
 inspectionDate:date,inspectionTime:z.string().regex(/^(?:([01]\d|2[0-3]):[0-5]\d)?$/),shift:z.enum(['PAGI','SORE',unknown]),
 areaId:z.string().min(1).max(120),ph,ppm:qty,ec:qty,waterTempC:temp,ambientTempC:temp,humidityPct:z.number().finite().min(0).max(100).nullable(),
 waterLevel:z.enum(['CUKUP','RENDAH','KRITIS']).nullable(),waterAddedL:surroundingFields.waterAddedL,weather:surroundingFields.weather,
 pumpCondition:z.enum(['LANCAR','TERSUMBAT','MATI','LAINNYA',unknown]),waterCirculation:z.enum(['BAIK','LEMAH','BERHENTI',unknown]),
 plantCondition:z.enum(['SEHAT','LAYU_RINGAN','STRES','SAKIT',unknown]),gullyCleanliness:clean,areaCleanliness:clean,
 pestObservation:z.string().trim().max(300),nutrientCondition:z.string().trim().max(500),correctiveAction:z.string().trim().max(500),notes:z.string().trim().max(500),
}).strict();
export type MonitoringCorrectionFields=z.infer<typeof monitoringCorrectionFieldsSchema>;
export type MonitoringCorrectionPatch=Partial<MonitoringCorrectionFields>;
export interface MonitoringCorrection {
 requestId:string; actorId:string; correctedAt:string; reason:string;
 before:MonitoringCorrectionPatch; after:MonitoringCorrectionPatch;
 rawBefore?: Record<string,unknown>;
}
export const monitoringCorrectionSchema=z.strictObject({
 id:z.string().min(1).max(120),expectedUpdatedAt:z.string().min(1).max(100),requestId:z.uuid(),
 reason:z.string().trim().min(5,'Isi alasan koreksi minimal 5 karakter.').max(500),
 fields:monitoringCorrectionFieldsSchema.partial().refine(v=>Object.keys(v).length>0,'Tidak ada perubahan.'),
});
export type MonitoringCorrectionInput=z.input<typeof monitoringCorrectionSchema>;
export function mayCorrectMonitoring(actor:StaffProfile,log:MonitoringLog){
 return actor.isActive&&!actor.mustChangePassword&&hasPermission(actor.role,'monitoring.record',!!actor.financeDelegated,actor.permissionOverrides)
 &&(actor.role==='OWNER'||actor.role==='MANAGER'||(!log.historicalSource&&log.employeeId===actor.id));
}
export function monitoringCorrectionValues(log:MonitoringLog):MonitoringCorrectionFields{
 const {legacyPh,legacyPpm,...readings}=monitoringReadings(log);
 return {...readings,ph:legacyPh,ppm:legacyPpm,inspectionDate:log.inspectionDate,inspectionTime:log.inspectionTime||'',shift:log.shift,areaId:log.areaId,
  ec:log.ec??null,waterTempC:log.waterTempC??null,ambientTempC:log.ambientTempC??null,humidityPct:log.humidityPct??null,waterLevel:log.waterLevel??null,waterAddedL:log.waterAddedL??null,weather:log.weather??null,
  pumpCondition:log.pumpCondition,waterCirculation:log.waterCirculation,plantCondition:log.plantCondition,gullyCleanliness:log.gullyCleanliness,areaCleanliness:log.areaCleanliness,
  pestObservation:log.pestObservation??'',nutrientCondition:log.nutrientCondition??'',correctiveAction:log.correctiveAction??'',notes:log.notes??''};
}
