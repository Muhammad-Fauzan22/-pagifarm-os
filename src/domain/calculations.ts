import type {
  CashTransaction,
  FinancialAccount,
  GrowingArea,
  HarvestAgeBasis,
  HarvestRecord,
  InventoryMovement,
  Invoice,
  PlantingCycle,
} from '@/types/entities';
import { addCalendarDays, diffCalendarDays } from '@/utils/format';

/**
 * Mengembalikan persentase daya kecambah (germination rate).
 * Mengembalikan null jika benih disemai 0 atau tidak tersedia.
 */
export function calculateGerminationRate(
  successfulSeedlings: number | null | undefined,
  seedsSown: number | null | undefined
): number | null {
  if (
    successfulSeedlings === null ||
    successfulSeedlings === undefined ||
    seedsSown === null ||
    seedsSown === undefined ||
    seedsSown <= 0
  ) {
    return null;
  }
  return (successfulSeedlings / seedsSown) * 100;
}

/**
 * Menghitung sisa bibit di meja semai.
 */
export function calculateRemainingSeedlings(
  successfulSeedlings: number | null,
  transplantedSeedlings: number | null,
  rejectedSeedlings: number | null
): number | null {
  if(successfulSeedlings==null||transplantedSeedlings==null||rejectedSeedlings==null)return null;
  return successfulSeedlings - transplantedSeedlings - rejectedSeedlings;
}

/**
 * Menghitung persentase utilisasi lubang tanam pada area terverifikasi.
 * Mencegah pembagian dengan nol dan mengembalikan null jika kapasitas belum terverifikasi.
 */
export function calculateAreaUtilization(
  occupiedHoles: number,
  capacityHoles: number | null | undefined
): number | null {
  if (capacityHoles === null || capacityHoles === undefined || capacityHoles <= 0) {
    return null;
  }
  return (occupiedHoles / capacityHoles) * 100;
}

/** Meja yang datanya masih perlu dipastikan. Meja semai memang tidak memakai jumlah lubang. */
export const areaNeedsCheck = (a: Pick<GrowingArea, 'verificationStatus' | 'capacityHoles' | 'areaFunction'>) =>
  a.verificationStatus !== 'verified' || (a.capacityHoles === null && a.areaFunction !== 'nursery');

/**
 * Total kapasitas hanya dari area terverifikasi dan aktif.
 */
export function calculateConfirmedCapacity(areas: GrowingArea[]): {
  /** Semua meja aktif: meja tanam ditambah meja semai, sudah dicek maupun belum. */
  totalAreasCount: number;
  productionAreasCount: number;
  nurseryAreasCount: number;
  verifiedAreasCount: number;
  unverifiedAreasCount: number;
  totalVerifiedCapacity: number;
  totalOccupiedInVerified: number;
  overallUtilizationPct: number | null;
} {
  const active = areas.filter((a) => !a.isArchived && a.areaFunction !== 'support');
  const verified = active.filter(
    (a) => a.verificationStatus === 'verified' && a.capacityHoles !== null && a.capacityHoles > 0
  );
  const unverified = active.filter(areaNeedsCheck);
  const nursery = active.filter((a) => a.areaFunction === 'nursery').length;
  const totalVerifiedCapacity = verified.reduce((acc, a) => acc + (a.capacityHoles ?? 0), 0);
  const totalOccupiedInVerified = verified.reduce((acc, a) => acc + a.occupiedHoles, 0);
  return {
    totalAreasCount: active.length,
    productionAreasCount: active.length - nursery,
    nurseryAreasCount: nursery,
    verifiedAreasCount: active.length - unverified.length,
    unverifiedAreasCount: unverified.length,
    totalVerifiedCapacity,
    totalOccupiedInVerified,
    overallUtilizationPct: calculateAreaUtilization(totalOccupiedInVerified, totalVerifiedCapacity),
  };
}

