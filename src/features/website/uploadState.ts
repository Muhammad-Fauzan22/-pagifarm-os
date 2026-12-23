import {useSyncExternalStore} from 'react';
const listeners=new Set<()=>void>();
let pending=false;
const read=()=>pending;
const watch=(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
const change=(value:boolean)=>{pending=value;listeners.forEach(fn=>fn());};
export function startMediaUpload(){
 if(pending)throw Error('Gambar lain masih diunggah.');
 change(true);
 let ended=false;
 return ()=>{if(!ended){ended=true;change(false);}};
}
export function useMediaUpload(){return useSyncExternalStore(watch,read,read);}
