import { describe, expect, it } from 'vitest';
import {
  calculateAreaUtilization,
  calculateCashSummary,
  calculateConfirmedCapacity,
  calculateGerminationRate,
  calculateHarvestForecast,
  calculateHarvestMetrics,
  calculateInventoryBalance,
  calculateOutstandingReceivable,
  calculateRemainingActivePlants,
  calculateRemainingSeedlings,
  classifyHarvestReadiness,
  classifyReceivableAging,
  validateHarvestMassBalance,
} from '@/domain/calculations';
import {
  addCalendarDays,
  diffCalendarDays,
  formatCurrency,
  formatDateLong,
  formatDateShort,
  formatTimeWib,
  parseIndonesianDate,
  parseIndonesianNumber,
} from '@/utils/format';
import { generateDemoDataset } from '@/data/demo/seed';
import type { CashTransaction, FinancialAccount, HarvestRecord } from '@/types/entities';

describe('Harvest Forecasting Engine (Deterministic)', () => {
  it('matches exact specification example: 1000 plants, 92% survival, 100g, 5% loss = 87.4 kg net', () => {
    const result = calculateHarvestForecast({
      sowingDate: '2026-11-20',
      transplantDate: '2026-12-01',
      harvestAgeBasis: 'transplant',
      harvestDays: 25,
      transplantedPlants: 1000,
      survivalPct: 92,
      targetWeightGrams: 100,
      lossPct: 5,
    });
    expect(result.isComplete).toBe(true);
    expect(result.missingFields).toHaveLength(0);
    expect(result.estimatedHarvestDate).toBe('2026-12-26');
    expect(result.expectedProductivePlants).toBe(920);
    expect(result.estimatedGrossKg).toBe(92);
    expect(result.estimatedNetKg).toBeCloseTo(87.4, 5);
  });

  it('supports forecasting from sowing date basis', () => {
    const result = calculateHarvestForecast({
      sowingDate: '2026-12-01',
      transplantDate: null,
      harvestAgeBasis: 'sowing',
      harvestDays: 35,
      transplantedPlants: 200,
      survivalPct: 90,
      targetWeightGrams: 100,
      lossPct: 5,
    });
    expect(result.isComplete).toBe(true);
    expect(result.estimatedHarvestDate).toBe('2027-01-05'); // crosses year boundary
  });

  it('flags missing parameters as incomplete without inventing estimates', () => {
    const result = calculateHarvestForecast({
      sowingDate: '2026-12-01',
      transplantDate: '2026-12-10',
      harvestAgeBasis: 'transplant',
      harvestDays: null,
      transplantedPlants: 500,
      survivalPct: 92,
      targetWeightGrams: null,
      lossPct: 5,
    });
    expect(result.isComplete).toBe(false);
    expect(result.estimatedHarvestDate).toBeNull();
    expect(result.estimatedNetKg).toBeNull();
    expect(result.missingFields).toContain('Durasi panen');
    expect(result.missingFields).toContain('Target bobot per tanaman');
  });

  it('distinguishes zero from missing data', () => {
    const result = calculateHarvestForecast({
      sowingDate: '2026-12-01',
      transplantDate: '2026-12-10',
      harvestAgeBasis: 'transplant',
      harvestDays: 25,
      transplantedPlants: 0,
      survivalPct: 92,
      targetWeightGrams: 100,
      lossPct: 0,
    });
    expect(result.isComplete).toBe(true);
    expect(result.estimatedNetKg).toBe(0);
  });

  it('classifies harvest readiness thresholds correctly', () => {
    expect(classifyHarvestReadiness('2026-12-16', '2026-12-17', 3)).toBe('overdue');
    expect(classifyHarvestReadiness('2026-12-17', '2026-12-17', 3)).toBe('ready');
    expect(classifyHarvestReadiness('2026-12-20', '2026-12-17', 3)).toBe('approaching');
    expect(classifyHarvestReadiness('2026-12-25', '2026-12-17', 3)).toBe('growing');
    expect(classifyHarvestReadiness(null, '2026-12-17', 3)).toBe('incomplete');
  });
});

