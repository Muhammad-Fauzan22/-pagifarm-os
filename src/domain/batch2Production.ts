/**
 * PagiFarm OS V3 — Batch 2: Helper Produksi Lapangan & Validasi Lampiran
 * - Monitoring: menerima png, jpg, jpeg, pdf, doc, docx (maks. 5 MB)
 * - Temuan    : menerima foto png, jpg, jpeg (maks. 5 MB)
 * - Panen     : input langsung kg (Grade A, Grade B, Off Grade, Rompesan)
 *               → dikonversi ke integer gram + Bruto otomatis + jam submit WIB.
 */

import { calculateHarvestTotalsGrams, type HarvestGradeInputKg, type HarvestTotalsGrams } from './v3Contracts';
import { getCurrentSubmitTimestampWib } from './dynamicOptions';

export const MONITORING_ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'pdf', 'doc', 'docx'] as const;
export const INCIDENT_PHOTO_EXTENSIONS = ['png', 'jpg', 'jpeg'] as const;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB (ramah kuota free-tier)

export interface AttachmentValidationResult {
  valid: boolean;
  extension: string;
  reason?: string;
}

export function validateAttachmentFile(
  fileName: string,
  sizeBytes: number,
  mode: 'monitoring' | 'incident',
): AttachmentValidationResult {
  const parts = fileName.trim().toLowerCase().split('.');
  const extension = parts.length > 1 ? parts[parts.length - 1] : '';
  const allowed: readonly string[] =
    mode === 'monitoring' ? MONITORING_ALLOWED_EXTENSIONS : INCIDENT_PHOTO_EXTENSIONS;

  if (!allowed.includes(extension)) {
    return {
      valid: false,
      extension,
      reason: `Format file .${extension || '(tanpa ekstensi)'} tidak didukung. Gunakan: ${allowed.join(', ')}.`,
    };
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      valid: false,
      extension,
      reason: 'Ukuran file tidak valid atau kosong.',
    };
  }

  if (sizeBytes > MAX_ATTACHMENT_BYTES) {
    return {
      valid: false,
      extension,
      reason: 'Ukuran file melebihi batas 5 MB. Kompres gambar terlebih dahulu.',
    };
  }

  return { valid: true, extension };
}

export interface AutoHarvestPayload {
  harvestDateWib: string;
  harvestTimeWib: string;
  submittedAtIso: string;
  totals: HarvestTotalsGrams;
}

/**
 * Membangun payload panen otomatis dari input kg per grade tanpa input jam manual.
 */
export function buildAutoHarvestPayload(
  gradesKg: HarvestGradeInputKg,
  submittedAt: Date = new Date(),
): AutoHarvestPayload {
  const ts = getCurrentSubmitTimestampWib(submittedAt);
  const totals = calculateHarvestTotalsGrams(gradesKg);

  return {
    harvestDateWib: ts.dateWib,
    harvestTimeWib: ts.timeWib,
    submittedAtIso: ts.isoUtc,
    totals,
  };
}
