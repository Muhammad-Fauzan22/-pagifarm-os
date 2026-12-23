/**
 * PagiFarm OS V3 — Batch 3: Operasional & Komersial Terpadu
 * - Persediaan editable (total harga, delta, kekurangan)
 * - Pembelian -> Pengeluaran otomatis sekali saja (idempoten)
 * - Dukungan dana pribadi / reimburse
 * - Pengeluaran langsung (mis. Gaji + bukti transfer) tanpa wajib lewat Pembelian
 */

import { calculateInventoryShortage } from './v3Contracts';

export interface InventoryEditableInput {
  itemName: string;
  category: string;
  unitPriceIdr: number;
  currentStock: number;
  monthlyNeed: number;
}

export interface InventoryRowMetrics {
  itemName: string;
  category: string;
  unitPriceIdr: number;
  currentStock: number;
  monthlyNeed: number;
  totalValueIdr: number;
  signedDelta: number;
  shortage: number;
  needsRestock: boolean;
}

export function computeInventoryRowMetrics(input: InventoryEditableInput): InventoryRowMetrics {
  const unitPriceIdr = Math.max(0, Math.round(input.unitPriceIdr || 0));
  const inv = calculateInventoryShortage(input.monthlyNeed, input.currentStock);
  return {
    itemName: input.itemName.trim(),
    category: input.category.trim(),
    unitPriceIdr,
    currentStock: inv.currentStock,
    monthlyNeed: inv.monthlyNeed,
    totalValueIdr: unitPriceIdr * inv.currentStock,
    signedDelta: inv.signedDelta,
    shortage: inv.shortage,
    needsRestock: inv.needsRestock,
  };
}

export type FundingSource = 'FARM_CASH' | 'PERSONAL_MONEY';

export interface PurchaseForExpensePosting {
  id: string;
  date: string;
  description: string;
  totalAmountIdr: number;
  isPaid: boolean;
  fundingSource: FundingSource;
  evidenceRef?: string;
}

export interface PostedExpenseEntry {
  idempotencyKey: string;
  linkedPurchaseId?: string;
  date: string;
  category: string;
  description: string;
  amountIdr: number;
  fundingSource: FundingSource;
  reimburseStatus: 'NOT_APPLICABLE' | 'REIMBURSE_PENDING' | 'REIMBURSE_PAID';
  evidenceRef?: string;
}

/**
 * Mengonversi pembelian yang SUDAH DIBAYAR menjadi tepat 1 entri pengeluaran.
 * - Belum dibayar => return null (tidak mengurangi kas).
 * - Sudah pernah diposting (idempotencyKey ada) => return null (anti double-count).
 * - Dana pribadi => reimburseStatus otomatis REIMBURSE_PENDING.
 */
export function postPurchasePaymentToExpense(
  purchase: PurchaseForExpensePosting,
  existingIdempotencyKeys: Set<string>,
): PostedExpenseEntry | null {
  if (!purchase.isPaid) return null;
  const amountIdr = Math.round(purchase.totalAmountIdr);
  if (amountIdr <= 0) return null;

  const idempotencyKey = `purchase:${purchase.id}`;
  if (existingIdempotencyKeys.has(idempotencyKey)) return null;

  return {
    idempotencyKey,
    linkedPurchaseId: purchase.id,
    date: purchase.date,
    category: 'Pembelian Kebutuhan Kebun',
    description: purchase.description,
    amountIdr,
    fundingSource: purchase.fundingSource,
    reimburseStatus:
      purchase.fundingSource === 'PERSONAL_MONEY' ? 'REIMBURSE_PENDING' : 'NOT_APPLICABLE',
    evidenceRef: purchase.evidenceRef,
  };
}

/**
 * Membuat pengeluaran langsung (mis. Gaji, Listrik, Biaya Operasional) tanpa wajib lewat Pembelian.
 */
export function createDirectExpenseEntry(params: {
  id: string;
  date: string;
  category: string;
  description: string;
  amountIdr: number;
  fundingSource?: FundingSource;
  evidenceRef?: string;
}): PostedExpenseEntry {
  const fundingSource = params.fundingSource ?? 'FARM_CASH';
  return {
    idempotencyKey: `direct:${params.id}`,
    date: params.date,
    category: params.category.trim(),
    description: params.description.trim(),
    amountIdr: Math.max(0, Math.round(params.amountIdr)),
    fundingSource,
    reimburseStatus:
      fundingSource === 'PERSONAL_MONEY' ? 'REIMBURSE_PENDING' : 'NOT_APPLICABLE',
    evidenceRef: params.evidenceRef,
  };
}
