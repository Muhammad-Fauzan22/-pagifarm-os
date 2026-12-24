import type {CropVariety,GrowingArea,Incident,MonitoringLog,PlantingCycle} from '@/types/entities';
import {FRESH_DAYS,waterProblems} from './waterLimits';
import {addCalendarDays,diffCalendarDays,formatDateShort} from '@/utils/format';

/** Satu keadaan untuk tiap meja, diurutkan dari yang paling perlu dilihat. */
export const CONDITIONS={
 masalah:{label:'Ada masalah',tone:'danger',fill:'#FEE2E2',stroke:'#C43D3D',text:'#8C2323'},
 air:{label:'Air di luar batas',tone:'danger',fill:'#FBD5D5',stroke:'#C43D3D',text:'#8C2323'},
 lewat_panen:{label:'Lewat waktu panen',tone:'danger',fill:'#FDE3CF',stroke:'#B4531A',text:'#7A3410'},
 periksa:{label:'Perlu diperiksa',tone:'warning',fill:'#FEF3C7',stroke:'#B7791F',text:'#7C4D0E'},
 belum_dicatat:{label:'Lama tidak dicatat',tone:'warning',fill:'#FFF8E1',stroke:'#B7791F',text:'#7C4D0E'},
 panen:{label:'Siap panen',tone:'forest',fill:'#164B35',stroke:'#0F3525',text:'#FFFFFF'},
 perawatan:{label:'Perawatan',tone:'purple',fill:'#EDE9FE',stroke:'#6D28D9',text:'#4C1D95'},
 baik:{label:'Baik',tone:'success',fill:'#CBEBD6',stroke:'#3D9B65',text:'#164B35'},
 semai:{label:'Meja semai',tone:'info',fill:'#DCEBFA',stroke:'#2865AC',text:'#1F4F87'},
 kosong:{label:'Kosong',tone:'neutral',fill:'#EEF1EF',stroke:'#B8C4BC',text:'#53675C'},
} as const;
export type ConditionKey=keyof typeof CONDITIONS;
/** `reasons` berurutan dari yang terpenting; `key` selalu mengikuti alasan pertama. */
export interface AreaCondition {key:ConditionKey;reasons:string[];last:MonitoringLog|null}
const ORDER=Object.keys(CONDITIONS) as ConditionKey[];
const order=(l:MonitoringLog)=>l.inspectionDate+(l.shift==='SORE'?'2':'1')+(l.inspectionTime??'');

export function latestLogs(logs:MonitoringLog[],until:string):Map<string,MonitoringLog>{
 const last=new Map<string,MonitoringLog>();
 for(const l of logs)if(l.inspectionDate<=until){const old=last.get(l.areaId);if(!old||order(l)>order(old))last.set(l.areaId,l);}
 return last;
}
/** `crops` hanya diisi bila batas aman air boleh dipakai. */
export function areaConditions(d:{areas:GrowingArea[];cycles:PlantingCycle[];logs:MonitoringLog[];incidents:Incident[];crops?:CropVariety[]},today:string,soonDays=3):Map<string,AreaCondition>{
 const last=latestLogs(d.logs,today),fresh=addCalendarDays(today,-FRESH_DAYS),living=d.cycles.filter(c=>!c.isArchived&&c.status!=='SELESAI'&&c.status!=='GAGAL');
 const water=new Map((d.crops?waterProblems({...d,crops:d.crops},today):[]).map(w=>[w.areaId,w.text]));
 return new Map(d.areas.filter(a=>!a.isArchived).map(a=>{
  const found:[ConditionKey,string][]=[],say=(k:ConditionKey,t:string)=>found.push([k,t]),log=last.get(a.id)??null;
  for(const i of d.incidents)if(i.areaId===a.id&&i.status!=='SELESAI')say(i.riskLevel==='TINGGI'?'masalah':'periksa',i.title);
  const own=living.filter(c=>c.areaId===a.id);
  if(own.length){
   const now=log&&log.inspectionDate>=fresh?log:null;
   if(now){
    if(now.pumpCondition==='MATI')say('masalah','Pompa mati');else if(now.pumpCondition==='TERSUMBAT')say('periksa','Pompa tersumbat');
    if(now.waterCirculation==='BERHENTI')say('masalah','Air tidak mengalir');else if(now.waterCirculation==='LEMAH')say('periksa','Aliran air lemah');
    if(now.waterLevel==='KRITIS')say('masalah','Air tandon hampir habis');else if(now.waterLevel==='RENDAH')say('periksa','Air tandon rendah');
    if(now.plantCondition==='SAKIT')say('periksa','Tanaman sakit');else if(now.plantCondition==='STRES')say('periksa','Tanaman stres');else if(now.plantCondition==='LAYU_RINGAN')say('periksa','Tanaman layu ringan');
   }
   const text=water.get(a.id);if(text)say('air',text);
   for(const c of own){const due=c.originalEstimatedHarvestDate;if(!due)continue;const left=diffCalendarDays(today,due);
    if(left<0)say('lewat_panen',`${c.varietyNameSnapshot} seharusnya dipanen ${formatDateShort(due)}`);
    else if(left<=soonDays)say('panen',`${c.varietyNameSnapshot} ${left===0?'dipanen hari ini':left===1?'dipanen besok':`dipanen ${left} hari lagi`}`);}
   if(!now)say('belum_dicatat',log?'Terakhir dicatat '+formatDateShort(log.inspectionDate):'Belum pernah dicatat');
  }
  if(a.operationalStatus==='maintenance')say('perawatan','Sedang dalam perawatan');
  if(!found.length)say(own.length||a.occupiedHoles>0?'baik':a.areaFunction==='nursery'?'semai':'kosong',own.length?'Tidak ada yang perlu ditindak':a.areaFunction==='nursery'?'Dipakai untuk semai':a.occupiedHoles>0?`${a.occupiedHoles} lubang terisi`:'Tidak ada tanaman');
  found.sort((x,y)=>ORDER.indexOf(x[0])-ORDER.indexOf(y[0]));
  return [a.id,{key:found[0][0],reasons:[...new Set(found.map(f=>f[1]))],last:log}];
 }));
}
