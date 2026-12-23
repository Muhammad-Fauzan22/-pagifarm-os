export type SyncState = 'Memuat' | 'Terhubung' | 'Menyimpan' | 'Tersimpan' | 'Gagal simpan' | 'Gagal muat';
let status:SyncState='Memuat';
const listeners=new Set<()=>void>();
export const readSync=()=>status;
export function subscribeSync(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export function setSync(next:SyncState){
 if(next===status)return;
 status=next;listeners.forEach(fn=>fn());
}
