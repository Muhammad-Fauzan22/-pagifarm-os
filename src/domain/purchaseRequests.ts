import type {WorkRow,WorkValues} from './worktables';
export const REQUEST_STATUSES=['Menunggu','Disetujui','Ditolak','Dibeli'] as const;
export type RequestStatus=typeof REQUEST_STATUSES[number];
export interface RequestActor {id:string;canDecide:boolean}
/**
 * Semua anggota tim boleh meminta. Memutuskan (disetujui, ditolak, dibeli) hanya untuk yang mengurus pembelian, tanpa batas nominal.
 * Peminta boleh mengubah atau menghapus miliknya selama belum diputuskan. Dipakai aplikasi dan server.
 */
export function checkRequest(old:WorkRow|undefined,next:WorkValues|null,actor:RequestActor):void{
 const deny=(m:string)=>{throw Object.assign(new Error(m),{status:403});};
 if(next){if(!(REQUEST_STATUSES as readonly string[]).includes(String(next.status)))throw new Error('Status permintaan tidak dikenal.');if(old&&next.by!==old.values.by)deny('Nama peminta tidak bisa diganti.');if(!old&&next.by!==actor.id)deny('Permintaan harus atas nama sendiri.');}
 if(actor.canDecide)return;
 if(next&&next.status!=='Menunggu'||next?.decision&&next.decision!==old?.values.decision)deny('Persetujuan hanya bisa diberikan oleh yang mengurus pembelian.');
 if(old&&(old.values.by!==actor.id||old.values.status!=='Menunggu'))deny('Permintaan ini milik orang lain atau sudah diputuskan.');
}
