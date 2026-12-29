import { invoiceNumberFor } from '@/domain/invoicePayment';
import {resolveAccount} from '@/domain/commercialWorkflow';
import { db } from './db';
import { generateDemoDataset } from '@/data/demo/seed';
import {packingSiblings,packingSource,type PackingRef} from './packingSource';
import {
  calculateHarvestForecast,
  calculateInventoryBalance,
  calculateOutstandingReceivable,
  validateHarvestMassBalance,
} from '@/domain/calculations';
import { addCalendarDays, getJakartaToday, getJakartaTime } from '@/utils/format';
import { isBusinessDate } from '@/domain/dateRange';
import { generateCode, generateId } from '@/utils/id';
import { formatJakartaTimestamp } from '@/domain/coordination';
import { hasPermission } from '@/domain/policies';
import { nurseryV2Schema,harvestV2Schema,gradeDisposition,gradeDispositionSchema,calculateGradeMass,harvestGrades,type NurseryV2Input,type HarvestV2Input,type GradeDisposition } from '@/domain/productionV2';
import { plantingV2Schema,nurseryCensusSchema,harvestStockPostingSchema,type PlantingV2Input,type NurseryCensusInput,type HarvestStockPostingInput } from "@/domain/productionV2";
import { monitoringV2Schema, type MonitoringV2Input } from '@/domain/monitoringMeasurements';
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
      if(item.stockInitializationPending)throw new Error('Verifikasi saldo awal melalui Koreksi Stok terlebih dahulu.');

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
      db.financialAccounts,
      db.settings,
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
        if(existing.invoiceId===input.invoiceId&&existing.paymentDate===input.paymentDate&&existing.amountIdr===amount&&existing.method===input.method&&(!input.cashAccountId||existing.cashAccountId===input.cashAccountId)&&existing.recordedById===actor.id&&(existing.notes??'')===(input.notes??''))return existing;
        throw new Error('Identitas pembayaran sudah digunakan.');
      }

      const invoice = await db.invoices.get(input.invoiceId);
      if (!invoice||invoice.supersededByInvoiceId||invoice.billingCancelled) throw new Error('Faktur tidak aktif.');
      const mapping=(await db.settings.toCollection().first())?.paymentMapping;
      if(!input.cashAccountId||mapping?.[input.method]){const account=resolveAccount(await db.financialAccounts.toArray(),mapping,input.method);if(!account)throw Error('Atur akun penerima untuk metode pembayaran di Piutang terlebih dahulu.');if(input.cashAccountId&&input.cashAccountId!==account.id)throw Error('Akun penerima telah berubah. Muat ulang aplikasi.');input={...input,cashAccountId:account.id};}
      if(!isBusinessDate(input.paymentDate)||input.paymentDate>getJakartaToday()||input.paymentDate<invoice.invoiceDate)throw new Error('Tanggal bayar aktual tidak valid.');
      if(!(await db.financialAccounts.get(input.cashAccountId))?.isActive)throw new Error('Akun kas tidak aktif.');
      if(!['TRANSFER_BANK','TUNAI','QRIS','EWALLET'].includes(input.method))throw new Error('Metode pembayaran tidak valid.');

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
        category: invoice.trainingEventId?'Pelatihan':'Penjualan sayuran',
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
      await applyInvoicePaymentStatus(invoice,newPaid,nowIso);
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

