import type {Permission} from '@/domain/policies';
import {getJakartaToday} from '@/utils/format';
import {db} from '@/repositories/local/db';
import {cloudCommand,isCloud} from '@/repositories/cloud/client';
import {checkWorkrow,parseWorkrow,updateWorktable,type WorkRow,type WorkValues,type WorktableKey} from '@/domain/worktables';
/** Simpan atau arsipkan satu baris catatan pendukung. values null berarti arsipkan. */
export async function saveWorkrow(group:WorktableKey,row:{id:string;old?:WorkRow},values:WorkValues|null,actor?:{id:string;isOwner:boolean;can:(p:Permission)=>boolean}){
 const p=parseWorkrow({group,id:row.id,expectedUpdatedAt:row.old?.updatedAt??null,values:values??{},archive:values===null});
 if(isCloud){
  // Penolakan yang sudah pasti dijelaskan di formulir tanpa menunggu server.
  if(actor){const now=await db.settings.toCollection().first();if(now)checkWorkrow(now.worktables??{},p,actor,getJakartaToday());}
  await cloudCommand('saveWorktableRow',[p]);return;}
 await db.transaction('rw',db.settings,async()=>{const latest=await db.settings.toCollection().first();if(!latest)throw new Error('Pengaturan belum tersedia.');if(actor)checkWorkrow(latest.worktables??{},p,actor,getJakartaToday());await db.settings.update(latest.id,{worktables:updateWorktable(latest.worktables??{},p,new Date().toISOString())});});
}
