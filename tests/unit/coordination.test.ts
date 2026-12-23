import {describe,it,expect} from 'vitest';
import {visibleNotification, notificationRead, isTaskOverdue, jakartaDateTime, reminderTime} from '@/domain/coordination';
import {hasPermission} from '@/domain/policies';
import type {AppNotification, StaffProfile, UserRole} from '@/types/entities';
const staff=(id:string,role:UserRole,permissionOverrides?:StaffProfile['permissionOverrides']):StaffProfile=>({id,role,email:id+'@example.test',fullName:id,isActive:true,createdAt:'',updatedAt:'',permissionOverrides});
const owner=staff('owner','OWNER'), manager=staff('manager','MANAGER'), worker=staff('worker','OPERATOR'), other=staff('other','OPERATOR');
const people=[owner,manager,worker,other];
const notice:AppNotification={id:'n1',type:'DIRECTIVE',category:'DIRECTIVE',targetUserId:'worker',senderId:'owner',title:'T',message:'M',linkPath:'/tugas',isRead:false,createdAt:'2026-12-18T00:00:00Z',dedupKey:'n1'};
describe('Shared coordination',()=>{
 it('only Owner can send by default; explicit grant enables another account',()=>{
  expect(hasPermission('OWNER','notifications.create')).toBe(true);
  expect(hasPermission('MANAGER','notifications.create')).toBe(false);
  expect(hasPermission('OPERATOR','notifications.create',false,{grant:['notifications.create']})).toBe(true);
 });
 it('lets target and higher roles see, not same-level peers',()=>{
  expect(visibleNotification(notice,worker,people)).toBe(true);
  expect(visibleNotification(notice,manager,people)).toBe(true);
  expect(visibleNotification(notice,other,people)).toBe(false);
  expect(visibleNotification({...notice,targetUserId:'owner'},manager,people)).toBe(false);
 });
 it('respects explicit revoke and protects private calendar notices',()=>{
  expect(visibleNotification(notice,staff('worker','OPERATOR',{revoke:['notifications.view']}),people)).toBe(false);
  expect(visibleNotification({...notice,privateToUser:true},owner,people)).toBe(false);
  expect(visibleNotification({...notice,privateToUser:true},worker,people)).toBe(true);
 });
 it('future scheduled items are hidden from inboxes until the trigger; pending sender and owner can inspect',()=>{
  const n={...notice,scheduledAt:'2026-12-19T00:00:00Z'};
  const t=Date.parse('2026-12-18T00:00:00Z');
  expect(visibleNotification(n,worker,people,t,true)).toBe(false);
  expect(visibleNotification(n,owner,people,t,true)).toBe(true);
  expect(visibleNotification(n,worker,people,t,false)).toBe(false);
  expect(visibleNotification(n,worker,people,t+86400000)).toBe(true);
  expect(visibleNotification({...n,cancelledAt:n.createdAt},worker,people,t+86400000)).toBe(false);
 });
 it('read is per user and does not mark another recipient read',()=>{
  expect(notificationRead({...notice,isRead:true,readByUserIds:['owner']},worker.id)).toBe(false);
 });
 it('WIB timestamps and minute reminders are exact',()=>{
  expect(jakartaDateTime('2026-12-18','17:30')).toBe('2026-12-18T10:30:00.000Z');
  expect(reminderTime('2026-12-18','17:30',90)).toBe('2026-12-18T09:00:00.000Z');
  expect(isTaskOverdue({dueDate:'2026-12-18',dueTime:'17:30',status:'BELUM_DIKERJAKAN'},Date.parse('2026-12-18T10:31:00Z'))).toBe(true);
  expect(isTaskOverdue({dueDate:'2026-12-18',dueTime:'17:30',status:'SELESAI'},Date.parse('2026-12-18T10:31:00Z'))).toBe(false);
 });
});