describe('Nursery, Area Utilization & Harvest Mass Balance', () => {
  it('calculates germination rate and guards division by zero', () => {
    expect(calculateGerminationRate(92, 100)).toBe(92);
    expect(calculateGerminationRate(0, 0)).toBeNull();
    expect(calculateGerminationRate(null, 100)).toBeNull();
  });

  it('calculates remaining seedlings accurately', () => {
    expect(calculateRemainingSeedlings(460, 300, 10)).toBe(150);
  });

  it('calculates area utilization and skips unverified capacity', () => {
    expect(calculateAreaUtilization(150, 300)).toBe(50);
    expect(calculateAreaUtilization(10, 0)).toBeNull();
    expect(calculateAreaUtilization(10, null)).toBeNull();
  });

  it('validates harvest mass balance (gross = saleable + rejected + loss)', () => {
    expect(validateHarvestMassBalance(10000, 9200, 500, 300)).toEqual({ valid: true, differenceGrams: 0 });
    expect(validateHarvestMassBalance(10000, 9000, 500, 300)).toEqual({ valid: false, differenceGrams: 200 });
  });

  it('computes harvest metrics and remaining active plants for partial harvests', () => {
    const records: HarvestRecord[] = [
      {
        id: '1', harvestCode: 'PNN-1', plantingCycleId: 'c1', harvestDate: '2026-12-10',
        harvestTime: '07:00', cropVarietyId: 'v1', areaId: 'a1', harvestedPlants: 400,
        grossWeightGrams: 40000, saleableWeightGrams: 37000, rejectedWeightGrams: 2000, lossWeightGrams: 1000,
        qualityGrade: 'A', responsibleId: 'u1', inventoryPosted: true, createdAt: '',
      },
      {
        id: '2', harvestCode: 'PNN-2', plantingCycleId: 'c1', harvestDate: '2026-12-15',
        harvestTime: '07:00', cropVarietyId: 'v1', areaId: 'a1', harvestedPlants: 500,
        grossWeightGrams: 50000, saleableWeightGrams: 46000, rejectedWeightGrams: 2500, lossWeightGrams: 1500,
        qualityGrade: 'A', responsibleId: 'u1', inventoryPosted: true, createdAt: '',
      },
    ];
    const metrics = calculateHarvestMetrics(records, 87400);
    expect(metrics.totalSaleableGrams).toBe(83000);
    expect(metrics.rejectPct).toBeCloseTo(5.0, 4);
    expect(metrics.achievementPct).toBeCloseTo((83000 / 87400) * 100, 3);
    expect(
      calculateRemainingActivePlants({ transplantedPlants: 1000, confirmedMortality: 40 }, records)
    ).toBe(60);
  });
});

describe('Inventory, Receivables & Cash Ledger', () => {
  it('computes inventory balance from movements', () => {
    expect(
      calculateInventoryBalance(10, [
        { direction: 'IN', quantity: 5 },
        { direction: 'OUT', quantity: 3.5 },
      ])
    ).toBe(11.5);
  });

  it('computes outstanding receivable and aging buckets', () => {
    expect(
      calculateOutstandingReceivable({
        originalAmountIdr: 500000,
        paidAmountIdr: 200000,
        creditAmountIdr: 50000,
      })
    ).toBe(250000);
    expect(classifyReceivableAging('2026-12-20', '2026-12-17')).toBe('BELUM_JATUH_TEMPO');
    expect(classifyReceivableAging('2026-12-12', '2026-12-17')).toBe('HARI_1_7');
    expect(classifyReceivableAging('2026-12-05', '2026-12-17')).toBe('HARI_8_14');
    expect(classifyReceivableAging('2026-11-25', '2026-12-17')).toBe('HARI_15_30');
    expect(classifyReceivableAging('2026-11-01', '2026-12-17')).toBe('HARI_31_60');
    expect(classifyReceivableAging('2026-09-01', '2026-12-17')).toBe('LEBIH_60');
  });

  it('cancels internal transfers in consolidated cash summary and excludes voided transactions', () => {
    const accounts: FinancialAccount[] = [
      { id: 'bank', name: 'Bank', type: 'REKENING_BANK', openingBalanceIdr: 10000000, isActive: true },
      { id: 'cash', name: 'Cash', type: 'KAS_TUNAI', openingBalanceIdr: 2000000, isActive: true },
    ];
    const tx: CashTransaction[] = [
      {
        id: 't1', transactionCode: 'K1', transactionDate: '2026-12-01', type: 'PEMASUKAN',
        category: 'Penjualan', description: 'Sales', amountIdr: 1500000, accountId: 'bank',
        paymentMethod: 'TRANSFER_BANK', responsibleId: 'u1', approvalStatus: 'DISETUJUI', createdAt: '',
      },
      {
        id: 't2', transactionCode: 'K2', transactionDate: '2026-12-02', type: 'TRANSFER_INTERNAL',
        category: 'Transfer', description: 'Tarik tunai', amountIdr: 500000, accountId: 'bank',
        destinationAccountId: 'cash', paymentMethod: 'TRANSFER_BANK', responsibleId: 'u1',
        approvalStatus: 'DISETUJUI', createdAt: '',
      },
      {
        id: 't3', transactionCode: 'K3', transactionDate: '2026-12-03', type: 'SETORAN_MODAL',
        category: 'Modal', description: 'Modal pemilik', amountIdr: 3000000, accountId: 'bank',
        paymentMethod: 'TRANSFER_BANK', responsibleId: 'u1', approvalStatus: 'DISETUJUI', createdAt: '',
      },
      {
        id: 't4', transactionCode: 'K4', transactionDate: '2026-12-04', type: 'PENGELUARAN',
        category: 'Listrik', description: 'Salah input', amountIdr: 999999, accountId: 'cash',
        paymentMethod: 'TUNAI', responsibleId: 'u1', approvalStatus: 'DIBATALKAN', createdAt: '',
      },
    ];
    const consolidated = calculateCashSummary(accounts, tx);
    expect(consolidated.netInternalTransfersIdr).toBe(0);
    expect(consolidated.salesRevenueCashIdr).toBe(1500000);
    expect(consolidated.ownerContributionsIdr).toBe(3000000);
    expect(consolidated.cashOutflowIdr).toBe(0); // voided excluded
    expect(consolidated.closingBalanceIdr).toBe(16500000);

    const bankOnly = calculateCashSummary(accounts, tx, 'bank');
    expect(bankOnly.netInternalTransfersIdr).toBe(-500000);
    expect(bankOnly.closingBalanceIdr).toBe(14000000);
  });
});

