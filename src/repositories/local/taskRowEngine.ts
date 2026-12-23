import {z} from 'zod';
import {db} from './db';
import {writeAuditLog} from './engine';
import {hasPermission} from '@/domain/policies';
import {jakartaDateTime,formatJakartaTimestamp} from '@/domain/coordination';
import type {StaffProfile} from '@/types/entities';
const schema=z.strictObject({id:z.string().min(1).max(120),expectedUpdatedAt:z.string().min(1).max(100),reason:z.string().trim().min(5).max(500),fields:z.strictObject({
 title:z.string().trim().min(1).max(120),description:z.string().trim().max(1000),assignedToId:z.string().min(1).max(120),dueDate:z.iso.date(),
 dueTime:z.string().regex(/^(?:([01]\d|2[0-3]):[0-5]\d)?$/),reminderAt:z.iso.datetime({offset:true}).nullable(),priority:z.enum(['RENDAH','SEDANG','TINGGI'])
})});
export type TaskRowInput=z.input<typeof schema>;
export async function editTaskRowTx(input:TaskRowInput,actor:StaffProfile){
 if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,'tasks.manage',!!actor.financeDelegated,actor.permissionOverrides))throw Object.assign(new Error('Akses ditolak.'),{status:403});
 const v=schema.parse(input);
 return db.transaction('rw',[db.tasks,db.staff,db.notifications,db.auditLogs],async()=>{
  const task=await db.tasks.get(v.id);if(!task)throw new Error('Tugas tidak ditemukan.');
  if(task.updatedAt!==v.expectedUpdatedAt)throw Object.assign(new Error('Tugas sudah berubah. Buka kembali editor.'),{status:409});
  if(['SELESAI','DIBATALKAN'].includes(task.status))throw new Error('Tugas sudah ditutup. Buka kembali tugas sebelum menjadwalkan ulang.');
  const f=v.fields;
  if(f.dueDate<task.startDate)throw new Error('Tenggat tidak boleh sebelum tanggal mulai.');
  const deadline=jakartaDateTime(f.dueDate,f.dueTime||'23:59');
  const target=await db.staff.get(f.assignedToId);
  if(!target?.isActive||!hasPermission(target.role,'tasks.view',!!target.financeDelegated,target.permissionOverrides))throw new Error('PIC tidak aktif atau tidak memiliki akses tugas.');
  const changedAssignment=f.assignedToId!==task.assignedToId,changedReminder=(f.reminderAt??undefined)!==task.reminderAt,changedDue=f.dueDate!==task.dueDate||f.dueTime!==(task.dueTime??'');
  if(f.reminderAt&&((changedReminder&&Date.parse(f.reminderAt)<=Date.now())||Date.parse(f.reminderAt)>Date.parse(deadline)))throw new Error('Pengingat harus sebelum tenggat dan pengingat baru harus di masa depan.');
  const stamp=new Date(Math.max(Date.now(),(Date.parse(task.updatedAt)||0)+1)).toISOString();
  const fields={...f,dueTime:f.dueTime||undefined,reminderAt:f.reminderAt??undefined};
  await db.tasks.update(task.id,{...fields,updatedAt:stamp});
  if(changedAssignment||changedReminder||changedDue||f.title!==task.title){
   const notices=await db.notifications.filter(n=>n.taskId===task.id&&!!n.scheduledAt&&!n.cancelledAt&&Date.parse(n.scheduledAt)>Date.now()).toArray();
   for(const n of notices)await db.notifications.update(n.id,{cancelledAt:stamp});
   const id='task-edit-'+task.id+'-'+stamp;
   await db.notifications.add({id,type:'TASK_ASSIGNED',category:'SYSTEM',targetUserId:f.assignedToId,senderId:actor.id,senderName:actor.fullName,title:'Tugas diperbarui: '+f.title,message:'Tenggat '+formatJakartaTimestamp(deadline),linkPath:'/tugas',isRead:false,readByUserIds:[],dedupKey:id,taskId:task.id,createdAt:stamp});
   if(changedAssignment){const rev=id+'-old-pic';await db.notifications.add({id:rev,type:'TASK_ASSIGNED',category:'SYSTEM',targetUserId:task.assignedToId,senderId:actor.id,senderName:actor.fullName,title:'Penugasan dialihkan: '+task.title,message:'Anda bukan lagi penanggung jawab tugas tersebut.',linkPath:'/tugas',isRead:false,readByUserIds:[],dedupKey:rev,taskId:task.id,createdAt:stamp});}
   if(f.reminderAt&&Date.parse(f.reminderAt)>Date.now()){const rem=id+'-reminder';await db.notifications.add({id:rem,type:'TASK_ASSIGNED',category:'SYSTEM',targetUserId:f.assignedToId,senderId:actor.id,senderName:actor.fullName,title:'Pengingat: '+f.title,message:'Tenggat '+formatJakartaTimestamp(deadline),linkPath:'/tugas',isRead:false,readByUserIds:[],dedupKey:rem,taskId:task.id,scheduledAt:f.reminderAt,createdAt:stamp});}
  }
  await writeAuditLog(actor,'CORRECT_TASK','tasks',task.id,JSON.stringify({reason:v.reason,before:Object.fromEntries(Object.keys(fields).map(k=>[k,task[k as keyof typeof task]])),after:fields}));
  return {id:task.id,updatedAt:stamp};
 });
}
