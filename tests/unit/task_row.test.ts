import 'fake-indexeddb/auto';
import {beforeEach,describe,expect,it} from 'vitest';
import {db} from '@/repositories/local/db';
import {editTaskRowTx} from '@/repositories/local/taskRowEngine';
import {createTaskTx} from '@/repositories/local/engine';
import type {StaffProfile} from '@/types/entities';
import {getJakartaToday,addCalendarDays} from '@/utils/format';
import {jakartaDateTime} from '@/domain/coordination';
const owner={id:'qa-owner',fullName:'QA Owner',role:'OWNER',isActive:true} as StaffProfile;
const old={...owner,id:'qa-old',role:'OPERATOR'} as StaffProfile;
const next={...owner,id:'qa-new',role:'OPERATOR'} as StaffProfile;
describe('task row editing and notification integrity',()=>{
 beforeEach(async()=>{for(const t of [db.staff,db.tasks,db.notifications,db.auditLogs])await t.clear();await db.staff.bulkPut([owner,old,next]);});
 it('reassignment cancels only pending reminders, retains prior history, notifies both PICs and schedules new reminder',async()=>{
  const d=addCalendarDays(getJakartaToday(),2),rem=jakartaDateTime(d,'10:00');
  const task=await createTaskTx({title:'QA tugas',description:'Awal',assignedToId:old.id,startDate:getJakartaToday(),dueDate:d,dueTime:'17:00',reminderAt:rem,priority:'SEDANG',status:'BELUM_DIKERJAKAN',isRecurring:false},owner);
  const req={id:task.id,expectedUpdatedAt:task.updatedAt,reason:'Jadwal QA diperbarui',fields:{title:'QA tugas baru',description:'Edit',assignedToId:next.id,dueDate:d,dueTime:'16:00',reminderAt:jakartaDateTime(d,'11:00'),priority:'TINGGI' as const}};
  await expect(editTaskRowTx(req,old)).rejects.toMatchObject({status:403});
  await editTaskRowTx(req,owner);expect(await db.tasks.get(task.id)).toMatchObject({title:'QA tugas baru',assignedToId:next.id,dueTime:'16:00',status:task.status});
  const n=await db.notifications.toArray();expect(n.find(x=>x.id==='task-'+task.id)?.cancelledAt).toBeUndefined();expect(n.find(x=>x.id==='task-reminder-'+task.id)?.cancelledAt).toBeTruthy();expect(n.filter(x=>x.targetUserId===next.id&&x.scheduledAt&&!x.cancelledAt)).toHaveLength(1);expect(n.filter(x=>x.targetUserId===old.id&&x.title.includes('dialihkan'))).toHaveLength(1);
  await expect(editTaskRowTx(req,owner)).rejects.toMatchObject({status:409});
 });
 it('rejects editing a closed task or a reminder after deadline',async()=>{
  const d=addCalendarDays(getJakartaToday(),2);
  const task=await createTaskTx({title:'QA tugas',assignedToId:old.id,startDate:getJakartaToday(),dueDate:d,dueTime:'17:00',priority:'SEDANG',status:'BELUM_DIKERJAKAN',isRecurring:false},owner);
  const req={id:task.id,expectedUpdatedAt:task.updatedAt,reason:'Uji QA',fields:{title:'QA edit',description:'',assignedToId:old.id,dueDate:d,dueTime:'16:00',reminderAt:jakartaDateTime(d,'18:00'),priority:'TINGGI' as const}};
  await expect(editTaskRowTx(req,owner)).rejects.toThrow('sebelum tenggat');
  await db.tasks.update(task.id,{status:'SELESAI'});await expect(editTaskRowTx(req,owner)).rejects.toThrow('ditutup');
 });
});
