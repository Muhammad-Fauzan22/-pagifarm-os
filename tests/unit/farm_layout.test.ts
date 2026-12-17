import { describe, expect, it } from 'vitest';
import {
  BOGOR_BED_COORDS,
  BOGOR_FACILITIES,
  getBogorLayoutStats,
  getTotalLegendHoles,
  getZoneCapacityTotal,
} from '@/domain/farmLayout';

describe('Official Bogor Farm Layout (PagiFarm-Peta.html & Denah Kebun.jpg)', () => {
  it('matches exact production beds, nursery beds, facilities, and total legend holes', () => {
    const stats = getBogorLayoutStats();
    expect(stats.productionBeds).toBe(52);
    expect(stats.nurseryBeds).toBe(2);
    expect(stats.totalBeds).toBe(54);
    expect(stats.totalFacilities).toBe(11);
    expect(stats.checkPositionBeds).toBe(6);
    expect(stats.totalLegendHoles).toBe(39724);
    expect(getTotalLegendHoles()).toBe(39724);
  });

  it('matches exact per-zone capacity sums from the legend', () => {
    expect(getZoneCapacityTotal('A')).toBe(7832);
    expect(getZoneCapacityTotal('B')).toBe(11514);
    expect(getZoneCapacityTotal('C')).toBe(8100);
    expect(getZoneCapacityTotal('D')).toBe(7610);
    expect(getZoneCapacityTotal('E')).toBe(1976);
    expect(getZoneCapacityTotal('F')).toBe(2692);
  });

  it('flags B7 and B8 as nursery beds with null production capacity', () => {
    const b7 = BOGOR_BED_COORDS.find((b) => b.code === 'B7');
    const b8 = BOGOR_BED_COORDS.find((b) => b.code === 'B8');
    expect(b7?.areaFunction).toBe('nursery');
    expect(b7?.capacityHoles).toBeNull();
    expect(b8?.areaFunction).toBe('nursery');
    expect(b8?.capacityHoles).toBeNull();
  });

  it('flags C3 through C8 for physical label verification', () => {
    for (let n = 3; n <= 8; n++) {
      const bed = BOGOR_BED_COORDS.find((b) => b.code === `C${n}`);
      expect(bed?.needsPositionCheck).toBe(true);
    }
    expect(BOGOR_BED_COORDS.find((b) => b.code === 'C1')?.needsPositionCheck).toBe(false);
    expect(BOGOR_BED_COORDS.find((b) => b.code === 'C2')?.needsPositionCheck).toBe(false);
    expect(BOGOR_BED_COORDS.find((b) => b.code === 'C9')?.needsPositionCheck).toBe(false);
  });

  it('places E6 to the left of E5 in the middle row of Zone E', () => {
    const e5 = BOGOR_BED_COORDS.find((b) => b.code === 'E5');
    const e6 = BOGOR_BED_COORDS.find((b) => b.code === 'E6');
    expect(e5).toBeDefined();
    expect(e6).toBeDefined();
    expect(e6!.x).toBeLessThan(e5!.x);
  });

  it('includes all 11 supporting facilities with valid names and default tasks', () => {
    expect(BOGOR_FACILITIES).toHaveLength(11);
    const names = BOGOR_FACILITIES.map((f) => f.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Gudang',
        'Persemaian',
        'Packing',
        'WC',
        'Kantor',
        'Musala',
        'Area display',
        'Ruang rapat',
        'Meja semai',
        'Panel surya',
        'Aula',
      ])
    );
  });
});