export interface HarvestForecastInput {
  sowingDate: string | null | undefined;
  transplantDate: string | null | undefined;
  harvestAgeBasis: HarvestAgeBasis;
  harvestDays: number | null | undefined;
  transplantedPlants: number | null | undefined;
  survivalPct: number | null | undefined;
  targetWeightGrams: number | null | undefined;
  lossPct: number | null | undefined;
}

export interface HarvestForecastResult {
  isComplete: boolean;
  missingFields: string[];
  estimatedHarvestDate: string | null;
  expectedProductivePlants: number | null;
  estimatedGrossGrams: number | null;
  estimatedNetGrams: number | null;
  estimatedGrossKg: number | null;
  estimatedNetKg: number | null;
}

/**
 * Mesin Estimasi Panen Deterministik (tanpa AI).
 * Menjaga presisi penuh sampai batas akhir pembulatan.
 *
 * Contoh verifikasi:
 * 1.000 tanaman × 92% = 920 tanaman produktif
 * 920 × 100 g = 92.000 g (92 kg bruto)
 * 92.000 g × (1 - 5%) = 87.400 g (87,4 kg neto)
 */
export function calculateHarvestForecast(input: HarvestForecastInput): HarvestForecastResult {
  const missingFields: string[] = [];

  const refDate =
    input.harvestAgeBasis === 'transplant' ? input.transplantDate : input.sowingDate;

  if (!refDate) {
    missingFields.push(
      input.harvestAgeBasis === 'transplant' ? 'Tanggal pindah tanam' : 'Tanggal semai'
    );
  }
  if (input.harvestDays === null || input.harvestDays === undefined || input.harvestDays <= 0) {
    missingFields.push('Durasi panen');
  }
  if (input.transplantedPlants === null || input.transplantedPlants === undefined) {
    missingFields.push('Jumlah tanaman pindah tanam');
  }
  if (input.survivalPct === null || input.survivalPct === undefined) {
    missingFields.push('Persentase daya hidup');
  }
  if (input.targetWeightGrams === null || input.targetWeightGrams === undefined) {
    missingFields.push('Target bobot per tanaman');
  }
  if (input.lossPct === null || input.lossPct === undefined) {
    missingFields.push('Persentase susut panen');
  }

  const estimatedHarvestDate =
    refDate && input.harvestDays !== null && input.harvestDays !== undefined && input.harvestDays > 0
      ? addCalendarDays(refDate, input.harvestDays)
      : null;

  if (
    input.transplantedPlants === null ||
    input.transplantedPlants === undefined ||
    input.survivalPct === null ||
    input.survivalPct === undefined ||
    input.targetWeightGrams === null ||
    input.targetWeightGrams === undefined ||
    input.lossPct === null ||
    input.lossPct === undefined
  ) {
    return {
      isComplete: false,
      missingFields,
      estimatedHarvestDate,
      expectedProductivePlants: null,
      estimatedGrossGrams: null,
      estimatedNetGrams: null,
      estimatedGrossKg: null,
      estimatedNetKg: null,
    };
  }

  const expectedProductivePlants = (input.transplantedPlants * input.survivalPct) / 100;
  const estimatedGrossGrams = expectedProductivePlants * input.targetWeightGrams;
  const estimatedNetGrams = estimatedGrossGrams * (1 - input.lossPct / 100);

  return {
    isComplete: missingFields.length === 0,
    missingFields,
    estimatedHarvestDate,
    expectedProductivePlants,
    estimatedGrossGrams,
    estimatedNetGrams,
    estimatedGrossKg: estimatedGrossGrams / 1000,
    estimatedNetKg: estimatedNetGrams / 1000,
  };
}

/**
 * Menentukan status kesiapan panen berdasarkan tanggal target dan tanggal acuan Jakarta.
 */
