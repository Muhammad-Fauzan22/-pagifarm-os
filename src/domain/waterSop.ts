import type {MonitoringLog} from '@/types/entities';
import type {PageGuideEntry} from './dynamicOptions';
import {monitoringReadings} from './monitoringMeasurements';
import {limitState,waterNumber,type Metric,type WaterStandard} from './waterLimits';
import {formatDateShort} from '@/utils/format';

/** Disimpan bersama panduan halaman karena server sudah menerimanya dan hanya Pemilik yang boleh mengubah. */
export const SOP_KEY='langkah-air';
export const SOP_CASES=[['phTinggi','pH di atas batas aman'],['phRendah','pH di bawah batas aman'],['ppmTinggi','PPM di atas batas aman'],['ppmRendah','PPM di bawah batas aman']] as const;
export type SopCase=typeof SOP_CASES[number][0];
export type WaterSop=Record<SopCase,string>;
export const SOP_MAX=400;
export function readSop(guides?:Record<string,Pick<PageGuideEntry,'fieldTips'>>):WaterSop{
 const tips=guides?.[SOP_KEY]?.fieldTips??[];
 return Object.fromEntries(SOP_CASES.map(([k])=>[k,tips.find(t=>t.startsWith(k+': '))?.slice(k.length+2)??''])) as WaterSop;
}
export const sopEntry=(sop:WaterSop):PageGuideEntry=>({pageKey:SOP_KEY,title:'Langkah saat pH atau PPM di luar batas',summary:'',fieldTips:SOP_CASES.flatMap(([k,label])=>{
 const text=sop[k].trim();if(text.length>SOP_MAX)throw new Error(`${label}: paling panjang ${SOP_MAX} huruf.`);return text?[k+': '+text]:[];
})});
export function outsideCases(ph:number|null,ppm:number|null,limits:WaterStandard):SopCase[]{
 const one=(v:number|null,m:Metric):SopCase[]=>{const s=v===null?null:limitState(v,limits[m]);return s==='tinggi'||s==='rendah'?[`${m}${s==='tinggi'?'Tinggi':'Rendah'}` as SopCase]:[];};
 return [...one(ph,'ph'),...one(ppm,'ppm')];
}
/** Tindakan terakhir di meja ini saat keadaannya sama. Ini catatan kejadian, bukan anjuran takaran. */
export function lastHandled(logs:MonitoringLog[],areaId:string,which:SopCase,limits:WaterStandard):string|null{
 const metric:Metric=which.startsWith('ph')?'ph':'ppm',want=which.endsWith('Tinggi')?'tinggi':'rendah';let best:MonitoringLog|null=null;const when=(l:MonitoringLog)=>l.inspectionDate+l.inspectionTime;
 for(const l of logs){if(l.areaId!==areaId||l.measurementVersion!==2||best&&when(l)<=when(best))continue;const r=monitoringReadings(l),before=metric==='ph'?r.phBefore:r.ppmBefore;
  if(before===null||limitState(before,limits[metric])!==want||!(l.nutrientAddedMl||l.phUpAddedMl||l.phDownAddedMl||l.waterAddedL))continue;best=l;}
 if(!best)return null;
 const n=(v:number)=>new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(v),r=monitoringReadings(best),before=metric==='ph'?r.phBefore:r.ppmBefore,after=metric==='ph'?r.phAfter:r.ppmAfter;
 const added=[best.nutrientAddedMl&&`nutrisi ${n(best.nutrientAddedMl)} mL`,best.phUpAddedMl&&`pH Up ${n(best.phUpAddedMl)} mL`,best.phDownAddedMl&&`pH Down ${n(best.phDownAddedMl)} mL`,best.waterAddedL&&`air ${n(best.waterAddedL)} liter`].filter(Boolean).join(', ');
 return `Terakhir begini, ${formatDateShort(best.inspectionDate)}: ditambah ${added}${after!==null?`, ${metric==='ph'?'pH':'PPM'} dari ${waterNumber(before!,metric)} menjadi ${waterNumber(after,metric)}`:''}.`;
}
