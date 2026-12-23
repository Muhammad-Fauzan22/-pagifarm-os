/**
 * PagiFarm OS V3 — Kontrak Logika Bisnis Murni (Real-Data Aligned)
 * - Satuan berat internal: integer gram (ditampilkan sebagai kg)
 * - Satuan uang internal : integer IDR (tanpa float untuk alokasi bagi hasil)
 * - Bebas efek samping agar aman dipakai di klien, server/api.mjs, dan Edge Function
 */

export interface HarvestGradeInputKg {
  gradeAKg: number;
  gradeBKg: number;
  offGradeKg: number;
  rompesanKg: number;
}

export interface HarvestTotalsGrams {
  gradeAGrams: number;
  gradeBGrams: number;
  offGradeGrams: number;
  rompesanGrams: number;
  brutoGrams: number;
  sellableGrams: number;
}

function toSafeNonNegativeGrams(kg: number): number {
  if (!Number.isFinite(kg) || kg < 0) {
    throw new RangeError(`Berat panen harus angka >= 0 kg (diterima: ${kg})`);
  }
  return Math.round(kg * 1000);
}

/**
 * Mengonversi input panen per grade (kg) ke integer gram dan menghitung Bruto otomatis.
 * Bruto = Grade A + Grade B + Off Grade + Rompesan.
 * Sellable = Grade A + Grade B.
 */
export function calculateHarvestTotalsGrams(
  input: HarvestGradeInputKg,
): HarvestTotalsGrams {
  const gradeAGrams = toSafeNonNegativeGrams(input.gradeAKg);
  const gradeBGrams = toSafeNonNegativeGrams(input.gradeBKg);
  const offGradeGrams = toSafeNonNegativeGrams(input.offGradeKg);
  const rompesanGrams = toSafeNonNegativeGrams(input.rompesanKg);
  const brutoGrams = gradeAGrams + gradeBGrams + offGradeGrams + rompesanGrams;
  const sellableGrams = gradeAGrams + gradeBGrams;

  return {
    gradeAGrams,
    gradeBGrams,
    offGradeGrams,
    rompesanGrams,
    brutoGrams,
    sellableGrams,
  };
}

export interface InventoryShortageResult {
  monthlyNeed: number;
  currentStock: number;
  signedDelta: number;
  shortage: number;
  needsRestock: boolean;
}

/**
 * Menghitung kekurangan stok terhadap kebutuhan bulanan.
 * shortage = max(monthlyNeed - currentStock, 0)
 * signedDelta = currentStock - monthlyNeed (negatif berarti kurang)
 */
export function calculateInventoryShortage(
  monthlyNeed: number,
  currentStock: number,
): InventoryShortageResult {
  const need = Number.isFinite(monthlyNeed) ? Math.max(0, Math.round(monthlyNeed)) : 0;
  const stock = Number.isFinite(currentStock) ? Math.max(0, Math.round(currentStock)) : 0;
  const signedDelta = stock - need;
  const shortage = Math.max(need - stock, 0);

  return {
    monthlyNeed: need,
    currentStock: stock,
    signedDelta,
    shortage,
    needsRestock: shortage > 0,
  };
}

export interface TrainingAllocationInput {
  revenueIdr: number;
  expenseIdr: number;
  primaryShareBps?: number; // default 6000 = 60.00%
}

export interface TrainingAllocationResult {
  revenueIdr: number;
  expenseIdr: number;
  netProfitIdr: number;
  isBreakEvenOrProfit: boolean;
  primaryShareBps: number;
  secondaryShareBps: number;
  primaryShareIdr: number;
  secondaryShareIdr: number;
}

/**
 * Menghitung profit bersih pelatihan/bisdev & alokasi 60/40 berbasis basis-poin integer.
 * Jika netProfitIdr <= 0, bagi hasil bernilai 0 untuk kedua pihak.
 * Sisa pembulatan integer dialokasikan ke pihak utama agar jumlah = netProfitIdr persis.
 */
