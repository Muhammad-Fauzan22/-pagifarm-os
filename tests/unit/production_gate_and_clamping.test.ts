import { describe, expect, it } from 'vitest';
import {
  SUPABASE_NOT_IMPLEMENTED_MESSAGE,
  assertLocalModeOnly,
  canPerformModeOperation,
} from '@/lib/modeGuard';
import { calculateRemainingActivePlantsDetailed, calculateRemainingActivePlants } from '@/domain/calculations';
import { generateId } from '@/utils/id';

describe('Prompt 1 — Fail-Closed Production Mode Gate', () => {
  it('throws explicitly when supabase mode is active instead of falling back to Dexie', () => {
    expect(() => assertLocalModeOnly('supabase')).toThrow(SUPABASE_NOT_IMPLEMENTED_MESSAGE);
    expect(() => assertLocalModeOnly('demo')).not.toThrow();
  });

  it('denies all local operations when dataMode is supabase', () => {
    expect(canPerformModeOperation('supabase', 'OWNER', 'users.manage')).toBe(false);
    expect(canPerformModeOperation('demo', 'OWNER', 'users.manage')).toBe(true);
    expect(canPerformModeOperation('demo', 'OPERATOR', 'finance.view')).toBe(false);
  });
});

describe('Prompt 2 — No Silent Clamping on Remaining Plants', () => {
  it('returns negative remaining count and flags inconsistency when harvest exceeds live plants', () => {
    const res = calculateRemainingActivePlantsDetailed(
      { transplantedPlants: 100, confirmedMortality: 10 },
      [{ harvestedPlants: 95 }]
    );
    expect(res.remaining).toBe(-5);
    expect(res.isInconsistent).toBe(true);
    expect(res.excessHarvested).toBe(5);
    expect(
      calculateRemainingActivePlants(
        { transplantedPlants: 100, confirmedMortality: 10 },
        [{ harvestedPlants: 95 }]
      )
    ).toBe(-5);
  });

  it('reports consistent result when harvest is within live plants', () => {
    const res = calculateRemainingActivePlantsDetailed(
      { transplantedPlants: 100, confirmedMortality: 10 },
      [{ harvestedPlants: 40 }, { harvestedPlants: 30 }]
    );
    expect(res.remaining).toBe(20);
    expect(res.isInconsistent).toBe(false);
    expect(res.excessHarvested).toBe(0);
  });
});

describe('Prompt 5 — UUID v4 Compatibility for PostgreSQL Foreign Keys', () => {
  it('generates valid RFC 4122 UUID v4 identifiers', () => {
    const id = generateId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });
});