export async function createCashReversalInTx(orig:CashTransaction,reason:string,actor:Pick<StaffProfile,'id'|'fullName'|'role'>):Promise<CashTransaction>{
  if(orig.reversalTransactionId){
    const prior=await db.cashTransactions.get(orig.reversalTransactionId);
    if(prior&&prior.reversalReason===reason&&prior.responsibleId===actor.id)return prior;
    throw new Error('Transaksi telah dibalikkan.');
  }
  if(orig.approvalStatus!=='DISETUJUI'||orig.isReversal||!Number.isSafeInteger(orig.amountIdr)||orig.amountIdr<=0)throw new Error('Transaksi tidak dapat dibalikkan.');
  const stamp=new Date().toISOString(),today=getJakartaToday();
  const reversal:CashTransaction={id:generateId(),transactionCode:generateCode('KOR',await db.cashTransactions.count()+1,today),transactionDate:today,type:orig.type,category:orig.category,description:'Pembalikan '+orig.transactionCode+': '+reason,amountIdr:orig.amountIdr,accountId:orig.accountId,destinationAccountId:orig.destinationAccountId,paymentMethod:orig.paymentMethod,customerId:orig.customerId,supplierId:orig.supplierId,purchaseId:orig.purchaseId,invoiceId:orig.invoiceId,trainingSaleId:orig.trainingSaleId,responsibleId:actor.id,approvalStatus:'DISETUJUI',isReversal:true,reversalVersion:2,reversedTransactionId:orig.id,reversalReason:reason,createdAt:stamp};
  await db.cashTransactions.add(reversal);await db.cashTransactions.update(orig.id,{reversalTransactionId:reversal.id,reversalReason:reason});
  await writeAuditLog(actor,'REVERSE_CASH_TRANSACTION','cash_transactions',orig.id,'Pembalikan '+orig.transactionCode+': '+reason);
  return reversal;
}
export async function reverseCashTransactionTx(originalTxId:string,reason:string,actor:Pick<StaffProfile,'id'|'fullName'|'role'>):Promise<CashTransaction>{
  assertPermission(actor,'finance.manage');
  const note=reason.trim();if(note.length<5||note.length>500)throw new Error('Alasan pembalikan minimal 5 dan maksimal 500 karakter.');
  return db.transaction('rw',[db.cashTransactions,db.auditLogs],async()=>{
    const orig=await db.cashTransactions.get(originalTxId);
    if(!orig)throw new Error('Transaksi tidak ditemukan.');
    if(orig.invoiceId||orig.purchaseId||orig.trainingSaleId)throw new Error('Gunakan pembalikan pada modul transaksi terkait agar saldo piutang atau utang tidak salah.');
    return createCashReversalInTx(orig,note,actor);
  });
}
export async function reverseCustomerPaymentTx(paymentId:string,reason:string,actor:StaffProfile):Promise<Payment>{
 requireActivePermission(actor,'finance.manage');requireActivePermission(actor,'receivables.manage');
 const note=reason.trim();if(note.length<5||note.length>500)throw new Error('Alasan pembalikan minimal 5 dan maksimal 500 karakter.');
 return db.transaction('rw',[db.payments,db.invoices,db.salesOrders,db.cashTransactions,db.auditLogs],async()=>{
  const p=await db.payments.get(paymentId);
  if(!p)throw new Error('Pembayaran tidak ditemukan.');
  if(p.reversedAt){if(p.reversalReason===note)return p;throw new Error('Pembayaran sudah dibalikkan.');}
  const invoice=await db.invoices.get(p.invoiceId);
  const cash=await db.cashTransactions.where('idempotencyKey').equals('cash-'+p.idempotencyKey).first();
  if(!invoice||invoice.paidAmountIdr<p.amountIdr||!cash||cash.invoiceId!==invoice.id||cash.amountIdr!==p.amountIdr||cash.type!=='PEMASUKAN'||cash.reversalTransactionId||cash.approvalStatus!=='DISETUJUI')throw new Error('Referensi pembayaran atau saldo historis belum konsisten. Perlu verifikasi.');
  const reversal=await createCashReversalInTx(cash,note,actor),stamp=new Date().toISOString(),newPaid=invoice.paidAmountIdr-p.amountIdr;
  await db.invoices.update(invoice.id,{paidAmountIdr:newPaid,updatedAt:stamp});
  await applyInvoicePaymentStatus(invoice,newPaid,stamp);
  const next={...p,reversedAt:stamp,reversalCashId:reversal.id,reversalReason:note};
  await db.payments.put(next);await writeAuditLog(actor,'REVERSE_CUSTOMER_PAYMENT','payments',p.id,'Pembalikan pembayaran '+p.paymentCode+'.');return next;
 });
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
    invoiceNumber: invoiceNumberFor(input.orderDate, (await db.invoices.toArray()).map((i) => i.invoiceNumber)),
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
  return db.transaction('rw',[db.harvestRecords,db.supplierReceipts,db.packingBatches,db.auditLogs],async()=>{
    const ref:PackingRef={harvestRecordId:input.harvestRecordId,supplierReceiptId:input.supplierReceiptId};
    const source=await packingSource(ref);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(input.packingDate)||!Number.isFinite(Date.parse(input.packingDate))||new Date(input.packingDate).toISOString().slice(0,10)!==input.packingDate||input.packingDate<source.date||input.packingDate>getJakartaToday())throw new Error('Tanggal pengemasan tidak valid.');
    const {packSizeGrams,packCount,lossWeightGrams}=input,packedWeightGrams=packSizeGrams*packCount;
    if(![packSizeGrams,packCount,lossWeightGrams,packedWeightGrams].every(Number.isSafeInteger)||packSizeGrams<=0||packCount<=0||lossWeightGrams<0)throw new Error('Ukuran, jumlah kemasan, dan susut harus berupa bilangan bulat yang valid.');
    const prior=await packingSiblings(ref);
    const availableInputGrams=source.grams-prior.reduce((sum,r)=>sum+r.packedWeightGrams+r.lossWeightGrams,0);
    const remainingWeightGrams=availableInputGrams-packedWeightGrams-lossWeightGrams;
    if(!Number.isSafeInteger(remainingWeightGrams)||remainingWeightGrams<0)throw new Error('Berat kemasan melebihi sisa '+source.label+'.');
    const batch:PackingBatch={...input,cropVarietyId:source.cropVarietyId,availableInputGrams,packedWeightGrams,remainingWeightGrams,responsibleId:actor.id,id:generateId(),packingCode:generateCode('KMS',await db.packingBatches.count()+1,input.packingDate),createdAt:new Date(Math.max(Date.now(),...prior.map(p=>(Date.parse(p.createdAt)||0)+1))).toISOString()};
    await db.packingBatches.add(batch);
    await writeAuditLog(actor,'CREATE_PACKING_BATCH','packing_batches',batch.id,`Membuat batch pengemasan ${batch.packingCode} (${batch.packCount} kemasan × ${batch.packSizeGrams} g).`);
    return batch;
  });
}

export async function createNurseryBatchTx(
  input: Omit<NurseryBatch, 'id' | 'batchCode' | 'createdAt' | 'updatedAt'>,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>
): Promise<NurseryBatch> {
  if (input.successfulSeedlings!=null && input.seedsSown!=null && input.successfulSeedlings > input.seedsSown) {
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

/** New command name prevents an old cloud API from silently stripping V2 fields. */
export async function createMonitoringLogV2Tx(
  input: MonitoringV2Input,
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role'>,
  isOffline = false
): Promise<MonitoringLog> {
  const { requestId, recordedAt, ...v } = monitoringV2Schema.parse(input);
  const stamp = new Date(), taken = recordedAt && Date.parse(recordedAt) <= stamp.getTime() + 300000 ? new Date(recordedAt) : stamp;
  return db.transaction('rw', db.areas, db.monitoringLogs, db.auditLogs, async () => {
    const sent = requestId ? await db.monitoringLogs.get(requestId) : undefined;
    if (sent) {
      if (sent.employeeId !== actor.id || sent.areaId !== v.areaId) throw new Error('Nomor catatan sudah dipakai.');
      return sent;
    }
    const area = await db.areas.get(v.areaId);
    if (!area || area.isArchived || area.verificationStatus === 'provisional') {
      throw new Error('Area tidak tersedia atau posisi meja perlu diverifikasi.');
    }
    if (await db.monitoringLogs.where('[areaId+inspectionDate+shift]').equals([v.areaId, v.inspectionDate, v.shift]).first()) {
      throw new Error(`Monitoring untuk area ini pada tanggal ${v.inspectionDate} shift ${v.shift} sudah tercatat.`);
    }
    const log: MonitoringLog = {
      ...v, measurementVersion: 2, employeeId: actor.id,
      inspectionTime: v.inspectionDate === getJakartaToday(taken) ? getJakartaTime(taken) : '',
      ph: null, ppm: null, ec: null, waterTempC: v.waterTempC ?? null, ambientTempC: null, humidityPct: null, waterLevel: null,
      id: requestId ?? generateId(), syncStatus: isOffline ? 'PENDING_SYNC' : 'LOCAL_SAVED',
      createdAt: stamp.toISOString(), updatedAt: stamp.toISOString(),
    };
    await db.monitoringLogs.add(log);
    await writeAuditLog(actor, 'CREATE_MONITORING_LOG_V2', 'monitoring_logs', log.id,
      `Mencatat hasil monitoring sebelum dan sesudah shift ${log.shift} tanggal ${log.inspectionDate}.`);
    return log;
  });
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
  const deadline = task.dueTime ? formatJakartaTimestamp(task.dueDate+'T'+task.dueTime+':00+07:00') : task.dueDate;
  await db.notifications.add({id:'task-'+task.id,type:'TASK_ASSIGNED',category:'SYSTEM',targetUserId:task.assignedToId,senderId:actor.id,senderName:actor.fullName,title:'Tugas baru: '+task.title,message:'Tenggat '+deadline,linkPath:'/tugas',isRead:false,readByUserIds:[],dedupKey:'task-'+task.id,taskId:task.id,createdAt:nowIso});
  if (task.reminderAt) await db.notifications.add({id:'task-reminder-'+task.id,type:'TASK_ASSIGNED',category:'SYSTEM',targetUserId:task.assignedToId,senderId:actor.id,senderName:actor.fullName,title:'Pengingat: '+task.title,message:'Tenggat '+deadline,linkPath:'/tugas',isRead:false,readByUserIds:[],dedupKey:'task-reminder-'+task.id,taskId:task.id,scheduledAt:task.reminderAt,createdAt:nowIso});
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
    scheduledAt?: string;
  },
  actor: Pick<StaffProfile, 'id' | 'fullName' | 'role' | 'permissionOverrides' | 'financeDelegated'>
): Promise<void> {
  assertPermission(actor,'notifications.create');
  if (input.scheduledAt && (!Number.isFinite(Date.parse(input.scheduledAt)) || Date.parse(input.scheduledAt) <= Date.now())) throw new Error('Waktu kirim harus setelah waktu sekarang.');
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
    scheduledAt: input.scheduledAt,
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
    `Menyiapkan arahan "${cleanTitle}" ke ${targetLabel} (prioritas ${input.priority}).`
  );
}

