import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {LoadingState} from '@/components/ui';
import {LEARN_MIN,learnFromHarvests,sowingAdvice,type Lesson,type SowingAdvice} from '@/domain/ownerReport';
import {formatDateShort,formatKg,formatNumber,getJakartaToday} from '@/utils/format';
import {ReportTable} from './ReportTable';

const sow=(r:SowingAdvice)=>r.sow===null?'Lengkapi '+r.missing.join(', '):r.sow===0?'Sudah cukup':formatNumber(r.sow)+' benih';
const late=(n:number)=>n===0?'Tepat waktu':`${Math.abs(n)} hari lebih ${n>0?'lambat':'cepat'}`;
export function SowingPanel(){
 const today=getJakartaToday(),d=useLiveQuery(async()=>({varieties:await db.crops.toArray(),orders:await db.salesOrders.toArray(),nursery:await db.nurseryBatches.toArray(),cycles:await db.plantingCycles.toArray(),harvests:await db.harvestRecords.toArray()}),[]);
 if(!d)return <LoadingState/>;
 const advice=sowingAdvice(d,today),names=new Map(d.varieties.map(v=>[v.id,v.varietyName])),lessons=[...learnFromHarvests(d.cycles,d.harvests).values()].map(l=>({...l,id:l.varietyId,name:names.get(l.varietyId)??'Komoditas dihapus'})).sort((a,b)=>b.cycles-a.cycles);
 return <div className="space-y-6">
  <section className="space-y-3"><div><h2 className="text-base font-semibold text-ink">Semai minggu ini</h2><p className="text-sm text-ink-secondary">Supaya penjualan rata-rata 4 minggu terakhir tetap terpenuhi saat tanaman ini dipanen. Semai yang sudah dicatat minggu ini sudah dikurangkan.</p></div>
   <ReportTable<SowingAdvice> name="Saran semai" rows={advice} title={r=>r.name} amount={sow} detail={r=>`Terjual ${formatKg(r.weeklyKg)} per minggu${r.harvestDate?' · panen sekitar '+formatDateShort(r.harvestDate):''}`} empty="Belum ada penjualan 4 minggu terakhir, jadi belum ada saran." columns={[{label:'Komoditas',show:r=>r.name},{label:'Terjual per minggu',right:true,show:r=>formatKg(r.weeklyKg)},{label:'Perlu disemai',right:true,show:r=>r.need===null?'—':formatNumber(r.need)},{label:'Sudah disemai',right:true,show:r=>formatNumber(r.sown)},{label:'Saran',right:true,show:r=><strong className="text-ink">{sow(r)}</strong>},{label:'Panen sekitar',show:r=>r.harvestDate?formatDateShort(r.harvestDate):'—'}]}/></section>
  <section className="space-y-3"><div><h2 className="text-base font-semibold text-ink">Estimasi dibandingkan panen nyata</h2><p className="text-sm text-ink-secondary">Dari tanaman yang sudah selesai. Setelah {LEARN_MIN} kali panen selesai, saran semai mengikuti hasil nyata kebun Anda.</p></div>
   <ReportTable<Lesson&{id:string;name:string}> name="Estimasi dan panen nyata" rows={lessons} title={r=>r.name} amount={r=>formatNumber(r.ratio*100)+'%'} detail={r=>`${r.cycles} tanaman selesai · ${formatKg(r.actualKg)} dari ${formatKg(r.estimatedKg)} · ${late(r.lateDays)}`} empty="Belum ada tanaman yang selesai dipanen." columns={[{label:'Komoditas',show:r=>r.name},{label:'Tanaman selesai',right:true,show:r=>r.cycles},{label:'Estimasi',right:true,show:r=>formatKg(r.estimatedKg)},{label:'Panen nyata',right:true,show:r=>formatKg(r.actualKg)},{label:'Tercapai',right:true,show:r=>formatNumber(r.ratio*100)+'%'},{label:'Waktu panen',show:r=>late(r.lateDays)},{label:'Dipakai untuk saran',show:r=>r.used?'Ya':`Belum, perlu ${LEARN_MIN} panen`}]}/></section>
 </div>;
}
