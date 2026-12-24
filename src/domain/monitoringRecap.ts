import type {HarvestRecord,MonitoringLog,PlantingCycle} from '@/types/entities';
import {monitoringAnalytics,monitoringTotals,type MonitoringAnalyticRow} from './monitoringAnalytics';

/** Jeda antar pembacaan yang lebih lama dari ini tidak dipakai, karena banyak hal bisa terjadi di antaranya. */
export const MAX_GAP_HOURS=72;
export type RecapGroup='meja'|'siklus';
type Total={value:number|null;missing:number};
export type MonitoringRecapRow={
 id:string;areaId:string;cycleId:string|null;records:number;
 nutrient:Total;up:Total;down:Total;
 phMin:number|null;phMax:number|null;ppmMin:number|null;ppmMax:number|null;
 /** Besar perubahan pH per hari, naik atau turun, di antara dua pemeriksaan. */
 phSwingPerDay:number|null;
 /** Arah PPM per hari di antara dua pemeriksaan: minus berarti menurun. */
 ppmTrendPerDay:number|null;
 intervals:number;rainNotes:number;
 /** Rata-rata suhu air dan jumlah air yang ditambah; null bila tidak pernah dicatat. */
 waterTempC:number|null;waterAddedL:number|null;
};
const at=(r:MonitoringAnalyticRow)=>/^([01]\d|2[0-3]):[0-5]\d/.test(r.time)?Date.parse(r.date+'T'+r.time.slice(0,5)+':00+07:00'):NaN;
const span=(values:(number|null)[])=>{const v=values.filter((x):x is number=>x!=null);return v.length?[Math.min(...v),Math.max(...v)]:[null,null];};

/** Laju dihitung dari angka sesudah tindakan ke angka sebelum tindakan pada pemeriksaan berikutnya di meja yang sama,
 * jadi penambahan nutrisi atau pH adjuster oleh petugas tidak ikut terhitung. */
function drift(rows:MonitoringAnalyticRow[],metric:'ph'|'ppm'){
 let hours=0,absolute=0,signed=0,count=0;
 for(let i=1;i<rows.length;i++){
  const a=metric==='ph'?rows[i-1].phAfter:rows[i-1].ppmAfter,b=metric==='ph'?rows[i].phBefore:rows[i].ppmBefore,gap=(at(rows[i])-at(rows[i-1]))/3600000;
  if(a==null||b==null||!(gap>0)||gap>MAX_GAP_HOURS)continue;
  hours+=gap;absolute+=Math.abs(b-a);signed+=b-a;count++;
 }
 return count?{perDay:absolute/hours*24,trend:signed/hours*24,count}:null;
}

export function monitoringRecap(logs:MonitoringLog[],cycles:PlantingCycle[],harvests:HarvestRecord[],group:RecapGroup,range?:{start:string;end:string}):MonitoringRecapRow[]{
 const source=new Map(logs.map(l=>[l.id,l])),groups=new Map<string,MonitoringAnalyticRow[]>();
 for(const r of monitoringAnalytics(logs,cycles,harvests)){
  if(range&&(r.date<range.start||r.date>range.end)||group==='siklus'&&!r.cycleId)continue;
  const key=group==='siklus'?r.cycleId!:r.areaId;groups.set(key,[...(groups.get(key)??[]),r]);
 }
 return [...groups].map(([id,rows])=>{
  const totals=monitoringTotals(rows),ph=drift(rows,'ph'),ppm=drift(rows,'ppm');
  const [phMin,phMax]=span(rows.flatMap(r=>[r.phBefore,r.phAfter])),[ppmMin,ppmMax]=span(rows.flatMap(r=>[r.ppmBefore,r.ppmAfter]));
  const own=rows.flatMap(r=>source.get(r.id)??[]),temps=own.flatMap(l=>l.waterTempC??[]),water=own.flatMap(l=>l.waterAddedL??[]),sum=(v:number[])=>v.reduce((a,b)=>a+b,0);
  return {waterTempC:temps.length?sum(temps)/temps.length:null,waterAddedL:water.length?sum(water):null,id,areaId:rows[0].areaId,cycleId:group==='siklus'?id:null,records:rows.length,...totals,phMin,phMax,ppmMin,ppmMax,
   phSwingPerDay:ph?.perDay??null,ppmTrendPerDay:ppm?.trend??null,intervals:Math.max(ph?.count??0,ppm?.count??0),rainNotes:rows.filter(r=>source.get(r.id)?.weather==='HUJAN'||/hujan/i.test(r.notes)).length};
 }).sort((a,b)=>(b.phSwingPerDay??-1)-(a.phSwingPerDay??-1)||b.records-a.records);
}

/** Petunjuk pemeriksaan, bukan kesimpulan penyebab. */
export function recapHint(r:MonitoringRecapRow):string{
 const hints:string[]=[];
 if(r.ppmTrendPerDay!=null&&r.ppmTrendPerDay<=-10)hints.push(r.rainNotes?'PPM turun dan ada '+r.rainNotes+' catatan hujan: kemungkinan larutan encer karena air hujan':'PPM turun: kemungkinan nutrisi diserap tanaman atau ada air masuk');
 if(r.ppmTrendPerDay!=null&&r.ppmTrendPerDay>=10)hints.push('PPM naik: kemungkinan air menguap atau lebih banyak air yang diserap tanaman');
 if(r.phSwingPerDay!=null&&r.phSwingPerDay>=0.5)hints.push('pH cepat berubah: periksa volume tandon dan takaran pH Up/Down');
 return hints.join('. ')||(r.intervals?'Stabil':'Belum cukup data');
}