/** V2: real tray count only, no germination or transplant count invented. */
export async function createNurseryBatchV2Tx(input: NurseryV2Input, actor: StaffProfile): Promise<NurseryBatch> {
  if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,'nursery.manage',!!actor.financeDelegated,actor.permissionOverrides))throw new Error('Akses ditolak.');
  const v=nurseryV2Schema.parse(input);
  return db.transaction('rw',[db.nurseryBatches,db.areas,db.crops,db.auditLogs],async()=>{
    const previous=await db.nurseryBatches.get(v.requestId);
    if(previous){
      if(previous.recordingVersion===2&&previous.responsibleId===actor.id&&previous.sowingDate===v.sowingDate&&previous.cropVarietyId===v.cropVarietyId&&previous.nurseryAreaId===v.nurseryAreaId&&previous.trayCount===v.trayCount&&(previous.seedLot??'')===v.seedLot&&(previous.notes??'')===v.notes)return previous;
      throw new Error('Identitas pengiriman sudah digunakan.');
    }
    const crop=await db.crops.get(v.cropVarietyId),area=await db.areas.get(v.nurseryAreaId);
    if(!crop?.isActive||!area||area.isArchived||area.areaFunction!=='nursery'||area.verificationStatus==='provisional')throw new Error('Pilih komoditas aktif dan meja semai yang valid.');
    const stamp=new Date().toISOString();
    const batch:NurseryBatch={id:v.requestId,batchCode:await freshCode('SEM',v.requestId,v.sowingDate),recordingVersion:2,sowingDate:v.sowingDate,
      cropVarietyId:crop.id,nurseryAreaId:area.id,trayCount:v.trayCount,seedLot:v.seedLot||undefined,notes:v.notes||undefined,
      seedsSown:null,successfulSeedlings:null,failedSeedlings:null,transplantedSeedlings:null,rejectedSeedlings:null,
      expectedTransplantDate:crop.verificationStatus==='verified'&&crop.nurseryDays!=null&&crop.nurseryDays>0?addCalendarDays(v.sowingDate,crop.nurseryDays):null,
      responsibleId:actor.id,createdAt:stamp,updatedAt:stamp};
    await db.nurseryBatches.add(batch);
    await writeAuditLog(actor,'CREATE_NURSERY_V2','nursery_batches',batch.id,'Catat '+v.trayCount+' baki di '+area.code+'.');
    return batch;
  });
}

/** V2: exact integer gram and explicit stock target; one transaction + stable retry ID. */
export async function recordHarvestV2Tx(input:HarvestV2Input,actor:StaffProfile):Promise<HarvestRecord>{
  if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,'harvest.record',!!actor.financeDelegated,actor.permissionOverrides))throw new Error('Akses ditolak.');
  const v=harvestV2Schema.parse(input);
  return db.transaction('rw',[db.harvestRecords,db.plantingCycles,db.areas,db.inventoryItems,db.inventoryMovements,db.auditLogs,db.settings],async()=>{
    const prior=await db.harvestRecords.get(v.requestId);
    if(prior){
      if(prior.recordingVersion===2&&prior.responsibleId===actor.id&&prior.plantingCycleId===v.plantingCycleId&&prior.harvestDate===v.harvestDate&&(prior.initialInventoryItemId!==undefined?prior.initialInventoryItemId:prior.inventoryItemId)===v.inventoryItemId&&prior.cycleClosed===v.closeCycle&&prior.notes===(v.notes||undefined)&&harvestGrades.every(k=>prior.gradeWeights?.[k]===v.gradeWeights[k]))return prior;
      throw new Error('Identitas pengiriman sudah digunakan.');
    }
    const cycle=await db.plantingCycles.get(v.plantingCycleId);
    if(!cycle||cycle.isArchived||['SELESAI','GAGAL'].includes(cycle.status))throw new Error('Siklus tanam sudah ditutup atau tidak ditemukan.');
    if((cycle.transplantDate??cycle.sowingDate)&&v.harvestDate<(cycle.transplantDate??cycle.sowingDate)!)throw new Error('Tanggal panen lebih awal dari siklus tanam.');
    const area=await db.areas.get(cycle.areaId);
    if(!area||area.isArchived)throw new Error('Area panen tidak valid.');
    const disposition=gradeDisposition((await db.settings.toCollection().first())?.harvestGradeDisposition);
    const totals=calculateGradeMass(v.gradeWeights,disposition);
    const item=v.inventoryItemId?await db.inventoryItems.get(v.inventoryItemId):undefined;
    if(v.inventoryItemId&&(!item?.isActive||item.category!=='HASIL_PANEN'||!['kg','gram'].includes(item.unit)||totals.saleableWeightGrams===0))throw new Error('Pilih stok hasil panen aktif dengan satuan kg/gram dan berat layak jual.');
    if(v.closeCycle&&area.occupiedHoles<cycle.occupiedHoles)throw new Error('Okupansi area tidak konsisten; verifikasi sebelum menutup siklus.');
    const now=new Date(),stamp=now.toISOString();
    const deleted=await db.auditLogs.filter(a=>a.action==='REMOVE_PNN').toArray();
    if(deleted.some(a=>a.entityId===v.requestId))throw Error('Panen ini sudah dibatalkan. Gunakan formulir baru.');
    const used=new Set([...(await db.harvestRecords.toArray()).map(h=>h.harvestCode),...deleted.map(a=>a.summary.split(' ')[0])]);
    let n=used.size+1;while(used.has(generateCode('PNN',n,v.harvestDate)))n++;
    const record:HarvestRecord={id:v.requestId,harvestCode:generateCode('PNN',n,v.harvestDate),recordingVersion:2,
      plantingCycleId:cycle.id,harvestDate:v.harvestDate,harvestTime:v.harvestDate===getJakartaToday(now)?getJakartaTime(now):'',
      cropVarietyId:cycle.cropVarietyId,areaId:area.id,harvestedPlants:null,qualityGrade:null,gradeWeights:v.gradeWeights,gradeDisposition:disposition,
      ...totals,inventoryItemId:v.inventoryItemId,initialInventoryItemId:v.inventoryItemId,inventoryPostedAt:item?stamp:undefined,cycleClosed:v.closeCycle,inventoryPosted:!!item,notes:v.notes||undefined,responsibleId:actor.id,createdAt:stamp};
    await db.harvestRecords.add(record);
    if(item){
      const qty=item.unit==='gram'?totals.saleableWeightGrams:totals.saleableWeightGrams/1000;
      const rawGrams=item.currentStock*(item.unit==='gram'?1:1000),stockGrams=Math.round(rawGrams);
      if(!Number.isSafeInteger(stockGrams)||stockGrams<0||Math.abs(rawGrams-stockGrams)>0.000001||!Number.isSafeInteger(stockGrams+totals.saleableWeightGrams))throw new Error('Saldo stok tidak konsisten.');
      await db.inventoryMovements.add({id:generateId(),itemId:item.id,movementDate:record.harvestDate,type:'HARVEST_RECEIPT',quantity:qty,direction:'IN',referenceType:'harvest_records',referenceId:record.id,idempotencyKey:'harvest-receipt-'+record.id,actorId:actor.id,notes:'Penerimaan '+record.harvestCode,createdAt:stamp});
      await db.inventoryItems.update(item.id,{currentStock:(stockGrams+totals.saleableWeightGrams)/(item.unit==='gram'?1:1000),updatedAt:stamp});
    }
    if(v.closeCycle){
      const occupiedHoles=area.occupiedHoles-cycle.occupiedHoles;
      await db.plantingCycles.update(cycle.id,{status:'SELESAI',updatedAt:stamp});
      await db.areas.update(area.id,{occupiedHoles,operationalStatus:occupiedHoles===0?'empty':area.operationalStatus,updatedAt:stamp});
    }
    await writeAuditLog(actor,'RECORD_HARVEST_V2','harvest_records',record.id,record.harvestCode+': '+totals.grossWeightGrams+' g bruto; '+(item?'stok diposting':'stok belum diposting')+'.');
    return record;
  });
}

