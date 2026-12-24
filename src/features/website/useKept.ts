import {useEffect,useState} from 'react';
import {beginCriticalWork} from '@/features/updates/criticalWork';
const PREFIX='pf_web_isian_';
const read=<T,>(key:string):T|null=>{try{const v=sessionStorage.getItem(PREFIX+key);return v?JSON.parse(v) as T:null;}catch{return null;}};
/** Isian yang belum disimpan. Tetap ada bila pengguna pindah halaman aplikasi, dan menahan pembaruan aplikasi sampai disimpan atau dibatalkan. */
export function useKept<T>(key:string,saved:T){
 const [state,setState]=useState<{key:string;value:T|null}>(()=>({key,value:read<T>(key)}));
 const value=state.key===key?state.value:read<T>(key);
 if(state.key!==key)setState({key,value});
 const dirty=value!==null&&JSON.stringify(value)!==JSON.stringify(saved);
 useEffect(()=>{if(!dirty)return;let end:(()=>void)|undefined;try{end=beginCriticalWork();}catch{/* pembaruan sedang dipasang */}
  const warn=(e:BeforeUnloadEvent)=>e.preventDefault();window.addEventListener('beforeunload',warn);return()=>{end?.();window.removeEventListener('beforeunload',warn);};},[dirty]);
 const set=(next:T|null)=>{setState({key,value:next});try{if(next===null)sessionStorage.removeItem(PREFIX+key);else sessionStorage.setItem(PREFIX+key,JSON.stringify(next));}catch{/* penyimpanan peramban penuh atau ditutup */}};
 return {value:value??saved,dirty,set,discard:()=>set(null)};
}
