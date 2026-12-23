import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DYNAMIC_OPTIONS,
  addDynamicOption,
  getActiveOptionLabels,
  getCurrentSubmitTimestampWib,
  getPageGuide,
  renameDynamicOption,
  toggleDynamicOption,
} from '../../src/domain/dynamicOptions';

describe('Batch 1 — Dynamic Master Options & Page Guides', () => {
  it('adds, renames, and prevents duplicate dynamic options case-insensitively', () => {
    const added = addDynamicOption(DEFAULT_DYNAMIC_OPTIONS, 'customRoles', 'Teknisi Pompa');
    expect(added.customRoles.length).toBe(DEFAULT_DYNAMIC_OPTIONS.customRoles.length + 1);

    const dup = addDynamicOption(added, 'customRoles', 'teknisi pompa');
    expect(dup.customRoles.length).toBe(added.customRoles.length);

    const addedItem = added.customRoles[added.customRoles.length - 1];
    const renamed = renameDynamicOption(added, 'customRoles', addedItem.id, 'Teknisi Instalasi');
    expect(renamed.customRoles.some((x) => x.label === 'Teknisi Instalasi')).toBe(true);
  });

  it('prevents disabling system options while allowing non-system toggles', () => {
    const afterSystemToggle = toggleDynamicOption(
      DEFAULT_DYNAMIC_OPTIONS,
      'customRoles',
      'role-owner',
    );
    expect(afterSystemToggle.customRoles.find((x) => x.id === 'role-owner')?.active).toBe(true);

    const afterNormalToggle = toggleDynamicOption(
      DEFAULT_DYNAMIC_OPTIONS,
      'installationTypes',
      'inst-aframe',
    );
    expect(afterNormalToggle.installationTypes.find((x) => x.id === 'inst-aframe')?.active).toBe(false);
    expect(getActiveOptionLabels(afterNormalToggle, 'installationTypes')).not.toContain('A-Frame');
  });

  it('returns contextual page guide with fallback and custom override support', () => {
    const defaultHarvest = getPageGuide('harvest');
    expect(defaultHarvest.title).toContain('Realisasi Panen');

    const overridden = getPageGuide('harvest', {
      harvest: {
        pageKey: 'harvest',
        title: 'Panduan Panen Kustom Owner',
        summary: 'Aturan baru dari Najwa.',
        fieldTips: ['Timbang sebelum jam 09.00 WIB'],
      },
    });
    expect(overridden.title).toBe('Panduan Panen Kustom Owner');
    expect(getPageGuide('unknown-page').title).toBe('Panduan Halaman');
  });

  it('generates automatic Asia/Jakarta submit timestamps without manual hour entry', () => {
    const sample = new Date('2026-12-17T23:45:00Z'); // 2026-12-18 06:45 WIB
    const ts = getCurrentSubmitTimestampWib(sample);
    expect(ts.dateWib).toBe('2026-12-18');
    expect(ts.timeWib).toBe('06:45 WIB');
    expect(ts.isoUtc).toBe('2026-12-17T23:45:00.000Z');
  });
});
