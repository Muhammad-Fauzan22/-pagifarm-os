import {serverReady} from '@/app/serverReady';
import {useState,type FormEvent} from 'react';
import type {GrowingArea,MonitoringLog,StaffProfile} from '@/types/entities';
import {mayCorrectMonitoring,monitoringCorrectionValues,type MonitoringCorrectionFields,type MonitoringCorrectionPatch} from '@/domain/monitoringCorrection';
import {measurementKeys,measurementLabels} from '@/domain/monitoringMeasurements';
import {monitoringStatusLabel} from '@/domain/monitoringHistory';
import {correctMonitoringTx} from '@/repositories/local/store';
import {generateId} from '@/utils/id';
import {Button,ErrorBanner,Input,Modal,Select,Textarea} from '@/components/ui';
const numericKeys=[...measurementKeys,'ph','ppm','ec','waterTempC','ambientTempC','humidityPct','waterAddedL'] as const;
const labels:Record<keyof MonitoringCorrectionFields,string>={...measurementLabels,ph:'pH lama (fase tidak tercatat)',ppm:'PPM lama (fase tidak tercatat)',ec:'EC',waterTempC:'Suhu air (°C)',waterAddedL:'Air ditambah (liter)',weather:'Cuaca',ambientTempC:'Suhu udara (°C)',humidityPct:'Kelembapan (%)',inspectionDate:'Tanggal',inspectionTime:'Jam WIB',shift:'Shift',areaId:'Area',waterLevel:'Level air',pumpCondition:'Pompa',waterCirculation:'Sirkulasi',plantCondition:'Kondisi tanaman',gullyCleanliness:'Kebersihan gully',areaCleanliness:'Kebersihan area',pestObservation:'Observasi hama',nutrientCondition:'Kondisi nutrisi',correctiveAction:'Tindakan korektif',notes:'Catatan'};
const asText=(v:unknown)=>v==null?'':String(v);
const display=(v:unknown)=>v==null||v===''?'—':String(v);
const options=(values:string[])=>values.map(value=>({value,label:monitoringStatusLabel(value)}));
const parseNumber=(s:string)=>{if(!s.trim())return null;if(!/^-?\d+(?:[.,]\d+)?$/.test(s.trim()))throw new Error('Masukkan angka tanpa pemisah ribuan.');return Number(s.replace(',','.'));};
export function MonitoringRowEditor({log,areas,actor,onClose,onSaved}:{log:MonitoringLog;areas:GrowingArea[];actor:StaffProfile;onClose:()=>void;onSaved:()=>void}){
 const [baseline]=useState(()=>monitoringCorrectionValues(log));
 const [form,setForm]=useState(()=>Object.fromEntries(Object.entries(baseline).map(([k,v])=>[k,asText(v)])) as Record<keyof MonitoringCorrectionFields,string>);
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [requestId]=useState(generateId);
 const editable=mayCorrectMonitoring(actor,log);
 const update=(key:keyof MonitoringCorrectionFields,value:string)=>setForm(f=>({...f,[key]:value}));
 const submit=async(e:FormEvent)=>{e.preventDefault();if(!editable||busy)return;setError('');setBusy(true);try{
  const fields=Object.fromEntries(Object.entries(form).filter(([key,value])=>value!==asText(baseline[key as keyof MonitoringCorrectionFields])).map(([key,value])=>[key,numericKeys.includes(key as typeof numericKeys[number])?parseNumber(value):key==='waterLevel'||key==='weather'?(value||null):value])) as MonitoringCorrectionPatch;
  await correctMonitoringTx({id:log.id,expectedUpdatedAt:log.updatedAt,requestId,reason,fields},actor);
  onSaved();onClose();
 }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan koreksi.');}finally{setBusy(false);}};
 const locked=!editable||busy;
 const field=(key:keyof MonitoringCorrectionFields,type='text')=><Input key={key} label={labels[key]} type={type} inputMode={numericKeys.includes(key as typeof numericKeys[number])?'decimal':undefined} value={form[key]} onChange={e=>update(key,e.target.value)} disabled={locked}/>;
 const pick=(key:keyof MonitoringCorrectionFields,values:string[])=><Select key={key} label={labels[key]} options={options(values)} value={form[key]} onChange={e=>update(key,e.target.value)} disabled={locked}/>;
 const unknown='TIDAK_TERCATAT';
 return <Modal open onClose={()=>{if(!busy)onClose();}} title={editable?'Koreksi Catatan Monitoring':'Detail Catatan Monitoring'}>
  <form onSubmit={submit} className="space-y-4">
   {error&&<ErrorBanner message={error}/>}
   <p className="text-sm text-ink-secondary">{log.historicalSource?'Sumber Excel: '+log.historicalSource.sheet.trim()+' #'+log.historicalSource.row+'. Sumber asli tetap utuh.':'Catatan asli dan riwayat koreksi dipertahankan.'} {editable?'Ubah hanya kolom yang keliru.':'Akun Anda hanya dapat membaca catatan ini.'}</p>
   <div className="grid grid-cols-2 gap-3">{field('inspectionDate','date')}{field('inspectionTime','time')}{pick('shift',['PAGI','SORE',unknown])}<Select label="Area" value={form.areaId} onChange={e=>update('areaId',e.target.value)} disabled={locked} options={areas.filter(a=>a.id===log.areaId||(!a.isArchived&&a.verificationStatus!=='provisional')).map(a=>({value:a.id,label:a.code+' — '+a.name}))}/></div>
   <div className="grid grid-cols-2 gap-3">{measurementKeys.map(k=>field(k))}{log.measurementVersion!==2&&<>{field('ph')}{field('ppm')}</>}{(['ec','waterTempC','ambientTempC','humidityPct'] as const).map(k=>field(k))}</div>
   <div className="grid grid-cols-2 gap-3">{serverReady&&<>{field('waterAddedL')}{pick('weather',['','CERAH','BERAWAN','HUJAN'])}</>}{pick('waterLevel',['','CUKUP','RENDAH','KRITIS'])}{pick('pumpCondition',[unknown,'LANCAR','TERSUMBAT','MATI','LAINNYA'])}{pick('waterCirculation',[unknown,'BAIK','LEMAH','BERHENTI'])}{pick('plantCondition',[unknown,'SEHAT','LAYU_RINGAN','STRES','SAKIT'])}{pick('gullyCleanliness',[unknown,'BERSIH','PERLU_DIBERSIHKAN','KOTOR'])}{pick('areaCleanliness',[unknown,'BERSIH','PERLU_DIBERSIHKAN','KOTOR'])}</div>
   {log.historicalSource?.plantConditionRaw&&<p className="text-xs text-ink-muted">Teks kondisi tanaman dari Excel: {log.historicalSource.plantConditionRaw}</p>}
   {(['pestObservation','nutrientCondition','correctiveAction','notes'] as const).map(k=><Textarea key={k} label={labels[k]} value={form[k]} onChange={e=>update(k,e.target.value)} disabled={locked}/>)}
   {log.correctionHistory?.length? <details className="border border-line rounded-input p-3"><summary className="cursor-pointer text-sm font-semibold">Riwayat koreksi ({log.correctionHistory.length})</summary>{log.correctionHistory.slice().reverse().map(c=><div key={c.requestId} className="border-t border-line mt-2 pt-2 text-sm"><strong>{new Date(c.correctedAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB</strong><p>{c.reason}</p>{Object.entries(c.after).map(([k,v])=><p key={k} className="break-words">{labels[k as keyof MonitoringCorrectionFields]}: {display(c.before[k as keyof MonitoringCorrectionFields])} → {display(v)}</p>)}</div>)}</details>:null}
   {editable&&<Textarea label="Alasan koreksi" value={reason} onChange={e=>setReason(e.target.value)} required minLength={5} maxLength={500} disabled={busy}/>}
   <div className="flex justify-end gap-2"><Button variant="outline" type="button" disabled={busy} onClick={onClose}>{editable?'Batal':'Tutup'}</Button>{editable&&<Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan Koreksi'}</Button>}</div>
  </form>
 </Modal>;
}
