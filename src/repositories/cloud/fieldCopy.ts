import Dexie, {type Table} from 'dexie';
import {hasPermission,type Permission} from '@/domain/policies';
import {SCALE_KEY} from '@/domain/researchLimits';
import {SOP_KEY} from '@/domain/waterSop';
import type {StaffProfile} from '@/types/entities';
import {addCalendarDays,getJakartaToday} from '@/utils/format';

/**
 * Salinan data kebun di perangkat supaya aplikasi bisa dibuka tanpa internet (izin Muhammad, 25 Des 2026).
 * Hanya meja, tanaman, dan monitoring. Tabel dan kolom di luar daftar ini tidak pernah ditulis ke perangkat.
 */
export const COPY_DAYS=3;
const LOG_DAYS=30;
/** Hak yang tetap berlaku selama aplikasi hanya punya salinan ini. */
export const FIELD_PERMISSIONS:ReadonlySet<Permission>=new Set<Permission>(['map.view','planting.view','monitoring.record']);
const COLUMNS:Record<string,readonly string[]>={
 areas:['id','code','name','zone','installationType','areaFunction','capacityHoles','occupiedHoles','verificationStatus','operationalStatus','notes','mapX','mapY','mapW','mapH','isArchived','createdAt','updatedAt'],
 crops:['id','cropName','varietyName','category','nurseryDays','harvestDays','harvestAgeBasis','targetWeightGrams','expectedSurvivalPct','expectedLossPct','plantsPerHole','phMin','phMax','ecMin','ecMax','ppmMin','ppmMax','waterTempMin','waterTempMax','harvestMethod','verificationStatus','isActive','createdAt','updatedAt'],
 nurseryBatches:['id','batchCode','sowingDate','cropVarietyId','recordingVersion','trayCount','seedsSown','successfulSeedlings','failedSeedlings','transplantedSeedlings','rejectedSeedlings','nurseryAreaId','expectedTransplantDate','actualTransplantDate','responsibleId','createdAt','updatedAt'],
 plantingCycles:['id','batchCode','recordingVersion','sowingDate','transplantDate','cropVarietyId','cropNameSnapshot','varietyNameSnapshot','areaId','nurseryBatchId','occupiedHoles','seedsSown','successfulSeedlings','transplantedPlants','confirmedMortality','targetWeightGrams','harvestDays','harvestAgeBasis','survivalPctSnapshot','lossPctSnapshot','harvestMethod','originalEstimatedHarvestDate','originalEstimatedGrossGrams','originalEstimatedNetGrams','forecastComplete','responsibleId','status','isArchived','createdAt','updatedAt'],
 monitoringLogs:['id','inspectionDate','inspectionTime','shift','areaId','employeeId','measurementVersion','phBefore','ppmBefore','nutrientAddedMl','phUpAddedMl','phDownAddedMl','phAfter','ppmAfter','ph','ppm','ec','waterTempC','waterAddedL','weather','ambientTempC','humidityPct','waterLevel','pumpCondition','waterCirculation','gullyCleanliness','areaCleanliness','plantCondition','pestObservation','nutrientCondition','correctiveAction','notes','syncStatus','createdAt','updatedAt'],
};
const PROFILE=['id','fullName','role','isActive','mustChangePassword','permissionOverrides','createdAt','updatedAt'] as const;
type Row=Record<string,unknown>;
export interface FieldCopy {id:'salinan';user:string;at:string;profile:StaffProfile;data:Record<string,Row[]>}
const pick=(row:Row,keys:readonly string[]):Row=>Object.fromEntries(keys.filter(k=>row[k]!==undefined).map(k=>[k,row[k]]));

export function buildFieldCopy(user:StaffProfile,snapshot:Record<string,unknown[]|undefined>,at:string):FieldCopy|null{
 if(!user.isActive||user.mustChangePassword||!hasPermission(user.role,'monitoring.record',Boolean(user.financeDelegated),user.permissionOverrides))return null;
 const since=addCalendarDays(getJakartaToday(new Date(at)),-LOG_DAYS),data:Record<string,Row[]>={};
 for(const [table,keys] of Object.entries(COLUMNS)){
  let rows=(snapshot[table]??[]) as Row[];
  if(table==='monitoringLogs')rows=rows.filter(l=>String(l.inspectionDate)>=since);
  if(table==='plantingCycles')rows=rows.filter(c=>!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL');
  data[table]=rows.map(r=>pick(r,keys));
 }
 const settings=(snapshot.settings?.[0]??{}) as {id?:string;farmName?:string;pageGuides?:Record<string,unknown>},guides=Object.fromEntries([SOP_KEY,SCALE_KEY].flatMap(k=>settings.pageGuides?.[k]?[[k,settings.pageGuides[k]]]:[]));
 if(settings.id)data.settings=[{id:settings.id,farmName:settings.farmName,...(Object.keys(guides).length?{pageGuides:guides}:{})}];
 const profile={email:'',...pick(user as unknown as Row,PROFILE)} as unknown as StaffProfile;
 data.staff=[profile as unknown as Row];
 return {id:'salinan',user:user.id,at,profile,data};
}
/** Terlalu lama, dari masa depan, atau milik akun lain berarti tidak boleh dibuka. */
export const copyUsable=(c:FieldCopy|undefined,user:string|null,now=Date.now()):c is FieldCopy=>{const age=c?now-Date.parse(c.at):NaN;return !!c&&c.user===user&&age>=0&&age<=COPY_DAYS*86400000;};

class CopyDB extends Dexie{copies!:Table<FieldCopy,string>;constructor(){super('PagiFarmOS_SalinanKebun');this.version(1).stores({copies:'id'});}}
let store:CopyDB|undefined;
const table=()=>{if(typeof window==='undefined'||!window.indexedDB)return null;return (store??=new CopyDB()).copies;};
// Perangkat yang tidak mengizinkan penyimpanan tetap bisa memakai aplikasi seperti biasa.
export const readCopy=async():Promise<FieldCopy|undefined>=>{try{return await table()?.get('salinan');}catch{return undefined;}};
export async function removeCopy(){try{await table()?.delete('salinan');}catch{/* tidak pernah tersimpan */}}
export async function writeCopy(copy:FieldCopy|null){if(!copy)return removeCopy();try{await table()?.put(copy);}catch{await removeCopy();}}
export async function touchCopy(user:string,at:string){try{await table()?.where('id').equals('salinan').and(c=>c.user===user).modify({at});}catch{/* salinan lama tetap memakai waktu lamanya */}}
