import { describe, expect, it } from 'vitest';
import {
  buildAutoHarvestPayload,
  MAX_ATTACHMENT_BYTES,
  validateAttachmentFile,
} from '../../src/domain/batch2Production';

describe('Batch 2 — Production Field Helpers & Attachment Validation', () => {
  it('accepts valid monitoring attachments (png, jpg, pdf, docx) up to 5 MB', () => {
    expect(validateAttachmentFile('cek-ph.png', 250_000, 'monitoring').valid).toBe(true);
    expect(validateAttachmentFile('laporan.pdf', 1_200_000, 'monitoring').valid).toBe(true);
    expect(validateAttachmentFile('catatan.docx', 500_000, 'monitoring').valid).toBe(true);
    expect(validateAttachmentFile('script.exe', 1000, 'monitoring').valid).toBe(false);
    expect(validateAttachmentFile('foto-besar.jpg', MAX_ATTACHMENT_BYTES + 1, 'monitoring').valid).toBe(false);
  });

  it('restricts incident photo attachments to images only (png, jpg, jpeg)', () => {
    expect(validateAttachmentFile('pompa.jpg', 300_000, 'incident').valid).toBe(true);
    expect(validateAttachmentFile('daun.PNG', 300_000, 'incident').valid).toBe(true);
    expect(validateAttachmentFile('dokumen.pdf', 300_000, 'incident').valid).toBe(false);
  });

  it('builds automatic harvest payload with kg→integer gram auto-Bruto and WIB submit time', () => {
    const res = buildAutoHarvestPayload(
      { gradeAKg: 10.5, gradeBKg: 2.25, offGradeKg: 0.75, rompesanKg: 0.5 },
      new Date('2026-12-18T01:15:00Z'), // 08:15 WIB
    );

    expect(res.harvestDateWib).toBe('2026-12-18');
    expect(res.harvestTimeWib).toBe('08:15 WIB');
    expect(res.totals.gradeAGrams).toBe(10500);
    expect(res.totals.brutoGrams).toBe(14000);
    expect(res.totals.sellableGrams).toBe(12750);
  });
});
