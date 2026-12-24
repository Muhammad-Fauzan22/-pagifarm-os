import type {CropVariety} from '@/types/entities';
import type {PageGuideEntry} from './dynamicOptions';
import type {WaterSop} from './waterSop';

/**
 * Titik awal dari panduan luar, bukan angka kebun PagiFarm (arahan Muhammad, 25 Des 2026). Berlaku sebagai bawaan sementara
 * untuk sayuran yang batasnya belum diisi, dan tidak pernah ditulis ke database. Begitu kebun menyimpan angkanya sendiri,
 * angka itu yang dipakai. Kale dan mint sengaja tidak ada karena angkanya tidak ditemukan.
 */
const SFA='Panduan sayuran hidroponik Singapura (SFA)',OSU='Oklahoma State University';
const GUIDES=[
 {match:/selada|lettuce/i,ph:[5.5,6.5],ec:[1.2,1.8],source:OSU+' dan '+SFA},
 {match:/pak ?c[ho]+y|bok ?choy/i,ph:[5.5,7],ec:[1.5,2.5],source:SFA+' dan '+OSU},
 {match:/bayam/i,ph:[6,7],ec:[1.8,2.5],source:SFA},
 {match:/kangkung/i,ph:[5.5,6.5],ec:[1.5,2],source:SFA},
 {match:/\bbasil\b/i,ph:[5.5,6],ec:[1,1.6],source:OSU},
] as const;
/** Alat ukur mengubah EC menjadi PPM dengan salah satu dari dua skala ini, dan bedanya 40%. Dianggap 500 sampai Pemilik memilih. */
export type PpmScale=500|700;
export const SCALE_KEY='skala-ppm';
type Guides=Record<string,Pick<PageGuideEntry,'fieldTips'>>|undefined;
export const readScale=(guides:Guides):{scale:PpmScale;chosen:boolean}=>{const tip=guides?.[SCALE_KEY]?.fieldTips?.[0];return {scale:tip==='700'?700:500,chosen:tip==='500'||tip==='700'};};
export const scaleEntry=(scale:PpmScale):PageGuideEntry=>({pageKey:SCALE_KEY,title:'Skala alat ukur PPM',summary:'',fieldTips:[String(scale)]});
export interface Research {ph:readonly [number,number];ec:readonly [number,number];ppm:readonly [number,number];source:string}
export function researchFor(crop:Pick<CropVariety,'cropName'|'varietyName'>,scale:PpmScale):Research|null{
 const g=GUIDES.find(x=>x.match.test(crop.varietyName))??GUIDES.find(x=>x.match.test(crop.cropName));
 return g?{ph:g.ph,ec:g.ec,ppm:[Math.round(g.ec[0]*scale),Math.round(g.ec[1]*scale)],source:g.source}:null;
}
/** Sayuran dengan batas yang berlaku. `temporary` menandai angka yang masih dari riset. */
export type CropWithLimits=CropVariety&{temporary?:{ph:boolean;ppm:boolean;source:string}};
export function withResearch(crops:CropVariety[],scale:PpmScale):CropWithLimits[]{
 return crops.map(c=>{
  // pH dan PPM masing-masing sepasang: satu sisi yang sudah diisi kebun tidak dilengkapi angka luar.
  const ph=c.phMin==null&&c.phMax==null,ppm=c.ppmMin==null&&c.ppmMax==null,r=ph||ppm?researchFor(c,scale):null;
  return r?{...c,...(ph?{phMin:r.ph[0],phMax:r.ph[1]}:{}),...(ppm?{ppmMin:r.ppm[0],ppmMax:r.ppm[1]}:{}),temporary:{ph,ppm,source:r.source}}:c;
 });
}
/** Tanpa takaran: takaran hanya boleh dari label bahan atau penanggung jawab kebun. */
export const RESEARCH_SOP:WaterSop={
 phTinggi:'Bilas alat lalu ukur ulang. Bila tetap tinggi, beri sedikit pH Down, aduk, tunggu 30 menit, lalu ukur lagi. Ulangi sedikit demi sedikit. Pakai sarung tangan dan kacamata.',
 phRendah:'Bilas alat lalu ukur ulang. Bila tetap rendah, beri sedikit pH Up, aduk, tunggu 30 menit, lalu ukur lagi. Ulangi sedikit demi sedikit. Pakai sarung tangan dan kacamata.',
 ppmTinggi:'Ukur ulang. Bila tetap tinggi, tambah air biasa sedikit demi sedikit, aduk, lalu ukur PPM dan pH lagi.',
 ppmRendah:'Ukur ulang. Bila tetap rendah, tambah nutrisi sesuai takaran di label, aduk, lalu ukur PPM dan pH lagi.',
};
