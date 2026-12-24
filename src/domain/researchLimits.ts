import type {CropVariety} from '@/types/entities';
import type {WaterSop} from './waterSop';

/**
 * Titik awal dari panduan luar, bukan angka kebun PagiFarm (arahan Muhammad, 25 Des 2026). Tidak pernah tersimpan sendiri:
 * pengguna mengisi formulir dari sini, memeriksa, lalu menyimpan. Kale dan mint sengaja tidak ada karena angkanya tidak ditemukan.
 */
const SFA='Panduan sayuran hidroponik Singapura (SFA)',OSU='Oklahoma State University';
const GUIDES=[
 {match:/selada|lettuce/i,ph:[5.5,6.5],ec:[1.2,1.8],source:OSU+' dan '+SFA},
 {match:/pak ?c[ho]+y|bok ?choy/i,ph:[5.5,7],ec:[1.5,2.5],source:SFA+' dan '+OSU},
 {match:/bayam/i,ph:[6,7],ec:[1.8,2.5],source:SFA},
 {match:/kangkung/i,ph:[5.5,6.5],ec:[1.5,2],source:SFA},
 {match:/\bbasil\b/i,ph:[5.5,6],ec:[1,1.6],source:OSU},
] as const;
/** Alat ukur mengubah EC menjadi PPM dengan salah satu dari dua skala ini, dan bedanya 40%. */
export type PpmScale=500|700;
type Limits=Record<'phMin'|'phMax'|'ppmMin'|'ppmMax',number|null>;
export interface Research {limits:Limits;source:string}
export function researchFor(crop:Pick<CropVariety,'cropName'|'varietyName'>,scale:PpmScale|null):Research|null{
 const g=GUIDES.find(x=>x.match.test(crop.varietyName))??GUIDES.find(x=>x.match.test(crop.cropName));if(!g)return null;
 const ppm=(ec:number)=>scale?Math.round(ec*scale):null;
 return {limits:{phMin:g.ph[0],phMax:g.ph[1],ppmMin:ppm(g.ec[0]),ppmMax:ppm(g.ec[1])},source:g.source};
}
/** Batas yang tersimpan persis sama dengan angka riset, jadi belum diganti angka kebun. */
export function stillResearch(crop:CropVariety):boolean{
 const same=(a:number|null|undefined,b:number|null)=>(a??null)===b;
 return ([500,700,null] as const).some(scale=>{const r=researchFor(crop,scale)?.limits;return !!r&&(Object.keys(r) as (keyof Limits)[]).every(k=>same(crop[k],r[k]));});
}
/** Tanpa takaran: takaran hanya boleh dari label bahan atau penanggung jawab kebun. */
export const RESEARCH_SOP:WaterSop={
 phTinggi:'Bilas alat lalu ukur ulang. Bila tetap tinggi, beri sedikit pH Down, aduk, tunggu 30 menit, lalu ukur lagi. Ulangi sedikit demi sedikit. Pakai sarung tangan dan kacamata.',
 phRendah:'Bilas alat lalu ukur ulang. Bila tetap rendah, beri sedikit pH Up, aduk, tunggu 30 menit, lalu ukur lagi. Ulangi sedikit demi sedikit. Pakai sarung tangan dan kacamata.',
 ppmTinggi:'Ukur ulang. Bila tetap tinggi, tambah air biasa sedikit demi sedikit, aduk, lalu ukur PPM dan pH lagi.',
 ppmRendah:'Ukur ulang. Bila tetap rendah, tambah nutrisi sesuai takaran di label, aduk, lalu ukur PPM dan pH lagi.',
};
