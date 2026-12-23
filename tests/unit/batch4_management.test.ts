import { describe, expect, it } from 'vitest';
import {
  canPurgeArchivedPeriod,
  isAnnouncementVisibleForRole,
  summarizeTrainingEvent,
} from '../../src/domain/batch4Management';

describe('Batch 4 — Training 60/40, Owner Announcements & Post-Export Archive Guard', () => {
  it('filters owner announcements by active status and target role', () => {
    const ann = {
      id: 'ANN-1',
      title: 'Cek pompa zona C',
      body: 'Pastikan tandon penuh.',
      targetRoles: ['OPERATOR', 'MANAGER'],
      createdAtIso: '2026-12-18T00:00:00.000Z',
      createdBy: 'Najwa',
      active: true,
    };
    expect(isAnnouncementVisibleForRole(ann, 'OPERATOR')).toBe(true);
    expect(isAnnouncementVisibleForRole(ann, 'FINANCE')).toBe(false);
    expect(isAnnouncementVisibleForRole({ ...ann, active: false }, 'OPERATOR')).toBe(false);
  });

  it('summarizes training event profit with exact 60/40 integer allocation', () => {
    const ev = summarizeTrainingEvent({
      id: 'TRN-01',
      title: 'Kelas Hidroponik Dasar',
      eventDate: '2026-12-20',
      participants: 20,
      revenueIdr: 10_000_000,
      expenseIdr: 3_333_333,
    });
    expect(ev.netProfitIdr).toBe(6_666_667);
    expect(ev.primaryShareIdr + ev.secondaryShareIdr).toBe(6_666_667);
  });

  it('locks post-export archive deletion to owner/delegated with verified checksum', () => {
    expect(
      canPurgeArchivedPeriod({
        userRole: 'OPERATOR',
        explicitPurgeDelegated: false,
        exportVerified: true,
        exportChecksum: 'sha256:abc',
      }).allowed,
    ).toBe(false);

    expect(
      canPurgeArchivedPeriod({
        userRole: 'OWNER',
        explicitPurgeDelegated: false,
        exportVerified: false,
        exportChecksum: '',
      }).allowed,
    ).toBe(false);

    expect(
      canPurgeArchivedPeriod({
        userRole: 'OWNER',
        explicitPurgeDelegated: false,
        exportVerified: true,
        exportChecksum: 'sha256:verified123',
      }).allowed,
    ).toBe(true);
  });
});