export function classifyHarvestReadiness(
  estimatedHarvestDate: string | null,
  todayJakarta: string,
  approachingDaysThreshold = 3
): 'overdue' | 'ready' | 'approaching' | 'growing' | 'incomplete' {
  if (!estimatedHarvestDate) return 'incomplete';
  const daysRemaining = diffCalendarDays(todayJakarta, estimatedHarvestDate);
  if (daysRemaining < 0) return 'overdue';
  if (daysRemaining === 0) return 'ready';
  if (daysRemaining <= approachingDaysThreshold) return 'approaching';
  return 'growing';
}

/**
 * Validasi neraca massa panen dalam gram bulat:
 * Bruto = Layak Jual + Reject + Susut
 */
export function validateHarvestMassBalance(
  grossGrams: number,
  saleableGrams: number,
  rejectedGrams: number,
  lossGrams: number
): { valid: boolean; differenceGrams: number } {
  const g = Math.round(grossGrams);
  const sum = Math.round(saleableGrams) + Math.round(rejectedGrams) + Math.round(lossGrams);
  return {
    valid: g === sum && g >= 0 && saleableGrams >= 0 && rejectedGrams >= 0 && lossGrams >= 0,
    differenceGrams: g - sum,
  };
}

export function calculateHarvestMetrics(
  records: HarvestRecord[],
  originalEstimatedNetGrams: number | null
): {
  totalGrossGrams: number;
  totalSaleableGrams: number;
  totalRejectedGrams: number;
  totalLossGrams: number;
  totalHarvestedPlants: number | null;
  saleablePct: number | null;
  rejectPct: number | null;
  lossPct: number | null;
  achievementPct: number | null;
  avgWeightPerPlantGrams: number | null;
  deviationGrams: number | null;
} {
  const totalGrossGrams = records.reduce((s, r) => s + r.grossWeightGrams, 0);
  const totalSaleableGrams = records.reduce((s, r) => s + r.saleableWeightGrams, 0);
  const totalRejectedGrams = records.reduce((s, r) => s + r.rejectedWeightGrams, 0);
  const totalLossGrams = records.reduce((s, r) => s + r.lossWeightGrams, 0);
  const totalHarvestedPlants = records.some(r=>r.harvestedPlants==null)?null:records.reduce((s,r)=>s+(r.harvestedPlants??0),0);

  return {
    totalGrossGrams,
    totalSaleableGrams,
    totalRejectedGrams,
    totalLossGrams,
    totalHarvestedPlants,
    saleablePct: totalGrossGrams > 0 ? (totalSaleableGrams / totalGrossGrams) * 100 : null,
    rejectPct: totalGrossGrams > 0 ? (totalRejectedGrams / totalGrossGrams) * 100 : null,
    lossPct: totalGrossGrams > 0 ? (totalLossGrams / totalGrossGrams) * 100 : null,
    achievementPct:
      originalEstimatedNetGrams !== null && originalEstimatedNetGrams > 0
        ? (totalSaleableGrams / originalEstimatedNetGrams) * 100
        : null,
    avgWeightPerPlantGrams:
      totalHarvestedPlants !== null && totalHarvestedPlants > 0 ? totalGrossGrams / totalHarvestedPlants : null,
    deviationGrams:
      originalEstimatedNetGrams !== null ? totalSaleableGrams - originalEstimatedNetGrams : null,
  };
}

/**
 * Menghitung sisa populasi tanaman aktif pada suatu siklus tanam.
 */
export interface RemainingPlantsResult {
  remaining: number | null;
  isInconsistent: boolean;
  excessHarvested: number | null;
}

/**
 * Menghitung sisa populasi tanaman aktif tanpa pemotongan diam-diam (no silent clamping).
 * Jika hasil panen melebihi tanaman hidup, `remaining` bernilai negatif dan `isInconsistent` = true.
 */