export async function setHarvestGradeDispositionTx(input:GradeDisposition,actor:StaffProfile) {
  if(!actor.isActive||actor.role!=='OWNER'||actor.mustChangePassword)throw new Error('Hanya Owner dapat mengatur kategori hasil panen.');
  const v=gradeDispositionSchema.parse(input);
  await db.transaction('rw',[db.settings,db.auditLogs],async()=>{
    const settings=await db.settings.toCollection().first();
    if(!settings)throw new Error('Pengaturan belum tersedia.');
    await db.settings.update(settings.id,{harvestGradeDisposition:v,updatedAt:new Date().toISOString()});
    await writeAuditLog(actor,'SET_HARVEST_GRADES','settings',settings.id,'Ubah klasifikasi grade untuk catatan baru.');
  });
}

function requireActivePermission(actor:StaffProfile,permission:Parameters<typeof hasPermission>[1]){
  if(!actor.isActive||actor.mustChangePassword||!hasPermission(actor.role,permission,!!actor.financeDelegated,actor.permissionOverrides))throw new Error('Akses ditolak.');
}

/** Actual nursery census. Keep any original historical records intact and require current revision. */
export async function updateNurseryCensusTx(input:NurseryCensusInput,actor:StaffProfile):Promise<NurseryBatch>{
  requireActivePermission(actor,'nursery.manage');
  const v=nurseryCensusSchema.parse(input);
  return db.transaction('rw',[db.nurseryBatches,db.plantingCycles,db.auditLogs],async()=>{
    const batch=await db.nurseryBatches.get(v.batchId);
    if(!batch)throw new Error('Batch semai tidak ditemukan.');
    const measured={seedsSown:v.seedsSown,successfulSeedlings:v.successfulSeedlings,failedSeedlings:v.failedSeedlings,transplantedSeedlings:v.transplantedSeedlings,rejectedSeedlings:v.rejectedSeedlings};
    if(Object.entries(measured).every(([key,value])=>batch[key as keyof typeof measured]===value))return batch;
    if(batch.updatedAt!==v.expectedUpdatedAt)throw new Error('Batch berubah. Buka ulang formulir sebelum menyimpan.');
    const linked=await db.plantingCycles.filter(c=>c.nurseryBatchId===batch.id).toArray();
    if(linked.some(c=>c.transplantedPlants==null))throw new Error('Alokasi historis belum lengkap; perlu verifikasi manual.');
    const linkedCount=linked.reduce((sum,c)=>sum+(c.transplantedPlants??0),0);
    if(v.transplantedSeedlings<linkedCount)throw new Error('Jumlah pindah tidak boleh kurang dari alokasi yang sudah tercatat.');
    const updated={...batch,...measured,updatedAt:new Date().toISOString()};
    await db.nurseryBatches.put(updated);
    await writeAuditLog(actor,'UPDATE_NURSERY_CENSUS','nursery_batches',batch.id,'Sensus bibit aktual; sebelum '+JSON.stringify({seedsSown:batch.seedsSown,successfulSeedlings:batch.successfulSeedlings,failedSeedlings:batch.failedSeedlings,transplantedSeedlings:batch.transplantedSeedlings,rejectedSeedlings:batch.rejectedSeedlings})+'; sesudah '+JSON.stringify(measured));
    return updated;
  });
}

