import type { AppNotification, StaffProfile, UserRole } from '@/types/entities';
import { hasPermission } from './policies';

export const ROLE_RANK: Record<UserRole, number> = { OWNER: 3, MANAGER: 2, FINANCE: 1, MARKETING: 1, OPERATOR: 1 };
export const isDirective = (n: AppNotification) => n.category === 'DIRECTIVE' || n.type === 'DIRECTIVE' || (n.type === 'ANNOUNCEMENT' && n.category !== 'SYSTEM');
export const isScheduled = (n: AppNotification, now = Date.now()) => Boolean(n.scheduledAt && Date.parse(n.scheduledAt) > now);
export const notificationRead = (n: AppNotification, id: string) => n.readByUserIds ? n.readByUserIds.includes(id) : n.isRead;
export function visibleNotification(n: AppNotification, user: StaffProfile, staff: Pick<StaffProfile, 'id' | 'role'>[], now = Date.now(), includePending = false): boolean {
  if (n.cancelledAt) return false;
  if (n.privateToUser && n.targetUserId !== user.id) return false;
  if (isScheduled(n, now)) return includePending && (n.senderId === user.id || user.role === 'OWNER');
  if (n.senderId === user.id || user.role === 'OWNER') return true;
  const target = n.targetUserId ? staff.find(s => s.id === n.targetUserId)?.role : n.targetRole === 'ALL' ? undefined : n.targetRole;
  const superior = target !== undefined && ROLE_RANK[user.role] > ROLE_RANK[target];
  if (superior) return true;
  if (isDirective(n) && !hasPermission(user.role, 'notifications.view', !!user.financeDelegated, user.permissionOverrides)) return false;
  return n.targetUserId ? n.targetUserId === user.id : !n.targetRole || n.targetRole === 'ALL' || n.targetRole === user.role;
}
export function jakartaDateTime(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Tanggal atau jam tidak valid.');
  const parsed = new Date(date + 'T' + time + ':00+07:00');
  if (!Number.isFinite(parsed.getTime()) || new Date(parsed.getTime() + 7 * 3600000).toISOString().slice(0, 16) !== date + 'T' + time) throw new Error('Tanggal atau jam tidak valid.');
  return parsed.toISOString();
}
export function reminderTime(date: string, time: string, leadMinutes: number): string | undefined {
  if (!Number.isInteger(leadMinutes) || leadMinutes < 0) return undefined;
  return new Date(Date.parse(jakartaDateTime(date, time)) - leadMinutes * 60000).toISOString();
}
export const isTaskOverdue = (task: {dueDate:string;dueTime?:string;status:string}, now = Date.now()) =>
  !['SELESAI','DIBATALKAN'].includes(task.status) && Date.parse(jakartaDateTime(task.dueDate, task.dueTime || '23:59')) < now;
export function formatJakartaTimestamp(value: string) {
  return new Intl.DateTimeFormat('id-ID', {timeZone:'Asia/Jakarta', day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).format(new Date(value)) + ' WIB';
}

/** Isi pesan mengikuti yang tampil di layar, ditambah alamat halamannya bila ada. */
export const notificationText=(n:Pick<AppNotification,'title'|'message'|'linkPath'>,origin:string)=>['*'+n.title.trim()+'*',n.message.trim(),...(n.linkPath&&n.linkPath!=='/notifikasi'&&n.linkPath.startsWith('/')?[origin+n.linkPath]:[])].filter(Boolean).join('\n\n');