export function calculateRemainingActivePlantsDetailed(
  cycle: Pick<PlantingCycle, 'transplantedPlants' | 'confirmedMortality'>,
  harvestRecords: Pick<HarvestRecord, 'harvestedPlants'>[]
): RemainingPlantsResult {
  if(cycle.transplantedPlants==null||harvestRecords.some(r=>r.harvestedPlants==null))return {remaining:null,isInconsistent:false,excessHarvested:null};
  const harvested = harvestRecords.reduce((s, r) => s + (r.harvestedPlants??0), 0);
  const rawRemaining = cycle.transplantedPlants - cycle.confirmedMortality - harvested;
  return {
    remaining: rawRemaining,
    isInconsistent: rawRemaining < 0,
    excessHarvested: rawRemaining < 0 ? Math.abs(rawRemaining) : 0,
  };
}

/**
 * Mengembalikan sisa populasi tanaman aktif apa adanya (tanpa clamp diam-diam).
 */
export function calculateRemainingActivePlants(
  cycle: Pick<PlantingCycle, 'transplantedPlants' | 'confirmedMortality'>,
  harvestRecords: Pick<HarvestRecord, 'harvestedPlants'>[]
): number | null {
  return calculateRemainingActivePlantsDetailed(cycle, harvestRecords).remaining;
}

/**
 * Menghitung saldo stok dari buku besar pergerakan stok.
 */
export function calculateInventoryBalance(
  openingBalance: number,
  movements: Pick<InventoryMovement, 'direction' | 'quantity'>[]
): number {
  const delta = movements.reduce((acc, m) => {
    return acc + (m.direction === 'IN' ? m.quantity : -m.quantity);
  }, 0);
  return Math.round((openingBalance + delta) * 1000) / 1000;
}

/**
 * Menghitung sisa piutang invoice:
 * Nilai Tagihan - Pembayaran Sah - Kredit Disetujui
 */
export function calculateOutstandingReceivable(
  invoice: Pick<Invoice, 'originalAmountIdr' | 'paidAmountIdr' | 'creditAmountIdr' | 'supersededByInvoiceId' | 'billingCancelled'>
): number {
  if(invoice.supersededByInvoiceId||invoice.billingCancelled)return 0;
  return Math.max(
    0,
    Math.round(invoice.originalAmountIdr) -
      Math.round(invoice.paidAmountIdr) -
      Math.round(invoice.creditAmountIdr)
  );
}

export type AgingBucket =
  | 'BELUM_JATUH_TEMPO'
  | 'HARI_1_7'
  | 'HARI_8_14'
  | 'HARI_15_30'
  | 'HARI_31_60'
  | 'LEBIH_60';

export const AGING_BUCKET_LABELS: Record<AgingBucket, string> = {
  BELUM_JATUH_TEMPO: 'Belum jatuh tempo',
  HARI_1_7: '1–7 hari',
  HARI_8_14: '8–14 hari',
  HARI_15_30: '15–30 hari',
  HARI_31_60: '31–60 hari',
  LEBIH_60: 'Lebih dari 60 hari',
};

export function classifyReceivableAging(dueDate: string, todayJakarta: string): AgingBucket {
  const overdueDays = diffCalendarDays(dueDate, todayJakarta);
  if (overdueDays <= 0) return 'BELUM_JATUH_TEMPO';
  if (overdueDays <= 7) return 'HARI_1_7';
  if (overdueDays <= 14) return 'HARI_8_14';
  if (overdueDays <= 30) return 'HARI_15_30';
  if (overdueDays <= 60) return 'HARI_31_60';
  return 'LEBIH_60';
}

export interface CashSummaryResult {
  openingBalanceIdr: number;
  cashInflowIdr: number; // PEMASUKAN + SETORAN_MODAL + KOREKSI(+)
  salesRevenueCashIdr: number; // hanya PEMASUKAN
  ownerContributionsIdr: number; // SETORAN_MODAL
  cashOutflowIdr: number; // PENGELUARAN + PENARIKAN_PEMILIK
  operationalExpenseCashIdr: number; // hanya PENGELUARAN
  ownerWithdrawalsIdr: number; // PENARIKAN_PEMILIK
  netInternalTransfersIdr: number; // 0 saat konsolidasi
  netCashMovementIdr: number;
  closingBalanceIdr: number;
}