/** Record actual transplant into a verified production table, with optional measured population. */
export async function createPlantingV2Tx(input:PlantingV2Input,actor:StaffProfile):Promise<PlantingCycle>{
  return savePlanting(input,actor);
}
async function savePlanting(input:PlantingV2Input,actor:StaffProfile,edit?:RowRevision):Promise<PlantingCycle>{
  requireActivePermission(actor,'planting.manage');
  const v=plantingV2Schema.parse(input);
  return db.transaction('rw',cultivationTables(),async()=>{
    const prior=await db.plantingCycles.get(v.requestId);
    if(prior&&!edit){
      if(prior.recordingVersion===2&&prior.recordedById===actor.id&&prior.cropVarietyId===v.cropVarietyId&&prior.areaId===v.areaId&&(prior.sowingDate===v.sowingDate||(v.nurseryBatchId!==null&&v.sowingDate===null))&&prior.transplantDate===v.transplantDate&&prior.occupiedHoles===v.occupiedHoles&&prior.transplantedPlants===v.transplantedPlants&&prior.responsibleId===v.responsibleId&&(prior.nurseryBatchId??null)===v.nurseryBatchId&&(prior.notes??'')===v.notes)return prior;
      throw new Error('Identitas pengiriman sudah digunakan.');
    }
    if(v.nurseryBatchId&&v.sourceUpdatedAt&&(await db.nurseryBatches.get(v.nurseryBatchId))?.updatedAt!==v.sourceUpdatedAt)throw Error('Batch semai berubah. Pilih ulang sumber bibit.');
    const old=edit?await releasePlanting(v.requestId,edit.expectedUpdatedAt,actor):null;
    const [crop,area,pic]=await Promise.all([db.crops.get(v.cropVarietyId),db.areas.get(v.areaId),db.staff.get(v.responsibleId)]);
    if(!crop?.isActive||!pic?.isActive)throw new Error('Komoditas atau penanggung jawab tidak aktif.');
    if(!area||area.isArchived||area.areaFunction!=='production'||area.verificationStatus!=='verified'||!Number.isSafeInteger(area.capacityHoles)||area.capacityHoles==null||area.capacityHoles<=0||!Number.isSafeInteger(area.occupiedHoles)||area.occupiedHoles<0)throw new Error('Verifikasi kapasitas meja produksi sebelum mencatat pindah tanam.');
    if(area.occupiedHoles+v.occupiedHoles>area.capacityHoles)throw new Error('Lubang tanam melebihi kapasitas tersisa.');
    if(crop.verificationStatus==='verified'&&Number.isSafeInteger(crop.plantsPerHole)&&crop.plantsPerHole>0&&v.transplantedPlants!==null&&v.transplantedPlants>v.occupiedHoles*crop.plantsPerHole)throw new Error('Jumlah tanaman melebihi parameter tanaman per lubang terverifikasi.');
    const batch=v.nurseryBatchId?await db.nurseryBatches.get(v.nurseryBatchId):undefined;
    if(v.nurseryBatchId){
      requireActivePermission(actor,'nursery.manage');
      if(!batch||batch.cropVarietyId!==crop.id||batch.sowingDate>v.transplantDate||(v.sowingDate!==null&&v.sowingDate!==batch.sowingDate))throw new Error('Batch semai, komoditas, atau tanggal tidak cocok.');
      const available=batch.successfulSeedlings==null||batch.transplantedSeedlings==null||batch.rejectedSeedlings==null?null:batch.successfulSeedlings-batch.transplantedSeedlings-batch.rejectedSeedlings;
      if((available==null&&(!v.sourceUpdatedAt||batch.successfulSeedlings!=null))||v.transplantedPlants==null||(available!==null&&v.transplantedPlants>available))throw new Error('Sensus bibit belum lengkap atau jumlah bibit tersisa tidak mencukupi.');
    }
    const sowingDate=batch?.sowingDate??v.sowingDate;
    const verified=crop.verificationStatus==='verified';
    const baseline=old&&old.cropVarietyId===crop.id?old:null;
    const params=baseline?{
      harvestAgeBasis:baseline.harvestAgeBasis,harvestDays:baseline.harvestDays,survivalPct:baseline.survivalPctSnapshot,
      targetWeightGrams:baseline.targetWeightGrams,lossPct:baseline.lossPctSnapshot
    }:{harvestAgeBasis:crop.harvestAgeBasis,harvestDays:verified?crop.harvestDays:null,survivalPct:verified?crop.expectedSurvivalPct:null,
      targetWeightGrams:verified?crop.targetWeightGrams:null,lossPct:verified?crop.expectedLossPct:null};
    const forecast=calculateHarvestForecast({...params,sowingDate,transplantDate:v.transplantDate,transplantedPlants:v.transplantedPlants});
    const stamp=old?nextStamp(old.updatedAt):new Date().toISOString();
    const cycle:PlantingCycle={id:v.requestId,recordingVersion:2,recordedById:old?.recordedById??actor.id,batchCode:old?.batchCode??await freshCode('TNM',v.requestId,v.transplantDate),sowingDate,transplantDate:v.transplantDate,
      cropVarietyId:crop.id,cropNameSnapshot:crop.cropName,varietyNameSnapshot:crop.varietyName,areaId:area.id,nurseryBatchId:batch?.id,occupiedHoles:v.occupiedHoles,
      seedsSown:null,successfulSeedlings:null,transplantedPlants:v.transplantedPlants,confirmedMortality:0,targetWeightGrams:params.targetWeightGrams,harvestDays:params.harvestDays,harvestAgeBasis:params.harvestAgeBasis,survivalPctSnapshot:params.survivalPct,lossPctSnapshot:params.lossPct,harvestMethod:baseline?.harvestMethod??crop.harvestMethod,
      originalEstimatedHarvestDate:forecast.estimatedHarvestDate,originalEstimatedGrossGrams:forecast.estimatedGrossGrams==null?null:Math.round(forecast.estimatedGrossGrams),originalEstimatedNetGrams:forecast.estimatedNetGrams==null?null:Math.round(forecast.estimatedNetGrams),forecastComplete:forecast.isComplete,responsibleId:v.responsibleId,status:'PINDAH_TANAM',notes:v.notes||undefined,isArchived:false,createdAt:old?.createdAt??stamp,updatedAt:stamp};
    if(old){
      await db.plantingCycles.put(cycle);
      await writeAuditLog(actor,'EDIT_TNM','planting_cycles',cycle.id,edit!.reason+' '+JSON.stringify({before:old,after:cycle}));
    }else await db.plantingCycles.add(cycle);
    await db.areas.update(area.id,{occupiedHoles:area.occupiedHoles+v.occupiedHoles,operationalStatus:'growing',updatedAt:stamp});
    if(batch&&v.transplantedPlants!==null)await db.nurseryBatches.update(batch.id,{transplantedSeedlings:(batch.transplantedSeedlings??0)+v.transplantedPlants,actualTransplantDate:batch.actualTransplantDate&&batch.actualTransplantDate>v.transplantDate?batch.actualTransplantDate:v.transplantDate,updatedAt:nextStamp(batch.updatedAt)});
    if(!old)await writeAuditLog(actor,'CREATE_PLANTING_V2','planting_cycles',cycle.id,'Pindah tanam '+v.occupiedHoles+' lubang; populasi '+(v.transplantedPlants??'belum diukur')+' di '+area.code+'.');
    return cycle;
  });
}

