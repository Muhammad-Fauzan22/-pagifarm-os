/**
 * PagiFarm OS V3 — Batch 4: Pelatihan/Bisdev, Pengumuman Owner & Arsip Pasca-Ekspor
 */

import { calculateTrainingEventAllocation } from './v3Contracts';

export interface OwnerAnnouncement {
  id: string;
  title: string;
  body: string;
  targetRoles: string[]; // ['ALL'] atau daftar peran spesifik
  createdAtIso: string;
  createdBy: string;
  active: boolean;
}

export function isAnnouncementVisibleForRole(
  announcement: OwnerAnnouncement,
  userRole: string,
): boolean {
  if (!announcement.active) return false;
  if (announcement.targetRoles.includes('ALL')) return true;
  return announcement.targetRoles.some(
    (r) => r.trim().toUpperCase() === userRole.trim().toUpperCase(),
  );
}

export interface TrainingEventSummaryInput {
  id: string;
  title: string;
  eventDate: string;
  participants: number;
  revenueIdr: number;
  expenseIdr: number;
  primaryShareBps?: number;
}

export function summarizeTrainingEvent(input: TrainingEventSummaryInput) {
  const allocation = calculateTrainingEventAllocation({
    revenueIdr: input.revenueIdr,
    expenseIdr: input.expenseIdr,
    primaryShareBps: input.primaryShareBps ?? 6000,
  });

  return {
    id: input.id,
    title: input.title,
    eventDate: input.eventDate,
    participants: Math.max(0, Math.round(input.participants)),
    ...allocation,
  };
}

export interface ArchivePurgeCheckInput {
  userRole: string;
  explicitPurgeDelegated: boolean;
  exportVerified: boolean;
  exportChecksum?: string;
}

/**
 * Pengaman penghapusan data lama pasca-ekspor (anti-penuh database).
 * Bersifat opsional (reminder), TIDAK wajib dihapus, dan dikunci hanya untuk
 * Owner atau akun yang diberi otorisasi eksplisit SETELAH ekspor terverifikasi.
 */
export function canPurgeArchivedPeriod(input: ArchivePurgeCheckInput): {
  allowed: boolean;
  reason?: string;
} {
  const isOwner = input.userRole.trim().toUpperCase() === 'OWNER';
  if (!isOwner && !input.explicitPurgeDelegated) {
    return {
      allowed: false,
      reason: 'Hanya Owner (Najwa) atau akun berotorisasi eksplisit yang dapat menghapus arsip data.',
    };
  }
  if (!input.exportVerified || !input.exportChecksum?.trim()) {
    return {
      allowed: false,
      reason: 'Ekspor arsip untuk periode ini harus diverifikasi terlebih dahulu sebelum data dapat dihapus.',
    };
  }
  return { allowed: true };
}
