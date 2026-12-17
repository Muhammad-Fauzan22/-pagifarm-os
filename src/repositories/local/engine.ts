import { db } from './db';
import { generateDemoDataset } from '@/data/demo/seed';
import {
  calculateHarvestForecast,
  calculateInventoryBalance,
  calculateOutstandingReceivable,
  validateHarvestMassBalance,
} from '@/domain/calculations';
import { addCalendarDays, getJakartaToday } from '@/utils/format';
import { generateCode, generateId } from '@/utils/id';
import { hasPermission } from '@/domain/policies';
import { constantTimeEqual, generateSessionToken, hashPasswordPbkdf2, validatePasswordStrength, verifyPassword } from '@/utils/password';
import type { AreaFunction, AreaOperationalStatus, VerificationStatus } from '@/types/entities';
import type {
  CashTransaction,
  FarmTask,
  HarvestRecord,
  IncidentStatus,
  InventoryMovement,
  Invoice,
  MonitoringLog,
  NurseryBatch,
  PackingBatch,
  Payment,
  PlantingCycle,
  Purchase,
  SalesOrder,
  StaffProfile,
  UserRole,
} from '@/types/entities';

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours sliding window
export const MAX_LOGIN_FAILURES = 5;

function assertFinitePositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} harus berupa angka positif yang valid.`);
  }
  return value;
}

function assertSafePositiveInt(value: number, label: string): number {
  if (!Number.isFinite(value) || !Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${label} harus berupa bilangan bulat positif yang valid.`);
  }
  return value;
}

function assertPermission(
  actor: Pick<StaffProfile, 'role' | 'financeDelegated' | 'permissionOverrides'>,
  permission: Parameters<typeof hasPermission>[1],
  financeDelegated = false
): void {
  if (
    !hasPermission(
      actor.role,
      permission,
      financeDelegated || Boolean(actor.financeDelegated),
      actor.permissionOverrides
    )
  ) {
    throw new Error('Akses ditolak: Anda tidak memiliki izin untuk melakukan tindakan ini.');
  }
}

/**
 * Generates an atomic sequential code inside the currently active Dexie rw transaction.
 */
async function nextSequentialCode(prefix: string, dateStr: string): Promise<string> {
  const key = `${prefix}:${dateStr}`;
  const current = await db.counters.get(key);
  const nextVal = (current?.value ?? 0) + 1;
  await db.counters.put({ key, value: nextVal });
  return generateCode(prefix, nextVal, dateStr);
}

export async function ensureDemoDataSeeded(): Promise<void> {
  const count = await db.areas.count();
  if (count === 0) {
    await resetDemoDatabase();
  }
}

export async function hasOwnerWithPassword(): Promise<boolean> {
  const owners = await db.staff.where('role').equals('OWNER').filter((u) => u.isActive).toArray();
  return owners.some((o) => Boolean(o.passwordHash));
}

export async function reconcileInventoryBalance(itemId: string): Promise<{
  itemId: string;
  recordedStock: number;
  ledgerBalance: number;
  matches: boolean;
}> {
  const item = await db.inventoryItems.get(itemId);
  if (!item) throw new Error('Item persediaan tidak ditemukan.');
  const movs = await db.inventoryMovements.where('itemId').equals(itemId).toArray();
  const ledgerBalance = calculateInventoryBalance(item.openingBalance, movs);
  return {
    itemId,
    recordedStock: item.currentStock,
    ledgerBalance,
    matches: Math.abs(item.currentStock - ledgerBalance) < 0.0001,
  };
}

export async function clearDemoDatabase(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
}

export async function resetDemoDatabase(): Promise<void> {
  const data = generateDemoDataset(getJakartaToday());
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
    await db.staff.bulkAdd(data.staff);
    await db.areas.bulkAdd(data.areas);
    await db.crops.bulkAdd(data.crops);
    await db.nurseryBatches.bulkAdd(data.nurseryBatches);
    await db.plantingCycles.bulkAdd(data.plantingCycles);
    await db.harvestRecords.bulkAdd(data.harvestRecords);
    await db.monitoringLogs.bulkAdd(data.monitoringLogs);
    await db.incidents.bulkAdd(data.incidents);
    await db.incidentHistory.bulkAdd(data.incidentHistory);
    await db.tasks.bulkAdd(data.tasks);
    await db.inventoryItems.bulkAdd(data.inventoryItems);
    await db.inventoryMovements.bulkAdd(data.inventoryMovements);
    await db.suppliers.bulkAdd(data.suppliers);
    await db.purchases.bulkAdd(data.purchases);
    await db.packingBatches.bulkAdd(data.packingBatches);
    await db.customers.bulkAdd(data.customers);
    await db.salesOrders.bulkAdd(data.salesOrders);
    await db.invoices.bulkAdd(data.invoices);
    await db.payments.bulkAdd(data.payments);
    await db.financialAccounts.bulkAdd(data.financialAccounts);
    await db.cashTransactions.bulkAdd(data.cashTransactions);
    await db.notifications.bulkAdd(data.notifications);
    await db.auditLogs.bulkAdd(data.auditLogs);
    await db.settings.put(data.settings);
  });
}

export async function writeAuditLog(
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>,
  action: string,
  entityType: string,
  entityId: string,
  summary: string
): Promise<void> {
  await db.auditLogs.add({
    id: generateId(),
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    summary,
    createdAt: new Date().toISOString(),
  });
}