/** Reconcile V2 harvest not initially posted; never infer a SKU from crop name. */
export async function postPendingHarvestStockTx(input:HarvestStockPostingInput,actor:StaffProfile):Promise<HarvestRecord>{
  requireActivePermission(actor,'inventory.manage');
  const v=harvestStockPostingSchema.parse(input);
  return db.transaction('rw',[db.harvestRecords,db.inventoryItems,db.inventoryMovements,db.auditLogs],async()=>{
    const h=await db.harvestRecords.get(v.harvestId);
    if(!h||h.recordingVersion!==2||!Number.isSafeInteger(h.saleableWeightGrams)||h.saleableWeightGrams<=0)throw new Error('Hanya panen V2 dengan berat layak jual dapat diposting.');
    const idem='harvest-receipt-'+h.id,existing=await db.inventoryMovements.where('idempotencyKey').equals(idem).first();
    if(h.inventoryPosted){
      if(h.inventoryItemId===v.inventoryItemId&&existing?.itemId===v.inventoryItemId)return h;
      throw new Error('Panen sudah diposting ke stok lain atau perlu verifikasi buku besar.');
    }
    if(existing)throw new Error('Mutasi stok sudah ada tetapi status belum konsisten; perlu verifikasi.');
    const item=await db.inventoryItems.get(v.inventoryItemId);
    if(!item?.isActive||item.category!=='HASIL_PANEN'||!['kg','gram'].includes(item.unit))throw new Error('Pilih item hasil panen aktif dengan satuan gram atau kg.');
    const factor=item.unit==='gram'?1:1000, raw=item.currentStock*factor,oldGrams=Math.round(raw);
    if(!Number.isSafeInteger(oldGrams)||oldGrams<0||Math.abs(raw-oldGrams)>0.000001||!Number.isSafeInteger(oldGrams+h.saleableWeightGrams))throw new Error('Saldo stok tidak konsisten.');
    const stamp=new Date().toISOString();
    await db.inventoryMovements.add({id:generateId(),itemId:item.id,movementDate:getJakartaToday(),type:'HARVEST_RECEIPT',quantity:h.saleableWeightGrams/factor,direction:'IN',referenceType:'harvest_records',referenceId:h.id,idempotencyKey:idem,actorId:actor.id,notes:'Rekonsiliasi panen '+h.harvestCode+' tanggal '+h.harvestDate,createdAt:stamp});
    await db.inventoryItems.update(item.id,{currentStock:(oldGrams+h.saleableWeightGrams)/factor,updatedAt:stamp});
    const updated={...h,initialInventoryItemId:h.initialInventoryItemId===undefined?h.inventoryItemId??null:h.initialInventoryItemId,inventoryItemId:item.id,inventoryPosted:true,inventoryPostedAt:stamp,updatedAt:nextStamp(h.updatedAt??h.createdAt)};
    await db.harvestRecords.put(updated);
    await writeAuditLog(actor,'POST_PENDING_HARVEST','harvest_records',h.id,'Posting '+h.saleableWeightGrams+' g ke '+item.name+'.');
    return updated;
  });
}

import { mayEditOperational } from '@/domain/operationalRows';
import { rowRevision, nurseryEditSchema, plantingEditSchema, removeProductionSchema, type NurseryEdit, type PlantingEdit, type RemoveProduction, type RowRevision } from '@/domain/productionV2';