/**
 * Menghitung ringkasan arus kas dengan aritmetika integer IDR.
 * Transfer internal saling meniadakan pada laporan konsolidasi.
 * Memisahkan setoran modal & penarikan pemilik dari pemasukan/pengeluaran operasional.
 */
/** New reversals retain their original category and positive stored amount. Legacy canceled-row markers were not cash movements. */
export function cashLedgerAmount(t:Pick<CashTransaction,'amountIdr'|'isReversal'|'reversalVersion'|'approvalStatus'>):number{
  if(t.approvalStatus!=='DISETUJUI')return 0;
  if(t.isReversal)return t.reversalVersion===2?-Math.round(t.amountIdr):0;
  return Math.round(t.amountIdr);
}

export function calculateCashSummary(
  accounts: FinancialAccount[],
  transactions: CashTransaction[],
  accountId?: string
): CashSummaryResult {
  const scopedAccounts = accountId
    ? accounts.filter((a) => a.id === accountId)
    : accounts;
  const openingBalanceIdr = scopedAccounts.reduce(
    (s, a) => s + Math.round(a.openingBalanceIdr),
    0
  );

  // Abaikan transaksi DRAFT dan yang sudah dibatalkan (void)
  const validTx = transactions.filter((t) => t.approvalStatus === 'DISETUJUI');

  let salesRevenueCashIdr = 0;
  let ownerContributionsIdr = 0;
  let operationalExpenseCashIdr = 0;
  let ownerWithdrawalsIdr = 0;
  let netInternalTransfersIdr = 0;

  for (const t of validTx) {
    const amt = cashLedgerAmount(t);
    const inSourceAccount = !accountId || t.accountId === accountId;
    const inDestAccount = !accountId || t.destinationAccountId === accountId;

    if (t.type === 'PEMASUKAN' && inSourceAccount) {
      salesRevenueCashIdr += amt;
    } else if (t.type === 'SETORAN_MODAL' && inSourceAccount) {
      ownerContributionsIdr += amt;
    } else if (t.type === 'PENGELUARAN' && inSourceAccount) {
      operationalExpenseCashIdr += amt;
    } else if (t.type === 'PENARIKAN_PEMILIK' && inSourceAccount) {
      ownerWithdrawalsIdr += amt;
    } else if (t.type === 'KOREKSI' && inSourceAccount) {
      // Koreksi pembalik mengikuti tanda atau deskripsi; bila negatif dikurangkan
      if (amt >= 0) salesRevenueCashIdr += amt;
      else operationalExpenseCashIdr += Math.abs(amt);
    } else if (t.type === 'TRANSFER_INTERNAL') {
      if (accountId) {
        if (inSourceAccount) netInternalTransfersIdr -= amt;
        if (inDestAccount) netInternalTransfersIdr += amt;
      }
      // Pada laporan konsolidasi (accountId kosong), transfer internal = 0
    }
  }

  const cashInflowIdr = salesRevenueCashIdr + ownerContributionsIdr;
  const cashOutflowIdr = operationalExpenseCashIdr + ownerWithdrawalsIdr;
  const netCashMovementIdr = cashInflowIdr - cashOutflowIdr + netInternalTransfersIdr;
  const closingBalanceIdr = openingBalanceIdr + netCashMovementIdr;

  return {
    openingBalanceIdr,
    cashInflowIdr,
    salesRevenueCashIdr,
    ownerContributionsIdr,
    cashOutflowIdr,
    operationalExpenseCashIdr,
    ownerWithdrawalsIdr,
    netInternalTransfersIdr,
    netCashMovementIdr,
    closingBalanceIdr,
  };
}