export async function createPlantingCycleTx(
  input: {
    cropVarietyId: string;
    areaId: string;
    sowingDate: string;
    transplantDate: string | null;
    occupiedHoles: number;
    transplantedPlants: number;
    responsibleId: string;
    notes?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<PlantingCycle> {
  const crop = await db.crops.get(input.cropVarietyId);
  if (!crop) throw new Error('Data komoditas tidak ditemukan.');
  const area = await db.areas.get(input.areaId);
  if (!area) throw new Error('Area tanam tidak ditemukan.');

  if (area.verificationStatus === 'verified' && area.capacityHoles !== null) {
    if (area.occupiedHoles + input.occupiedHoles > area.capacityHoles) {
      throw new Error(
        `Alokasi melebihi kapasitas terverifikasi area ${area.code} (tersisa ${
          area.capacityHoles - area.occupiedHoles
        } lubang).`
      );
    }
  }

  const forecast = calculateHarvestForecast({
    sowingDate: input.sowingDate,
    transplantDate: input.transplantDate,
    harvestAgeBasis: crop.harvestAgeBasis,
    harvestDays: crop.harvestDays,
    transplantedPlants: input.transplantedPlants,
    survivalPct: crop.expectedSurvivalPct,
    targetWeightGrams: crop.targetWeightGrams,
    lossPct: crop.expectedLossPct,
  });

  const existingCount = await db.plantingCycles.count();
  const nowIso = new Date().toISOString();
  const cycle: PlantingCycle = {
    id: generateId(),
    batchCode: generateCode('TNM', existingCount + 1, input.transplantDate || input.sowingDate),
    sowingDate: input.sowingDate,
    transplantDate: input.transplantDate,
    cropVarietyId: crop.id,
    cropNameSnapshot: crop.cropName,
    varietyNameSnapshot: crop.varietyName,
    areaId: area.id,
    occupiedHoles: input.occupiedHoles,
    seedsSown: null,
    successfulSeedlings: null,
    transplantedPlants: input.transplantedPlants,
    confirmedMortality: 0,
    targetWeightGrams: crop.targetWeightGrams,
    harvestDays: crop.harvestDays,
    harvestAgeBasis: crop.harvestAgeBasis,
    survivalPctSnapshot: crop.expectedSurvivalPct,
    lossPctSnapshot: crop.expectedLossPct,
    harvestMethod: crop.harvestMethod,
    originalEstimatedHarvestDate: forecast.estimatedHarvestDate,
    originalEstimatedGrossGrams: forecast.estimatedGrossGrams
      ? Math.round(forecast.estimatedGrossGrams)
      : null,
    originalEstimatedNetGrams: forecast.estimatedNetGrams
      ? Math.round(forecast.estimatedNetGrams)
      : null,
    forecastComplete: forecast.isComplete,
    responsibleId: input.responsibleId,
    status: input.transplantDate ? 'PINDAH_TANAM' : 'PENYEMAIAN',
    notes: input.notes,
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.transaction('rw', [db.plantingCycles, db.areas, db.auditLogs], async () => {
    await db.plantingCycles.add(cycle);
    await db.areas.update(area.id, {
      occupiedHoles: area.occupiedHoles + input.occupiedHoles,
      operationalStatus: 'growing',
      updatedAt: nowIso,
    });
    await writeAuditLog(
      actor,
      'CREATE_PLANTING_CYCLE',
      'planting_cycles',
      cycle.id,
      `Menambah siklus tanam ${cycle.batchCode} (${crop.varietyName}) di ${area.code}.`
    );
  });

  return cycle;
}

export async function recordHarvestTx(
  input: {
    plantingCycleId: string;
    harvestDate: string;
    harvestTime: string;
    harvestedPlants: number;
    grossWeightGrams: number;
    saleableWeightGrams: number;
    rejectedWeightGrams: number;
    lossWeightGrams: number;
    qualityGrade: 'A' | 'B' | 'C';
    notes?: string;
    closeCycle?: boolean;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<HarvestRecord> {
  const balance = validateHarvestMassBalance(
    input.grossWeightGrams,
    input.saleableWeightGrams,
    input.rejectedWeightGrams,
    input.lossWeightGrams
  );
  if (!balance.valid) {
    throw new Error(
      `Neraca massa tidak seimbang (selisih ${balance.differenceGrams} g). Bruto harus sama dengan Layak Jual + Reject + Susut.`
    );
  }

  const cycle = await db.plantingCycles.get(input.plantingCycleId);
  if (!cycle) throw new Error('Siklus tanam tidak ditemukan.');

  const count = await db.harvestRecords.count();
  const nowIso = new Date().toISOString();
  const record: HarvestRecord = {
    id: generateId(),
    harvestCode: generateCode('PNN', count + 1, input.harvestDate),
    plantingCycleId: cycle.id,
    harvestDate: input.harvestDate,
    harvestTime: input.harvestTime,
    cropVarietyId: cycle.cropVarietyId,
    areaId: cycle.areaId,
    harvestedPlants: input.harvestedPlants,
    grossWeightGrams: Math.round(input.grossWeightGrams),
    saleableWeightGrams: Math.round(input.saleableWeightGrams),
    rejectedWeightGrams: Math.round(input.rejectedWeightGrams),
    lossWeightGrams: Math.round(input.lossWeightGrams),
    qualityGrade: input.qualityGrade,
    responsibleId: actor.id,
    notes: input.notes,
    inventoryPosted: true,
    createdAt: nowIso,
  };

  await db.transaction(
    'rw',
    [db.harvestRecords, db.plantingCycles, db.areas, db.inventoryItems, db.inventoryMovements, db.auditLogs],
    async () => {
      await db.harvestRecords.add(record);

      // Post saleable harvest to inventory once (idempotent key)
      const targetSku = cycle.cropNameSnapshot.toLowerCase().includes('selada')
        ? 'HSL-SLR'
        : 'HSL-SYN';
      const invItem = await db.inventoryItems.where('sku').equals(targetSku).first();
      if (invItem) {
        const idemKey = `harvest-receipt-${record.id}`;
        const existingMov = await db.inventoryMovements
          .where('idempotencyKey')
          .equals(idemKey)
          .first();
        if (!existingMov) {
          const qtyKg = Number((record.saleableWeightGrams / 1000).toFixed(3));
          await db.inventoryMovements.add({
            id: generateId(),
            itemId: invItem.id,
            movementDate: record.harvestDate,
            type: 'HARVEST_RECEIPT',
            quantity: qtyKg,
            direction: 'IN',
            referenceType: 'harvest_records',
            referenceId: record.id,
            idempotencyKey: idemKey,
            actorId: actor.id,
            notes: `Penerimaan panen ${record.harvestCode} (${cycle.batchCode})`,
            createdAt: nowIso,
          });
          await db.inventoryItems.update(invItem.id, {
            currentStock: Number((invItem.currentStock + qtyKg).toFixed(3)),
            updatedAt: nowIso,
          });
        }
      }

      if (input.closeCycle) {
        await db.plantingCycles.update(cycle.id, { status: 'SELESAI', updatedAt: nowIso });
        const area = await db.areas.get(cycle.areaId);
        if (area) {
          const remainingHoles = Math.max(0, area.occupiedHoles - cycle.occupiedHoles);
          await db.areas.update(area.id, {
            occupiedHoles: remainingHoles,
            operationalStatus: remainingHoles === 0 ? 'empty' : area.operationalStatus,
            updatedAt: nowIso,
          });
        }
      }

      await writeAuditLog(
        actor,
        'RECORD_HARVEST',
        'harvest_records',
        record.id,
        `Mencatat panen ${record.harvestCode} (${record.saleableWeightGrams / 1000} kg layak jual).`
      );
    }
  );

  return record;
}

export async function recordInventoryMovementTx(
  input: {
    itemId: string;
    movementDate: string;
    type: InventoryMovement['type'];
    quantity: number;
    direction: 'IN' | 'OUT';
    notes?: string;
    idempotencyKey?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<InventoryMovement> {
  assertPermission(actor, 'inventory.manage');
  const qty = assertFinitePositive(input.quantity, 'Jumlah pergerakan stok');

  return await db.transaction(
    'rw',
    [db.inventoryItems, db.inventoryMovements, db.auditLogs],
    async () => {
      if (input.idempotencyKey) {
        const dup = await db.inventoryMovements
          .where('idempotencyKey')
          .equals(input.idempotencyKey)
          .first();
        if (dup) return dup;
      }

      const item = await db.inventoryItems.get(input.itemId);
      if (!item) throw new Error('Item persediaan tidak ditemukan.');

      const allMovs = await db.inventoryMovements.where('itemId').equals(item.id).toArray();
      const nextMov: InventoryMovement = {
        id: generateId(),
        itemId: item.id,
        movementDate: input.movementDate,
        type: input.type,
        quantity: qty,
        direction: input.direction,
        idempotencyKey: input.idempotencyKey,
        actorId: actor.id,
        notes: input.notes,
        createdAt: new Date().toISOString(),
      };

      const nextBalance = calculateInventoryBalance(item.openingBalance, [...allMovs, nextMov]);
      if (nextBalance < 0) {
        throw new Error(
          `Stok tidak mencukupi untuk ${item.name}. Saldo saat ini ${item.currentStock} ${item.unit}.`
        );
      }

      await db.inventoryMovements.add(nextMov);
      await db.inventoryItems.update(item.id, {
        currentStock: nextBalance,
        updatedAt: new Date().toISOString(),
      });
      await writeAuditLog(
        actor,
        'INVENTORY_MOVEMENT',
        'inventory_movements',
        nextMov.id,
        `Mutasi ${input.direction} ${qty} ${item.unit} untuk ${item.name}.`
      );
      return nextMov;
    }
  );
}

export async function recordCustomerPaymentTx(
  input: {
    invoiceId: string;
    paymentDate: string;
    amountIdr: number;
    method: Payment['method'];
    cashAccountId: string;
    notes?: string;
    idempotencyKey?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<Payment> {
  assertPermission(actor, 'receivables.manage');
  const amount = assertSafePositiveInt(input.amountIdr, 'Nominal pembayaran');
  const idemKey = input.idempotencyKey?.trim() || generateId();

  return await db.transaction(
    'rw',
    [
      db.payments,
      db.invoices,
      db.salesOrders,
      db.customers,
      db.cashTransactions,
      db.counters,
      db.auditLogs,
    ],
    async () => {
      const existing = await db.payments.where('idempotencyKey').equals(idemKey).first();
      if (existing) {
        return existing;
      }

      const invoice = await db.invoices.get(input.invoiceId);
      if (!invoice) throw new Error('Faktur tidak ditemukan.');

      const outstanding = calculateOutstandingReceivable(invoice);
      if (amount > outstanding) {
        throw new Error(
          `Nominal pembayaran melebihi sisa piutang (Rp ${outstanding.toLocaleString('id-ID')}).`
        );
      }

      const nowIso = new Date().toISOString();
      const paymentCode = await nextSequentialCode('BYR', input.paymentDate);
      const txCode = await nextSequentialCode('KAS', input.paymentDate);

      const payment: Payment = {
        id: generateId(),
        paymentCode,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        paymentDate: input.paymentDate,
        amountIdr: amount,
        method: input.method,
        cashAccountId: input.cashAccountId,
        idempotencyKey: idemKey,
        notes: input.notes,
        recordedById: actor.id,
        createdAt: nowIso,
      };

      const customer = await db.customers.get(invoice.customerId);
      const cashTx: CashTransaction = {
        id: generateId(),
        transactionCode: txCode,
        transactionDate: input.paymentDate,
        type: 'PEMASUKAN',
        category: 'Penjualan sayuran',
        description: `Pembayaran ${invoice.invoiceNumber} (${customer?.name ?? 'Pelanggan'})`,
        amountIdr: amount,
        accountId: input.cashAccountId,
        paymentMethod: input.method,
        customerId: invoice.customerId,
        invoiceId: invoice.id,
        responsibleId: actor.id,
        approvalStatus: 'DISETUJUI',
        idempotencyKey: `cash-${idemKey}`,
        createdAt: nowIso,
      };

      await db.payments.add(payment);
      const newPaid = invoice.paidAmountIdr + amount;
      await db.invoices.update(invoice.id, {
        paidAmountIdr: newPaid,
        updatedAt: nowIso,
      });
      const newStatus =
        newPaid >= invoice.originalAmountIdr - invoice.creditAmountIdr
          ? 'LUNAS'
          : 'DIBAYAR_SEBAGIAN';
      await db.salesOrders.update(invoice.salesOrderId, {
        paymentStatus: newStatus,
        updatedAt: nowIso,
      });
      await db.cashTransactions.add(cashTx);
      await writeAuditLog(
        actor,
        'RECORD_PAYMENT',
        'payments',
        payment.id,
        `Mencatat pembayaran ${payment.paymentCode} sebesar Rp ${amount.toLocaleString('id-ID')} untuk ${invoice.invoiceNumber}.`
      );
      return payment;
    }
  );
}

export async function reverseCashTransactionTx(
  originalTxId: string,
  reason: string,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<CashTransaction> {
  if (reason.trim().length < 5) {
    throw new Error('Alasan pembatalan/pembalikan minimal 5 karakter.');
  }
  const orig = await db.cashTransactions.get(originalTxId);
  if (!orig) throw new Error('Transaksi tidak ditemukan.');
  if (orig.approvalStatus === 'DIBATALKAN') {
    throw new Error('Transaksi ini sudah pernah dibatalkan.');
  }

  const nowIso = new Date().toISOString();
  const txCount = await db.cashTransactions.count();
  const reversal: CashTransaction = {
    id: generateId(),
    transactionCode: generateCode('KOR', txCount + 1, getJakartaToday()),
    transactionDate: getJakartaToday(),
    type: 'KOREKSI',
    category: orig.category,
    description: `Pembalikan ${orig.transactionCode}: ${reason}`,
    amountIdr: orig.type === 'PEMASUKAN' || orig.type === 'SETORAN_MODAL' ? -orig.amountIdr : orig.amountIdr,
    accountId: orig.accountId,
    paymentMethod: orig.paymentMethod,
    responsibleId: actor.id,
    approvalStatus: 'DISETUJUI',
    isReversal: true,
    reversedTransactionId: orig.id,
    reversalReason: reason,
    createdAt: nowIso,
  };

  await db.transaction('rw', [db.cashTransactions, db.auditLogs], async () => {
    await db.cashTransactions.update(orig.id, {
      approvalStatus: 'DIBATALKAN',
      reversalReason: reason,
    });
    await db.cashTransactions.add(reversal);
    await writeAuditLog(
      actor,
      'REVERSE_CASH_TRANSACTION',
      'cash_transactions',
      orig.id,
      `Membalikkan transaksi ${orig.transactionCode}. Alasan: ${reason}`
    );
  });

  return reversal;
}

export async function updateIncidentStatusTx(
  incidentId: string,
  toStatus: IncidentStatus,
  note: string,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  const inc = await db.incidents.get(incidentId);
  if (!inc) throw new Error('Temuan tidak ditemukan.');
  const nowIso = new Date().toISOString();

  await db.transaction('rw', [db.incidents, db.incidentHistory, db.auditLogs], async () => {
    await db.incidents.update(incidentId, {
      status: toStatus,
      resolvedAt: toStatus === 'SELESAI' ? nowIso : undefined,
      verificationNotes: toStatus === 'SELESAI' ? note : inc.verificationNotes,
      updatedAt: nowIso,
    });
    await db.incidentHistory.add({
      id: generateId(),
      incidentId,
      actorId: actor.id,
      fromStatus: inc.status,
      toStatus,
      note: note.trim() || `Status diubah menjadi ${toStatus}.`,
      createdAt: nowIso,
    });
    await writeAuditLog(
      actor,
      'UPDATE_INCIDENT_STATUS',
      'incidents',
      incidentId,
      `Status temuan ${inc.incidentCode} diubah dari ${inc.status} ke ${toStatus}.`
    );
  });
}

export async function createSalesOrderTx(
  input: {
    customerId: string;
    orderDate: string;
    deliveryDate: string;
    items: SalesOrder['items'];
    discountIdr: number;
    deliveryFeeIdr: number;
    paymentTermsDays: number;
    notes?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<{ order: SalesOrder; invoice: Invoice }> {
  assertPermission(actor, 'sales.manage');
  const subtotal = input.items.reduce((s, item) => s + Math.round(item.subtotalIdr), 0);
  const discount = Math.round(input.discountIdr);
  const deliveryFee = Math.round(input.deliveryFeeIdr);
  if (!Number.isFinite(input.discountIdr) || discount < 0) {
    throw new Error('Diskon tidak boleh bernilai negatif.');
  }
  if (!Number.isFinite(input.deliveryFeeIdr) || deliveryFee < 0) {
    throw new Error('Ongkos kirim tidak boleh bernilai negatif.');
  }
  if (discount > subtotal) {
    throw new Error(
      `Diskon (Rp ${discount.toLocaleString('id-ID')}) tidak boleh melebihi subtotal pesanan (Rp ${subtotal.toLocaleString('id-ID')}).`
    );
  }
  const totalIdr = subtotal - discount + deliveryFee;
  if (totalIdr < 0) {
    throw new Error('Total pesanan tidak boleh bernilai negatif.');
  }
  const nowIso = new Date().toISOString();
  const count = await db.salesOrders.count();

  const order: SalesOrder = {
    id: generateId(),
    orderCode: generateCode('PJL', count + 1, input.orderDate),
    customerId: input.customerId,
    orderDate: input.orderDate,
    deliveryDate: input.deliveryDate,
    items: input.items,
    discountIdr: Math.round(input.discountIdr),
    deliveryFeeIdr: Math.round(input.deliveryFeeIdr),
    totalIdr,
    paymentTermsDays: input.paymentTermsDays,
    orderStatus: 'DIKONFIRMASI',
    paymentStatus: 'BELUM_DIBAYAR',
    inventoryDispatched: false,
    notes: input.notes,
    createdById: actor.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const invoice: Invoice = {
    id: generateId(),
    invoiceNumber: `INV-${input.orderDate.slice(0, 4)}-${String(count + 1).padStart(4, '0')}`,
    salesOrderId: order.id,
    customerId: input.customerId,
    invoiceDate: input.orderDate,
    dueDate: addCalendarDays(input.orderDate, input.paymentTermsDays),
    originalAmountIdr: totalIdr,
    paidAmountIdr: 0,
    creditAmountIdr: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.transaction('rw', [db.salesOrders, db.invoices, db.auditLogs], async () => {
    await db.salesOrders.add(order);
    await db.invoices.add(invoice);
    await writeAuditLog(
      actor,
      'CREATE_SALES_ORDER',
      'sales_orders',
      order.id,
      `Membuat pesanan ${order.orderCode} dan faktur ${invoice.invoiceNumber} senilai Rp ${totalIdr.toLocaleString('id-ID')}.`
    );
  });

  return { order, invoice };
}

export async function createPurchaseTx(
  input: Omit<Purchase, 'id' | 'purchaseCode' | 'createdAt' | 'createdById' | 'idempotencyKey'>,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<Purchase> {
  const count = await db.purchases.count();
  const nowIso = new Date().toISOString();
  const idemKey = `pur-${input.supplierId}-${input.purchaseDate}-${input.totalIdr}-${count + 1}`;
  const purchase: Purchase = {
    ...input,
    id: generateId(),
    purchaseCode: generateCode('PMB', count + 1, input.purchaseDate),
    idempotencyKey: idemKey,
    createdById: actor.id,
    createdAt: nowIso,
  };

  await db.transaction(
    'rw',
    [db.purchases, db.inventoryItems, db.inventoryMovements, db.auditLogs],
    async () => {
      await db.purchases.add(purchase);
      if (purchase.inventoryReceived) {
        for (const line of purchase.items) {
          const item = await db.inventoryItems.get(line.inventoryItemId);
          if (!item) continue;
          const mKey = `${idemKey}-${line.inventoryItemId}`;
          const exists = await db.inventoryMovements.where('idempotencyKey').equals(mKey).first();
          if (exists) continue;
          await db.inventoryMovements.add({
            id: generateId(),
            itemId: item.id,
            movementDate: purchase.receivedDate || purchase.purchaseDate,
            type: 'PURCHASE_RECEIPT',
            quantity: line.quantity,
            direction: 'IN',
            referenceType: 'purchases',
            referenceId: purchase.id,
            idempotencyKey: mKey,
            actorId: actor.id,
            notes: `Penerimaan pembelian ${purchase.purchaseCode}`,
            createdAt: nowIso,
          });
          await db.inventoryItems.update(item.id, {
            currentStock: Number((item.currentStock + line.quantity).toFixed(3)),
            updatedAt: nowIso,
          });
        }
      }
      await writeAuditLog(
        actor,
        'CREATE_PURCHASE',
        'purchases',
        purchase.id,
        `Mencatat pembelian ${purchase.purchaseCode} senilai Rp ${purchase.totalIdr.toLocaleString('id-ID')}.`
      );
    }
  );
  return purchase;
}

export async function createPackingBatchTx(
  input: Omit<PackingBatch, 'id' | 'packingCode' | 'createdAt'>,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<PackingBatch> {
  if (input.packedWeightGrams + input.remainingWeightGrams + input.lossWeightGrams > input.availableInputGrams) {
    throw new Error('Total berat dikemas + sisa + susut melebihi berat panen yang tersedia.');
  }
  const count = await db.packingBatches.count();
  const batch: PackingBatch = {
    ...input,
    id: generateId(),
    packingCode: generateCode('KMS', count + 1, input.packingDate),
    createdAt: new Date().toISOString(),
  };
  await db.packingBatches.add(batch);
  await writeAuditLog(
    actor,
    'CREATE_PACKING_BATCH',
    'packing_batches',
    batch.id,
    `Membuat batch pengemasan ${batch.packingCode} (${batch.packCount} kemasan × ${batch.packSizeGrams} g).`
  );
  return batch;
}

export async function createNurseryBatchTx(
  input: Omit<NurseryBatch, 'id' | 'batchCode' | 'createdAt' | 'updatedAt'>,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<NurseryBatch> {
  if (input.successfulSeedlings > input.seedsSown) {
    throw new Error('Jumlah bibit berhasil tidak boleh melebihi benih disemai.');
  }
  const count = await db.nurseryBatches.count();
  const nowIso = new Date().toISOString();
  const batch: NurseryBatch = {
    ...input,
    id: generateId(),
    batchCode: generateCode('SEM', count + 1, input.sowingDate),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.nurseryBatches.add(batch);
  await writeAuditLog(
    actor,
    'CREATE_NURSERY_BATCH',
    'nursery_batches',
    batch.id,
    `Mencatat batch persemaian ${batch.batchCode}.`
  );
  return batch;
}

export async function createMonitoringLogTx(
  input: Omit<MonitoringLog, 'id' | 'createdAt' | 'updatedAt' | 'syncStatus'>,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>,
  isOffline = false
): Promise<MonitoringLog> {
  const existing = await db.monitoringLogs
    .where('[areaId+inspectionDate+shift]')
    .equals([input.areaId, input.inspectionDate, input.shift])
    .first();
  if (existing) {
    throw new Error(
      `Monitoring untuk area ini pada tanggal ${input.inspectionDate} shift ${input.shift} sudah tercatat.`
    );
  }
  const nowIso = new Date().toISOString();
  const log: MonitoringLog = {
    ...input,
    id: generateId(),
    syncStatus: isOffline ? 'PENDING_SYNC' : 'LOCAL_SAVED',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.monitoringLogs.add(log);
  await writeAuditLog(
    actor,
    'CREATE_MONITORING_LOG',
    'monitoring_logs',
    log.id,
    `Mencatat monitoring shift ${log.shift} tanggal ${log.inspectionDate}.`
  );
  return log;
}

export async function createTaskTx(
  input: Omit<FarmTask, 'id' | 'taskCode' | 'createdAt' | 'updatedAt'>,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<FarmTask> {
  if (input.recurrenceKey) {
    const existing = await db.tasks.where('recurrenceKey').equals(input.recurrenceKey).first();
    if (existing) return existing;
  }
  const count = await db.tasks.count();
  const nowIso = new Date().toISOString();
  const task: FarmTask = {
    ...input,
    id: generateId(),
    taskCode: generateCode('TGS', count + 1, input.dueDate),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.tasks.add(task);
  await writeAuditLog(actor, 'CREATE_TASK', 'tasks', task.id, `Membuat tugas ${task.taskCode}: ${task.title}.`);
  return task;
}

export async function updateUserRoleTx(
  targetUserId: string,
  newRole: UserRole,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  const target = await db.staff.get(targetUserId);
  if (!target) throw new Error('Pengguna tidak ditemukan.');
  if (target.role === 'OWNER' && newRole !== 'OWNER') {
    const owners = await db.staff.where('role').equals('OWNER').filter((u) => u.isActive).count();
    if (owners <= 1) {
      throw new Error('Tidak dapat menurunkan peran pemilik aktif terakhir.');
    }
  }
  await db.staff.update(targetUserId, { role: newRole, updatedAt: new Date().toISOString() });
  await writeAuditLog(
    actor,
    'UPDATE_USER_ROLE',
    'staff_profiles',
    targetUserId,
    `Peran ${target.fullName} diubah menjadi ${newRole}.`
  );
}

export async function updateAreaVerificationTx(
  areaId: string,
  updates: {
    code?: string;
    name?: string;
    areaFunction?: AreaFunction;
    capacityHoles?: number | null;
    verificationStatus: VerificationStatus;
    operationalStatus?: AreaOperationalStatus;
    notes?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  if (!hasPermission(actor.role, 'areas.manage')) {
    throw new Error('Hanya Pemilik atau Manajer Operasional yang dapat mengubah verifikasi meja.');
  }
  const existing = await db.areas.get(areaId);
  if (!existing) throw new Error('Area tanam tidak ditemukan.');

  const nextCap = updates.capacityHoles === undefined ? existing.capacityHoles : updates.capacityHoles;
  if (nextCap !== null && (!Number.isFinite(nextCap) || nextCap < 0)) {
    throw new Error('Kapasitas lubang harus berupa angka nol atau positif.');
  }
  const nextCode = updates.code?.trim().toUpperCase() || existing.code;
  const nextName = updates.name?.trim() || existing.name;
  const nextFunc = updates.areaFunction ?? existing.areaFunction;
  const nextOpStatus =
    updates.operationalStatus ??
    (updates.verificationStatus === 'verified' && existing.operationalStatus === 'unverified'
      ? nextFunc === 'nursery'
        ? 'nursery'
        : 'empty'
      : updates.verificationStatus !== 'verified' && existing.occupiedHoles === 0
      ? 'unverified'
      : existing.operationalStatus);

  await db.areas.update(areaId, {
    code: nextCode,
    name: nextName,
    areaFunction: nextFunc,
    capacityHoles: nextCap,
    verificationStatus: updates.verificationStatus,
    operationalStatus: nextOpStatus,
    notes: updates.notes?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  });

  await writeAuditLog(
    actor,
    'UPDATE_AREA_VERIFICATION',
    'areas',
    areaId,
    `Memperbarui ${nextCode}: status verifikasi ${existing.verificationStatus} → ${updates.verificationStatus}, kapasitas ${existing.capacityHoles ?? 'semai'} → ${nextCap ?? 'semai'}.`
  );
}

export async function setupInitialOwnerTx(input: {
  fullName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ user: StaffProfile; sessionToken: string }> {
  const alreadyConfigured = await hasOwnerWithPassword();
  if (alreadyConfigured) {
    throw new Error('Akun pemilik sudah pernah disiapkan. Silakan masuk melalui halaman login.');
  }
  const normalizedUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(normalizedUsername)) {
    throw new Error('Username harus 3–30 karakter (huruf kecil, angka, titik, garis bawah, atau strip).');
  }
  const strengthErr = validatePasswordStrength(input.password);
  if (strengthErr) throw new Error(strengthErr);

  const { salt, hash } = await hashPasswordPbkdf2(input.password);
  const nowIso = new Date().toISOString();
  const normalizedEmail = input.email.trim().toLowerCase();
  const existingOwner = await db.staff.where('role').equals('OWNER').first();

  const owner: StaffProfile = existingOwner
    ? {
        ...existingOwner,
        username: normalizedUsername,
        fullName: input.fullName.trim() || existingOwner.fullName,
        email: normalizedEmail || existingOwner.email,
        passwordSalt: salt,
        passwordHash: hash,
        mustChangePassword: false,
        isActive: true,
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      }
    : {
        id: `staff-owner-${generateId().slice(0, 8)}`,
        username: normalizedUsername,
        passwordSalt: salt,
        passwordHash: hash,
        mustChangePassword: false,
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        role: 'OWNER',
        isActive: true,
        lastLoginAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  const sessionToken = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await db.transaction('rw', [db.staff, db.authSessions, db.auditLogs], async () => {
    await db.staff.put(owner);
    await db.authSessions.put({
      token: sessionToken,
      userId: owner.id,
      createdAt: nowIso,
      expiresAt,
    });
    await writeAuditLog(owner, 'SETUP_OWNER', 'staff_profiles', owner.id, `Menyiapkan akun pemilik awal: ${normalizedUsername}.`);
  });

  return { user: owner, sessionToken };
}

export async function validateSessionToken(token: string | null): Promise<StaffProfile | null> {
  if (!token || token.length < 32) return null;
  const session = await db.authSessions.get(token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await db.authSessions.delete(token);
    return null;
  }
  const user = await db.staff.get(session.userId);
  if (!user || !user.isActive) {
    await db.authSessions.delete(token);
    return null;
  }
  // Sliding expiration renewal
  const renewedExpires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await db.authSessions.update(token, { expiresAt: renewedExpires });
  return user;
}

export async function revokeSessionToken(token: string | null): Promise<void> {
  if (!token) return;
  await db.authSessions.delete(token);
}

export async function authenticateUser(
  username: string,
  password: string
): Promise<{ user: StaffProfile; sessionToken: string }> {
  const normalized = username.trim().toLowerCase();
  if (!normalized || !password) {
    throw new Error('Username dan kata sandi wajib diisi.');
  }

  const attempt = await db.loginAttempts.get(normalized);
  if (attempt?.lockedUntil && new Date(attempt.lockedUntil).getTime() > Date.now()) {
    const remainingSec = Math.ceil((new Date(attempt.lockedUntil).getTime() - Date.now()) / 1000);
    throw new Error(`Terlalu banyak percobaan gagal. Coba lagi dalam ${remainingSec} detik.`);
  }

  const staffList = await db.staff.toArray();
  const user = staffList.find(
    (s) => (s.username ?? '').toLowerCase() === normalized || s.email.toLowerCase() === normalized
  );

  const recordFailure = async (reason: string) => {
    const nextCount = (attempt?.failCount ?? 0) + 1;
    const lockMs =
      nextCount >= MAX_LOGIN_FAILURES
        ? Math.min(15 * 60 * 1000, 30_000 * Math.pow(2, nextCount - MAX_LOGIN_FAILURES))
        : 0;
    const lockedUntil = lockMs > 0 ? new Date(Date.now() + lockMs).toISOString() : null;
    await db.loginAttempts.put({
      username: normalized,
      failCount: nextCount,
      lockedUntil,
      lastAttemptAt: new Date().toISOString(),
    });
    await writeAuditLog(
      { id: user?.id ?? 'unknown', fullName: normalized, role: user?.role ?? 'OPERATOR' },
      'USER_LOGIN_FAILED',
      'staff_profiles',
      user?.id ?? 'unknown',
      `Login gagal (${reason}) untuk "${normalized}". Percobaan #${nextCount}.`
    );
  };

  if (!user) {
    await recordFailure('akun tidak ditemukan');
    throw new Error('Username atau kata sandi salah.');
  }
  if (!user.isActive) {
    await recordFailure('akun nonaktif');
    throw new Error('Akun ini sedang dinonaktifkan. Hubungi Pemilik (Owner) kebun.');
  }

  const { valid, needsRehash } = await verifyPassword(password, user.passwordSalt, user.passwordHash);
  if (!valid) {
    await recordFailure('kata sandi salah');
    throw new Error('Username atau kata sandi salah.');
  }

  const nowIso = new Date().toISOString();
  const updates: Partial<StaffProfile> = { lastLoginAt: nowIso, updatedAt: nowIso };
  if (needsRehash) {
    const upgraded = await hashPasswordPbkdf2(password);
    updates.passwordSalt = upgraded.salt;
    updates.passwordHash = upgraded.hash;
  }

  const sessionToken = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await db.transaction('rw', [db.staff, db.authSessions, db.loginAttempts, db.auditLogs], async () => {
    await db.staff.update(user.id, updates);
    await db.loginAttempts.delete(normalized);
    await db.authSessions.put({
      token: sessionToken,
      userId: user.id,
      createdAt: nowIso,
      expiresAt,
    });
    await writeAuditLog(
      user,
      'USER_LOGIN',
      'staff_profiles',
      user.id,
      `Login berhasil: ${user.username ?? user.email}${needsRehash ? ' (hash diperbarui ke PBKDF2)' : ''}.`
    );
  });

  return { user: { ...user, ...updates }, sessionToken };
}

export async function changeOwnPasswordTx(
  userId: string,
  oldPassword: string,
  newPassword: string
): Promise<void> {
  const user = await db.staff.get(userId);
  if (!user) throw new Error('Pengguna tidak ditemukan.');
  const { valid } = await verifyPassword(oldPassword, user.passwordSalt, user.passwordHash);
  if (!valid) throw new Error('Kata sandi lama tidak sesuai.');
  const strengthErr = validatePasswordStrength(newPassword);
  if (strengthErr) throw new Error(strengthErr);
  if (constantTimeEqual(oldPassword, newPassword)) {
    throw new Error('Kata sandi baru harus berbeda dari kata sandi lama.');
  }
  const { salt, hash } = await hashPasswordPbkdf2(newPassword);
  await db.staff.update(userId, {
    passwordSalt: salt,
    passwordHash: hash,
    mustChangePassword: false,
    updatedAt: new Date().toISOString(),
  });
  await writeAuditLog(user, 'CHANGE_PASSWORD', 'staff_profiles', userId, 'Pengguna mengganti kata sandi akun sendiri.');
}

export async function createUserTx(
  input: {
    fullName: string;
    username: string;
    email: string;
    phone?: string;
    role: UserRole;
    initialPassword: string;
    permissionOverrides?: StaffProfile['permissionOverrides'];
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<StaffProfile> {
  assertPermission(actor, 'users.manage');
  const normalizedUsername = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(normalizedUsername)) {
    throw new Error('Username harus 3–30 karakter (huruf kecil, angka, titik, garis bawah, atau strip).');
  }
  const strengthErr = validatePasswordStrength(input.initialPassword);
  if (strengthErr) throw new Error(strengthErr);

  const existing = await db.staff.toArray();
  if (existing.some((s) => (s.username ?? '').toLowerCase() === normalizedUsername)) {
    throw new Error(`Username "${normalizedUsername}" sudah digunakan.`);
  }
  const normalizedEmail = input.email.trim().toLowerCase();
  if (existing.some((s) => s.email.toLowerCase() === normalizedEmail)) {
    throw new Error(`Email "${normalizedEmail}" sudah digunakan.`);
  }

  const { salt, hash } = await hashPasswordPbkdf2(input.initialPassword);
  const nowIso = new Date().toISOString();
  const profile: StaffProfile = {
    id: `staff-${generateId().slice(0, 8)}`,
    username: normalizedUsername,
    passwordSalt: salt,
    passwordHash: hash,
    mustChangePassword: true,
    fullName: input.fullName.trim(),
    email: normalizedEmail,
    phone: input.phone?.trim() || undefined,
    role: input.role,
    isActive: true,
    permissionOverrides: input.permissionOverrides,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await db.staff.add(profile);
  await writeAuditLog(actor, 'CREATE_USER', 'staff_profiles', profile.id, `Membuat akun ${normalizedUsername} (${input.role}).`);
  return profile;
}

export async function resetUserPasswordTx(
  targetUserId: string,
  newTempPassword: string,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  assertPermission(actor, 'users.manage');
  const strengthErr = validatePasswordStrength(newTempPassword);
  if (strengthErr) throw new Error(strengthErr);
  const target = await db.staff.get(targetUserId);
  if (!target) throw new Error('Pengguna tidak ditemukan.');

  const { salt, hash } = await hashPasswordPbkdf2(newTempPassword);
  await db.transaction('rw', [db.staff, db.authSessions, db.auditLogs], async () => {
    await db.staff.update(targetUserId, {
      passwordSalt: salt,
      passwordHash: hash,
      mustChangePassword: true,
      updatedAt: new Date().toISOString(),
    });
    // Invalidate all active sessions for the reset user
    await db.authSessions.where('userId').equals(targetUserId).delete();
    await writeAuditLog(actor, 'RESET_USER_PASSWORD', 'staff_profiles', targetUserId, `Mereset kata sandi akun ${target.username ?? target.email}.`);
  });
}

export async function toggleUserActiveTx(
  targetUserId: string,
  nextActive: boolean,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  assertPermission(actor, 'users.manage');
  if (!nextActive && targetUserId === actor.id) {
    throw new Error('Anda tidak dapat menonaktifkan akun Anda sendiri.');
  }
  const target = await db.staff.get(targetUserId);
  if (!target) throw new Error('Pengguna tidak ditemukan.');
  if (!nextActive && target.role === 'OWNER') {
    const owners = await db.staff.where('role').equals('OWNER').filter((u) => u.isActive).count();
    if (owners <= 1) throw new Error('Tidak dapat menonaktifkan pemilik aktif terakhir.');
  }
  await db.transaction('rw', [db.staff, db.authSessions, db.auditLogs], async () => {
    await db.staff.update(targetUserId, { isActive: nextActive, updatedAt: new Date().toISOString() });
    if (!nextActive) {
      await db.authSessions.where('userId').equals(targetUserId).delete();
    }
    await writeAuditLog(
      actor,
      nextActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      'staff_profiles',
      targetUserId,
      `${nextActive ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${target.username ?? target.email}.`
    );
  });
}

export async function updateUserPermissionsTx(
  targetUserId: string,
  permissionOverrides: StaffProfile['permissionOverrides'] | undefined,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  assertPermission(actor, 'users.manage');
  const target = await db.staff.get(targetUserId);
  if (!target) throw new Error('Pengguna tidak ditemukan.');
  await db.staff.update(targetUserId, {
    permissionOverrides,
    updatedAt: new Date().toISOString(),
  });
  const granted = permissionOverrides?.grant?.length ?? 0;
  const revoked = permissionOverrides?.revoke?.length ?? 0;
  await writeAuditLog(
    actor,
    'UPDATE_USER_PERMISSIONS',
    'staff_profiles',
    targetUserId,
    `Memperbarui hak akses akun ${target.username ?? target.email} (+${granted} tambahan, -${revoked} dibatasi).`
  );
}

export async function createNotificationDirectiveTx(
  input: {
    title: string;
    message: string;
    priority: 'RENDAH' | 'SEDANG' | 'TINGGI';
    targetRole?: UserRole | 'ALL';
    targetUserId?: string;
    linkPath?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<void> {
  if (actor.role !== 'OWNER' && actor.role !== 'MANAGER') {
    throw new Error('Hanya Pemilik atau Manajer Operasional yang dapat mengirim arahan langsung.');
  }
  const cleanTitle = input.title.trim();
  const cleanMessage = input.message.trim();
  if (!cleanTitle || !cleanMessage) {
    throw new Error('Judul dan isi arahan wajib diisi.');
  }
  const id = `notif-${generateId().slice(0, 10)}`;
  const nowIso = new Date().toISOString();
  await db.notifications.add({
    id,
    type: 'DIRECTIVE',
    category: 'DIRECTIVE',
    priority: input.priority,
    targetRole: input.targetUserId ? undefined : input.targetRole ?? 'ALL',
    targetUserId: input.targetUserId || undefined,
    senderId: actor.id,
    senderName: actor.fullName,
    readByUserIds: [actor.id],
    title: cleanTitle,
    message: cleanMessage,
    linkPath: input.linkPath?.trim() || '/notifikasi',
    isRead: false,
    dedupKey: `directive-${id}`,
    createdAt: nowIso,
  });
  const targetLabel = input.targetUserId
    ? `pengguna ${input.targetUserId}`
    : `peran ${input.targetRole ?? 'ALL'}`;
  await writeAuditLog(
    actor,
    'CREATE_DIRECTIVE',
    'notifications',
    id,
    `Mengirim arahan "${cleanTitle}" ke ${targetLabel} (prioritas ${input.priority}).`
  );
}
