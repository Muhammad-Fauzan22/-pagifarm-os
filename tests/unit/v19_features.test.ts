import { describe, expect, it } from 'vitest';
import {
  BOGOR_BED_COORDS,
  BOGOR_FACILITIES,
  MAP_CANVAS_WIDTH,
  MAP_RAW_HEIGHT,
} from '@/domain/farmLayout';
import {
  buildPermissionOverrides,
  getEffectivePermissions,
  hasPermission,
} from '@/domain/policies';

describe('v1.9 map overlay calibration', () => {
  it('uses exact natural height 853 matching denah-asli-bogor.webp (1280x853)', () => {
    expect(MAP_CANVAS_WIDTH).toBe(1280);
    expect(MAP_RAW_HEIGHT).toBe(853);
  });

  it('keeps all 54 beds and 11 facilities strictly within the denah image bounds (above legend)', () => {
    expect(BOGOR_BED_COORDS.length).toBe(54);
    expect(BOGOR_FACILITIES.length).toBe(11);
    for (const b of BOGOR_BED_COORDS) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(MAP_CANVAS_WIDTH);
      expect(b.y + b.h).toBeLessThanOrEqual(660); // strictly above bottom legend band
    }
    for (const f of BOGOR_FACILITIES) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.w).toBeLessThanOrEqual(MAP_CANVAS_WIDTH);
      expect(f.y + f.h).toBeLessThanOrEqual(660);
    }
  });
});

describe('v1.9 granular per-account permissions', () => {
  it('applies grant and revoke overrides with revoke taking precedence', () => {
    expect(hasPermission('OPERATOR', 'finance.view')).toBe(false);
    expect(hasPermission('OPERATOR', 'finance.view', false, { grant: ['finance.view'] })).toBe(true);
    expect(hasPermission('OPERATOR', 'map.view')).toBe(true);
    expect(hasPermission('OPERATOR', 'map.view', false, { revoke: ['map.view'] })).toBe(false);
    expect(
      hasPermission('OPERATOR', 'finance.view', false, {
        grant: ['finance.view'],
        revoke: ['finance.view'],
      })
    ).toBe(false);
  });

  it('computes minimal diff overrides via buildPermissionOverrides', () => {
    const base = getEffectivePermissions('OPERATOR');
    expect(buildPermissionOverrides('OPERATOR', base)).toBeUndefined();

    const custom = base.filter((p) => p !== 'packing.manage').concat('reports.view');
    const overrides = buildPermissionOverrides('OPERATOR', custom);
    expect(overrides?.grant).toEqual(['reports.view']);
    expect(overrides?.revoke).toEqual(['packing.manage']);
  });
});