export function calculateTrainingEventAllocation(
  input: TrainingAllocationInput,
): TrainingAllocationResult {
  const revenueIdr = Math.round(input.revenueIdr);
  const expenseIdr = Math.round(input.expenseIdr);
  const primaryShareBps = input.primaryShareBps ?? 6000;

  if (!Number.isInteger(primaryShareBps) || primaryShareBps < 0 || primaryShareBps > 10000) {
    throw new RangeError(`primaryShareBps harus integer 0..10000 (diterima: ${primaryShareBps})`);
  }

  const secondaryShareBps = 10000 - primaryShareBps;
  const netProfitIdr = revenueIdr - expenseIdr;
  const isBreakEvenOrProfit = netProfitIdr >= 0;

  if (netProfitIdr <= 0) {
    return {
      revenueIdr,
      expenseIdr,
      netProfitIdr,
      isBreakEvenOrProfit,
      primaryShareBps,
      secondaryShareBps,
      primaryShareIdr: 0,
      secondaryShareIdr: 0,
    };
  }

  const secondaryShareIdr = Math.floor((netProfitIdr * secondaryShareBps) / 10000);
  const primaryShareIdr = netProfitIdr - secondaryShareIdr;

  return {
    revenueIdr,
    expenseIdr,
    netProfitIdr,
    isBreakEvenOrProfit,
    primaryShareBps,
    secondaryShareBps,
    primaryShareIdr,
    secondaryShareIdr,
  };
}

export type ExpenseClassification =
  | 'OPERATING_EXPENSE'
  | 'LOAN_CAPITAL_NOT_EXPENSE'
  | 'CROSS_SHEET_DUPLICATE_REVIEW'
  | 'NON_FARM_REVIEW';

export interface ClassifiableExpenseRow {
  amountIdr: number;
  classification: ExpenseClassification;
}

export interface ExpenseAggregationResult {
  operatingTotalIdr: number;
  excludedLoanCapitalIdr: number;
  excludedDuplicateReviewIdr: number;
  excludedNonFarmReviewIdr: number;
  rowCounts: Record<ExpenseClassification, number>;
}

/**
 * Mengagregasi pengeluaran operasional secara aman tanpa double-counting
 * atau mencampur pinjaman/modal serta duplikat lintas sheet.
 */
export function aggregateOperatingExpenses(
  rows: ClassifiableExpenseRow[],
): ExpenseAggregationResult {
  let operatingTotalIdr = 0;
  let excludedLoanCapitalIdr = 0;
  let excludedDuplicateReviewIdr = 0;
  let excludedNonFarmReviewIdr = 0;

  const rowCounts: Record<ExpenseClassification, number> = {
    OPERATING_EXPENSE: 0,
    LOAN_CAPITAL_NOT_EXPENSE: 0,
    CROSS_SHEET_DUPLICATE_REVIEW: 0,
    NON_FARM_REVIEW: 0,
  };

  for (const row of rows) {
    const amount = Math.round(row.amountIdr);
    rowCounts[row.classification] += 1;

    switch (row.classification) {
      case 'OPERATING_EXPENSE':
        operatingTotalIdr += amount;
        break;
      case 'LOAN_CAPITAL_NOT_EXPENSE':
        excludedLoanCapitalIdr += amount;
        break;
      case 'CROSS_SHEET_DUPLICATE_REVIEW':
        excludedDuplicateReviewIdr += amount;
        break;
      case 'NON_FARM_REVIEW':
        excludedNonFarmReviewIdr += amount;
        break;
    }
  }

  return {
    operatingTotalIdr,
    excludedLoanCapitalIdr,
    excludedDuplicateReviewIdr,
    excludedNonFarmReviewIdr,
    rowCounts,
  };
}

export function formatKgFromGrams(grams: number): string {
  const kg = grams / 1000;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(kg);
}