function nextStamp(previous:string){
 const time=Date.parse(previous);
 return new Date(Math.max(Date.now(),Number.isFinite(time)?time+1:0)).toISOString();
}
async function freshCode(prefix:'SEM'|'TNM',id:string,date:string){
 const rows=prefix==='SEM'?await db.nurseryBatches.toArray():await db.plantingCycles.toArray();
 const deleted=await db.auditLogs.filter(a=>a.action==='REMOVE_'+prefix).toArray();
 if(deleted.some(a=>a.entityId===id))throw Error('Catatan ini sudah dihapus. Gunakan formulir baru.');
 const used=new Set([...rows.map(r=>r.batchCode),...deleted.map(a=>a.summary.split(' ')[0])]);
 let n=rows.length+deleted.length+1;
 while(used.has(generateCode(prefix,n,date)))n++;
 return generateCode(prefix,n,date);
}
async function checkedNursery(id:string,stamp:string,actor:StaffProfile){
 const row=await db.nurseryBatches.get(id);
 if(!row||!mayEditOperational(actor,{kind:'nursery',row}))throw Error('Batch tidak ditemukan atau akses ditolak.');
 if(row.updatedAt!==stamp)throw Error('Batch berubah. Buka ulang catatan.');
 return row;
}
async function linkedNursery(row:NurseryBatch){
 return !!(row.transplantedSeedlings||row.actualTransplantDate||await db.plantingCycles.filter(x=>x.nurseryBatchId===row.id).count());
}
export async function editNurseryTx(input:NurseryEdit,actor:StaffProfile){
 const v=nurseryEditSchema.parse(input),f=v.fields;
 return db.transaction('rw',[db.nurseryBatches,db.plantingCycles,db.crops,db.areas,db.staff,db.auditLogs],async()=>{
  const old=await checkedNursery(f.requestId,v.expectedUpdatedAt,actor);
  const crop=await db.crops.get(f.cropVarietyId),area=await db.areas.get(f.nurseryAreaId);
  if(!crop?.isActive||!area||area.isArchived||area.areaFunction!=='nursery'||area.verificationStatus==='provisional'||!(await db.staff.get(v.responsibleId))?.isActive)throw Error('Periksa komoditas, meja semai dan penanggung jawab.');
  const changed=old.sowingDate!==f.sowingDate||old.cropVarietyId!==f.cropVarietyId;
  if(changed&&await linkedNursery(old))throw Error('Koreksi hubungan pindah tanam dahulu agar tanggal dan komoditas tetap cocok.');
  const row:NurseryBatch={...old,sowingDate:f.sowingDate,cropVarietyId:crop.id,nurseryAreaId:area.id,seedLot:f.seedLot||undefined,trayCount:f.trayCount,notes:f.notes||undefined,responsibleId:v.responsibleId,
    expectedTransplantDate:changed?(crop.verificationStatus==='verified'&&crop.nurseryDays&&crop.nurseryDays>0?addCalendarDays(f.sowingDate,crop.nurseryDays):null):old.expectedTransplantDate,updatedAt:nextStamp(old.updatedAt)};
  await db.nurseryBatches.put(row);
  await writeAuditLog(actor,'EDIT_SEM','nursery_batches',old.id,v.reason+' '+JSON.stringify({before:old,after:row}));
  return row;
 });
}
async function releasePlanting(id:string,stamp:string,actor:StaffProfile){
 const row=await db.plantingCycles.get(id);
 if(!row||!mayEditOperational(actor,{kind:'planting',row}))throw Error('Siklus tidak ditemukan atau akses ditolak.');
 if(row.updatedAt!==stamp)throw Error('Siklus berubah. Buka ulang catatan.');
 if(row.trainingSales?.length||row.recordingVersion!==2||row.isArchived||row.status!=='PINDAH_TANAM'||row.confirmedMortality||
    await db.harvestRecords.filter(h=>h.plantingCycleId===id).count()||
    await db.tasks.filter(t=>t.plantingCycleId===id).count()||
    await db.incidents.filter(t=>t.plantingCycleId===id).count())
    throw Error('Siklus sudah diproses atau terhubung ke panen, tugas, atau temuan. Koreksi catatan terkait terlebih dahulu.');
 const area=await db.areas.get(row.areaId);
 if(!area||!Number.isSafeInteger(area.occupiedHoles)||area.occupiedHoles<row.occupiedHoles)throw Error('Periksa saldo lubang pada meja asal.');
 const left=area.occupiedHoles-row.occupiedHoles;
 await db.areas.update(area.id,{occupiedHoles:left,operationalStatus:!left&&area.operationalStatus==='growing'?'empty':area.operationalStatus,updatedAt:nextStamp(area.updatedAt)});
 if(row.nurseryBatchId){
  requireActivePermission(actor,'nursery.manage');
  const batch=await db.nurseryBatches.get(row.nurseryBatchId);
  if(!batch||row.transplantedPlants==null||batch.transplantedSeedlings==null||batch.transplantedSeedlings<row.transplantedPlants)throw Error('Periksa alokasi bibit asal.');
  const rest=await db.plantingCycles.filter(x=>x.id!==id&&x.nurseryBatchId===batch.id).toArray();
  const transferred=batch.transplantedSeedlings-row.transplantedPlants;
  if(transferred<rest.reduce((n,x)=>n+(x.transplantedPlants??0),0))throw Error('Jumlah bibit terhubung tidak konsisten.');
  const latest=rest.map(x=>x.transplantDate??'').sort().pop();
  await db.nurseryBatches.put({...batch,transplantedSeedlings:transferred,actualTransplantDate:latest||undefined,updatedAt:nextStamp(batch.updatedAt)});
 }
 return row;
}
const cultivationTables=()=>[db.plantingCycles,db.areas,db.crops,db.staff,db.nurseryBatches,db.auditLogs,db.harvestRecords,db.tasks,db.incidents];
export async function removeProductionTx(input:RemoveProduction,actor:StaffProfile){
 const v=removeProductionSchema.parse(input);
 return db.transaction('rw',cultivationTables(),async()=>{
  if(v.kind==='nursery'){
   const row=await checkedNursery(v.id,v.expectedUpdatedAt,actor);
   if(await linkedNursery(row))throw Error('Batch sudah dipakai. Koreksi pindah tanam terlebih dahulu.');
   await db.nurseryBatches.delete(v.id);
   await writeAuditLog(actor,'REMOVE_SEM','nursery_batches',v.id,row.batchCode+' '+v.reason+' '+JSON.stringify(row));
  }else{
   const row=await releasePlanting(v.id,v.expectedUpdatedAt,actor);
   await db.plantingCycles.delete(v.id);
   await writeAuditLog(actor,'REMOVE_TNM','planting_cycles',v.id,row.batchCode+' '+v.reason+' '+JSON.stringify(row));
  }
  return true;
 });
}
export async function editPlantingTx(input:PlantingEdit,actor:StaffProfile){
 const v=plantingEditSchema.parse(input);
 return savePlanting(v.fields,actor,rowRevision.parse({expectedUpdatedAt:v.expectedUpdatedAt,reason:v.reason}));
}

