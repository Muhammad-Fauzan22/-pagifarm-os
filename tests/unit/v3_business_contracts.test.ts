import { describe, expect, it } from 'vitest';
import {
  aggregateOperatingExpenses,
  calculateHarvestTotalsGrams,
  calculateInventoryShortage,
  calculateTrainingEventAllocation,
  formatKgFromGrams,
} from '../../src/domain/v3Contracts';

describe('V3 Business Contracts (Real-Data Aligned)', () => {
  it('calculates harvest auto-bruto in integer grams from kg grades', () => {
    const res = calculateHarvestTotalsGrams({
      gradeAKg: 12.345,
      gradeBKg: 3.1,
      offGradeKg: 0.85,
      rompesanKg: 0.205,
    });

    expect(res.gradeAGrams).toBe(12345);
    expect(res.gradeBGrams).toBe(3100);
    expect(res.offGradeGrams).toBe(850);
    expect(res.rompesanGrams).toBe(205);
    expect(res.sellableGrams).toBe(15445);
    expect(res.brutoGrams).toBe(16500);
    expect(formatKgFromGrams(res.brutoGrams)).toBe('16,50');
  });

  it('rejects negative harvest weights', () => {
    expect(() =>
      calculateHarvestTotalsGrams({
        gradeAKg: -1,
        gradeBKg: 0,
        offGradeKg: 0,
        rompesanKg: 0,
      }),
    ).toThrow(RangeError);
  });

  it('computes inventory shortage and signed delta accurately', () => {
    const low = calculateInventoryShortage(500, 320);
    expect(low.signedDelta).toBe(-180);
    expect(low.shortage).toBe(180);
    expect(low.needsRestock).toBe(true);

    const safe = calculateInventoryShortage(500, 620);
    expect(safe.signedDelta).toBe(120);
    expect(safe.shortage).toBe(0);
    expect(safe.needsRestock).toBe(false);
  });

  it('allocates training profit 60/40 using integer basis points with zero rounding leak', () => {
    const profit = calculateTrainingEventAllocation({
      revenueIdr: 40_474_000,
      expenseIdr: 15_000_003,
    });

    expect(profit.netProfitIdr).toBe(25_473_997);
    expect(profit.isBreakEvenOrProfit).toBe(true);
    expect(profit.primaryShareIdr + profit.secondaryShareIdr).toBe(profit.netProfitIdr);
    expect(profit.primaryShareBps).toBe(6000);
    expect(profit.secondaryShareBps).toBe(4000);

    const loss = calculateTrainingEventAllocation({
      revenueIdr: 5_000_000,
      expenseIdr: 6_000_000,
    });
    expect(loss.netProfitIdr).toBe(-1_000_000);
    expect(loss.isBreakEvenOrProfit).toBe(false);
    expect(loss.primaryShareIdr).toBe(0);
    expect(loss.secondaryShareIdr).toBe(0);
  });

  it('excludes loan/capital, cross-sheet duplicates, and non-farm review rows from operating expenses', () => {
    const agg = aggregateOperatingExpenses([
      { amountIdr: 111_953_231, classification: 'OPERATING_EXPENSE' },
      { amountIdr: 23_314_000, classification: 'LOAN_CAPITAL_NOT_EXPENSE' },
      { amountIdr: 89_709_042, classification: 'CROSS_SHEET_DUPLICATE_REVIEW' },
      { amountIdr: 120_000, classification: 'NON_FARM_REVIEW' },
    ]);

    expect(agg.operatingTotalIdr).toBe(111_953_231);
    expect(agg.excludedLoanCapitalIdr).toBe(23_314_000);
    expect(agg.excludedDuplicateReviewIdr).toBe(89_709_042);
    expect(agg.excludedNonFarmReviewIdr).toBe(120_000);
  });
});
