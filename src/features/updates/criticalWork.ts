// Keep the reload guard independent of React and business data.
let pending=0;
let frozen=false;
const listeners=new Set<()=>void>();
const emit=()=>listeners.forEach(fn=>fn());
export function subscribeCriticalWork(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export function pendingCriticalWork(){return pending;}
export function beginCriticalWork(){
 if(frozen)throw new Error('Pembaruan sedang diterapkan. Silakan tunggu.');
 pending++;emit();let done=false;
 return ()=>{if(!done){done=true;pending--;emit();}};
}
export async function trackCriticalWork<T>(fn:()=>Promise<T>):Promise<T>{
 const done=beginCriticalWork();try{return await fn();}finally{done();}
}
/** JS event loop makes this check+lock atomic in the current tab. */
export function freezeCriticalWork():boolean{if(pending||frozen)return false;frozen=true;return true;}
export function unfreezeCriticalWork(){frozen=false;emit();}