import {harvestEditSchema,harvestRemoveSchema,type HarvestEdit,type HarvestRemove} from '@/domain/productionV2';
const harvestRevisionTables=()=>[db.harvestRecords,db.plantingCycles,db.areas,db.inventoryItems,db.inventoryMovements,db.packingBatches,db.auditLogs,db.staff];
async function checkedHarvest(id:string,expected:string,actor:StaffProfile){
 const h=await db.harvestRecords.get(id);
 if(!h||!mayEditOperational(actor,{kind:'harvest',row:h}))throw Error('Panen tidak ditemukan atau akses ditolak.');
 if(h.recordingVersion!==2||!h.gradeWeights||!h.gradeDisposition)throw Error('Catatan lama memerlukan rekonsiliasi grade sebelum dikoreksi.');
 if((h.updatedAt??h.createdAt)!==expected)throw Error('Panen berubah. Buka ulang editor.');
 return h;
}
/** Append only: reconcile against receipt and earlier corrections before changing stock. */
async function reviseHarvestStock(h:HarvestRecord,newGrams:number,stamp:string,reason:string,actor:StaffProfile){
 if(!h.inventoryPosted)return;
 const item=h.inventoryItemId?await db.inventoryItems.get(h.inventoryItemId):undefined;
 if(!item||item.category!=='HASIL_PANEN'||!['kg','gram'].includes(item.unit))throw Error('Stok tujuan perlu direkonsiliasi.');
 const factor=item.unit==='kg'?1000:1;
 const moves=await db.inventoryMovements.filter(m=>m.referenceType==='harvest_records'&&m.referenceId===h.id).toArray();
 const receipt=moves.filter(m=>m.type==='HARVEST_RECEIPT'&&m.direction==='IN'&&m.idempotencyKey==='harvest-receipt-'+h.id);
 if(receipt.length!==1||moves.some(m=>m.itemId!==item.id||!Number.isFinite(m.quantity)||m.quantity<=0||(m.type!=='HARVEST_RECEIPT'&&!(m.type==='STOCK_ADJUSTMENT'&&m.idempotencyKey?.startsWith('harvest-correction-'+h.id+'-')))))throw Error('Riwayat mutasi panen tidak konsisten.');
 const posted=moves.reduce((sum,m)=>sum+(m.direction==='IN'?1:-1)*m.quantity*factor,0);
 if(Math.abs(posted-h.saleableWeightGrams)>0.000001)throw Error('Mutasi panen tidak sesuai berat lama.');
 const delta=newGrams-h.saleableWeightGrams,raw=item.currentStock*factor,stock=Math.round(raw);
 if(!Number.isSafeInteger(stock)||stock<0||Math.abs(raw-stock)>0.000001||!Number.isSafeInteger(stock+delta)||stock+delta<0)throw Error('Saldo stok tidak mencukupi atau tidak konsisten. Rekonsiliasi pengiriman/persediaan dahulu.');
 if(!delta)return;
 await db.inventoryMovements.add({id:generateId(),itemId:item.id,movementDate:getJakartaToday(),type:'STOCK_ADJUSTMENT',quantity:Math.abs(delta)/factor,direction:delta>0?'IN':'OUT',referenceType:'harvest_records',referenceId:h.id,idempotencyKey:'harvest-correction-'+h.id+'-'+stamp,actorId:actor.id,notes:'Koreksi '+h.harvestCode+': '+reason,createdAt:stamp});
 await db.inventoryItems.update(item.id,{currentStock:(stock+delta)/factor,updatedAt:stamp});
}
export async function editHarvestTx(input:HarvestEdit,actor:StaffProfile){
 const v=harvestEditSchema.parse(input);
 return db.transaction('rw',harvestRevisionTables(),async()=>{
  const old=await checkedHarvest(v.id,v.expectedUpdatedAt,actor);
  const cycle=await db.plantingCycles.get(old.plantingCycleId);
  if(!cycle||v.harvestDate<(cycle.transplantDate??cycle.sowingDate??''))throw Error('Tanggal panen mendahului siklus atau siklus tidak ditemukan.');
  if(v.responsibleId!==old.responsibleId&&(!['OWNER','MANAGER'].includes(actor.role)||!(await db.staff.get(v.responsibleId))?.isActive))throw Error('Penggantian PIC membutuhkan Owner/Manager dan PIC aktif.');
  const siblings=await db.harvestRecords.where('plantingCycleId').equals(old.plantingCycleId).toArray();
  if(siblings.some(h=>h.id!==old.id&&((old.cycleClosed&&h.harvestDate>v.harvestDate)||(h.cycleClosed&&v.harvestDate>h.harvestDate))))throw Error('Tanggal panen tidak sesuai urutan penutupan siklus.');
  const totals=calculateGradeMass(v.gradeWeights,old.gradeDisposition!);
  const packing=await db.packingBatches.where('harvestRecordId').equals(old.id).count();
  if(packing&&(totals.saleableWeightGrams!==old.saleableWeightGrams||v.harvestDate!==old.harvestDate))throw Error('Panen sudah terkait pengemasan. Rekonsiliasi pengemasan dahulu.');
  const stamp=nextStamp(old.updatedAt??old.createdAt);
  if(totals.saleableWeightGrams!==old.saleableWeightGrams)await reviseHarvestStock(old,totals.saleableWeightGrams,stamp,v.reason,actor);
  const h:HarvestRecord={...old,...totals,harvestDate:v.harvestDate,harvestTime:v.harvestDate===old.harvestDate?old.harvestTime:'',gradeWeights:v.gradeWeights,notes:v.notes||undefined,responsibleId:v.responsibleId,updatedAt:stamp};
  await db.harvestRecords.put(h);
  await writeAuditLog(actor,'EDIT_PNN','harvest_records',old.id,JSON.stringify({reason:v.reason,before:old,after:h}));
  return h;
 });
}
export async function removeHarvestTx(input:HarvestRemove,actor:StaffProfile){
 const v=harvestRemoveSchema.parse(input);
 return db.transaction('rw',harvestRevisionTables(),async()=>{
  const old=await checkedHarvest(v.id,v.expectedUpdatedAt,actor);
  if(await db.packingBatches.where('harvestRecordId').equals(old.id).count())throw Error('Panen sudah terkait pengemasan. Rekonsiliasi dahulu.');
  const stamp=nextStamp(old.updatedAt??old.createdAt);
  if(old.cycleClosed){
   if(!v.reopenCycle)throw Error('Konfirmasi pembukaan kembali siklus tanam.');
   const cycle=await db.plantingCycles.get(old.plantingCycleId),area=await db.areas.get(old.areaId);
   if(!cycle||cycle.isArchived||cycle.status!=='SELESAI'||!area||area.isArchived||area.verificationStatus!=='verified'||area.capacityHoles==null||!Number.isSafeInteger(area.occupiedHoles)||area.occupiedHoles+cycle.occupiedHoles>area.capacityHoles||
     await db.plantingCycles.filter(c=>c.id!==cycle.id&&c.areaId===area.id&&!c.isArchived&&(!['SELESAI','GAGAL'].includes(c.status)||c.createdAt>=old.createdAt)).count()||
     await db.harvestRecords.filter(h=>h.id!==old.id&&h.plantingCycleId===cycle.id&&(h.cycleClosed===true||h.createdAt>=old.createdAt)).count())throw Error('Meja/siklus sudah berubah setelah penutupan. Rekonsiliasi siklus terlebih dahulu.');
   await db.plantingCycles.update(cycle.id,{status:'SIAP_PANEN',updatedAt:stamp});
   await db.areas.update(area.id,{occupiedHoles:area.occupiedHoles+cycle.occupiedHoles,operationalStatus:'growing',updatedAt:stamp});
  }
  await reviseHarvestStock(old,0,stamp,v.reason,actor);
  await db.harvestRecords.delete(old.id);
  await writeAuditLog(actor,'REMOVE_PNN','harvest_records',old.id,old.harvestCode+' '+JSON.stringify({reason:v.reason,before:old,reopened:!!old.cycleClosed}));
  return true;
 });
}

export async function applyInvoicePaymentStatus(invoice:Invoice,paid:number,stamp:string){
 if(invoice.trainingEventId)return;
 if(!invoice.salesOrderIds){
  await db.salesOrders.update(invoice.salesOrderId,{paymentStatus:paid>=invoice.originalAmountIdr-invoice.creditAmountIdr?'LUNAS':paid===0?'BELUM_DIBAYAR':'DIBAYAR_SEBAGIAN',updatedAt:stamp});return;
 }
 const orders=await db.salesOrders.bulkGet(invoice.salesOrderIds);
 if(orders.some(o=>!o||o.groupedInvoiceId!==invoice.id)||orders.reduce((n,o)=>n+(o?.totalIdr??0),0)!==invoice.originalAmountIdr)throw Error('Rincian faktur gabungan tidak konsisten.');
 let remain=paid?paid+invoice.creditAmountIdr:invoice.creditAmountIdr>=invoice.originalAmountIdr?invoice.creditAmountIdr:0;
 for(const o of orders){if(!o)throw Error('Pesanan tidak ditemukan.');const allocation=Math.min(o.totalIdr,remain);remain-=allocation;await db.salesOrders.update(o.id,{paymentStatus:allocation===o.totalIdr?'LUNAS':allocation===0?'BELUM_DIBAYAR':'DIBAYAR_SEBAGIAN',updatedAt:stamp});}
}