describe('Indonesian Formatting, Boundaries & Leap Years', () => {
  it('handles leap years and month/year boundaries cleanly', () => {
    expect(addCalendarDays('2024-02-28', 1)).toBe('2024-02-29'); // leap year
    expect(addCalendarDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffCalendarDays('2026-12-01', '2026-12-17')).toBe(16);
  });

  it('formats dates, times, and IDR currency in Bahasa Indonesia', () => {
    expect(formatDateLong('2026-12-17')).toBe('17 Desember 2026');
    expect(formatDateShort('2026-12-17')).toBe('17 Des 2026');
    expect(formatTimeWib('14:30')).toBe('14.30 WIB');
    expect(formatCurrency(3084000)).toBe('Rp 3.084.000');
  });

  it('normalizes Indonesian dates and numbers for import staging', () => {
    expect(parseIndonesianDate('17/12/2026')).toBe('2026-12-17');
    expect(parseIndonesianDate('31/02/2026')).toBeNull();
    expect(parseIndonesianNumber('1.250,5')).toBe(1250.5);
    expect(parseIndonesianNumber('Rp 350.000')).toBe(350000);
  });
});

describe('Deterministic Demo Dataset Integrity', () => {
  it('generates consistent relational demo data meeting minimum spec volumes', () => {
    const data = generateDemoDataset('2026-12-17');
    expect(data.areas.length).toBeGreaterThanOrEqual(53);
    expect(data.crops.length).toBeGreaterThanOrEqual(8);
    expect(data.plantingCycles.length).toBeGreaterThanOrEqual(60);
    expect(data.harvestRecords.length).toBeGreaterThanOrEqual(40);
    expect(data.monitoringLogs.length).toBeGreaterThanOrEqual(200);
    expect(data.incidents.length).toBeGreaterThanOrEqual(15);
    expect(data.tasks.length).toBeGreaterThanOrEqual(20);
    expect(data.inventoryItems.length).toBeGreaterThanOrEqual(15);
    expect(data.customers.length).toBeGreaterThanOrEqual(8);
    expect(data.salesOrders.length).toBeGreaterThanOrEqual(30);
    expect(data.cashTransactions.length).toBeGreaterThanOrEqual(100);

    // Every harvest record must satisfy mass balance
    for (const h of data.harvestRecords) {
      expect(
        validateHarvestMassBalance(
          h.grossWeightGrams,
          h.saleableWeightGrams,
          h.rejectedWeightGrams,
          h.lossWeightGrams
        ).valid
      ).toBe(true);
    }

    // Meja semai B7-B8 yang sudah terverifikasi tidak perlu dicek lagi, jadi hanya C3-C8 (6) yang tersisa
    const cap = calculateConfirmedCapacity(data.areas);
    expect(cap.unverifiedAreasCount).toBe(6);
  });
});
