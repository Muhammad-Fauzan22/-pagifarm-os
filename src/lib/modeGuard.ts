import { hasPermission } from '@/domain/policies';
import type { DataMode, StaffProfile } from '@/types/entities';

export const SUPABASE_NOT_IMPLEMENTED_MESSAGE =
  'Mode produksi Supabase belum tersedia pada versi ini. Tidak ada pembacaan maupun penulisan ke IndexedDB lokal.';

export function assertLocalModeOnly(dataMode: DataMode): void {
  if (dataMode === 'supabase') {
    throw new Error(SUPABASE_NOT_IMPLEMENTED_MESSAGE);
  }
}

export function canPerformModeOperation(
  dataMode: DataMode,
  role: StaffProfile['role'],
  permission: Parameters<typeof hasPermission>[1]
): boolean {
  if (dataMode === 'supabase') return false;
  return hasPermission(role, permission);
}
