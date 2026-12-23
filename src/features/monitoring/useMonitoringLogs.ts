import {useEffect,useMemo,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {isCloud} from '@/repositories/cloud/client';
import {readMonitoringArchive} from '@/repositories/local/store';
import {monitoringCutoff} from '@/domain/runtimeArchive';
import {getJakartaToday} from '@/utils/format';
import type {MonitoringLog} from '@/types/entities';
/** Catatan 60 hari terakhir ada di perangkat. Periode yang lebih lama diambil dari arsip server saat dibutuhkan. */
export function useMonitoringLogs(from:string,to:string){
 const local=useLiveQuery(()=>db.monitoringLogs.toArray(),[]);
 const [old,setOld]=useState<{key:string;rows:MonitoringLog[];error:string}>({key:'',rows:[],error:''});
 const cutoff=monitoringCutoff(getJakartaToday()),needed=isCloud&&from<cutoff,end=to<cutoff?to:cutoff,key=needed?from+'|'+end:'';
 useEffect(()=>{
  if(!key)return;let active=true;const [start,stop]=key.split('|');
  readMonitoringArchive(start,stop).then(rows=>{if(active)setOld({key,rows,error:''});},()=>{if(active)setOld({key,rows:[],error:'Catatan lama belum bisa dimuat. Angka di bawah hanya mencakup catatan yang ada di perangkat ini.'});});
  return ()=>{active=false;};
 },[key]);
 const ready=!key||old.key===key;
 const logs=useMemo(()=>{if(!local||!ready)return undefined;if(!key)return local;const ids=new Set(local.map(l=>l.id));return [...local,...old.rows.filter(l=>!ids.has(l.id))];},[local,old,key,ready]);
 return {logs,error:key&&ready?old.error:''};
}
