import { describe, expect, it } from 'vitest';
import {
  computeInventoryRowMetrics,
  createDirectExpenseEntry,
  postPurchasePaymentToExpense,
} from '../../src/domain/batch3Commerce';

describe('Batch 3 — Inventory Editable Metrics & Purchase-to-Expense Integration', () => {
  it('computes total value, signed delta, and restock shortage', () => {
    const row = computeInventoryRowMetrics({
      itemName: 'AB Mix A',
      category: 'Nutrisi / AB Mix',
      unitPriceIdr: 85_000,
      currentStock: 3,
      monthlyNeed: 8,
    });
    expect(row.totalValueIdr).toBe(255_000);
    expect(row.signedDelta).toBe(-5);
    expect(row.shortage).toBe(5);
    expect(row.needsRestock).toBe(true);
  });

  it('posts paid purchases exactly once and flags personal money as reimburse pending', () => {
    const keys = new Set<string>();
    const unpaid = postPurchasePaymentToExpense(
      {
        id: 'PO-001',
        date: '2026-12-18',
        description: 'Rockwool',
        totalAmountIdr: 150_000,
        isPaid: false,
        fundingSource: 'FARM_CASH',
      },
      keys,
    );
    expect(unpaid).toBeNull();

    const paidPersonal = postPurchasePaymentToExpense(
      {
        id: 'PO-002',
        date: '2026-12-18',
        description: 'Selang irigasi',
        totalAmountIdr: 220_000,
        isPaid: true,
        fundingSource: 'PERSONAL_MONEY',
      },
      keys,
    );
    expect(paidPersonal).not.toBeNull();
    expect(paidPersonal?.reimburseStatus).toBe('REIMBURSE_PENDING');

    keys.add(paidPersonal!.idempotencyKey);
    const duplicateAttempt = postPurchasePaymentToExpense(
      {
        id: 'PO-002',
        date: '2026-12-18',
        description: 'Selang irigasi',
        totalAmountIdr: 220_000,
        isPaid: true,
        fundingSource: 'PERSONAL_MONEY',
      },
      keys,
    );
    expect(duplicateAttempt).toBeNull();
  });

  it('allows direct expenses such as weekly salary without a purchase record', () => {
    const salary = createDirectExpenseEntry({
      id: 'SAL-2026W51',
      date: '2026-12-18',
      category: 'Gaji & Upah',
      description: 'Gaji mingguan 4 pegawai',
      amountIdr: 730_000,
      evidenceRef: 'bukti-transfer-w51.jpg',
    });
    expect(salary.idempotencyKey).toBe('direct:SAL-2026W51');
    expect(salary.linkedPurchaseId).toBeUndefined();
    expect(salary.reimburseStatus).toBe('NOT_APPLICABLE');
  });
});
