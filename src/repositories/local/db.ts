import Dexie, { type Table } from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import type {
  AgendaEvent, TrainingEvent, AppNotification,
  AppSettings,
  AuditLog,
  CashTransaction,
  CropVariety,
  Customer,
  FarmTask,
  FinancialAccount,
  GrowingArea,
  HarvestRecord,
  Incident,
  IncidentHistory,
  InventoryItem,
  InventoryMovement,
  Invoice,
  MonitoringLog,
  NurseryBatch,
  PackingBatch,
  SupplierReceipt,
  Payment,
  PlantingCycle,
  Purchase,
  SalesOrder,
  StaffProfile,
  Supplier,
  SyncQueueItem,
} from '@/types/entities';

export interface AuthSessionRecord {
  token: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface LoginAttemptRecord {
  username: string;
  failCount: number;
  lockedUntil: string | null;
  lastAttemptAt: string;
}

export interface CounterRecord {
  key: string;
  value: number;
}

export class PagiFarmDB extends Dexie {
  agendaEvents!: Table<AgendaEvent, string>;
  trainingEvents!: Table<TrainingEvent, string>;
  staff!: Table<StaffProfile, string>;
  areas!: Table<GrowingArea, string>;
  crops!: Table<CropVariety, string>;
  nurseryBatches!: Table<NurseryBatch, string>;
  plantingCycles!: Table<PlantingCycle, string>;
  harvestRecords!: Table<HarvestRecord, string>;
  monitoringLogs!: Table<MonitoringLog, string>;
  incidents!: Table<Incident, string>;
  incidentHistory!: Table<IncidentHistory, string>;
  tasks!: Table<FarmTask, string>;
  inventoryItems!: Table<InventoryItem, string>;
  inventoryMovements!: Table<InventoryMovement, string>;
  suppliers!: Table<Supplier, string>;
  purchases!: Table<Purchase, string>;
  packingBatches!: Table<PackingBatch, string>;
  supplierReceipts!: Table<SupplierReceipt, string>;
  customers!: Table<Customer, string>;
  salesOrders!: Table<SalesOrder, string>;
  invoices!: Table<Invoice, string>;
  payments!: Table<Payment, string>;
  financialAccounts!: Table<FinancialAccount, string>;
  cashTransactions!: Table<CashTransaction, string>;
  notifications!: Table<AppNotification, string>;
  auditLogs!: Table<AuditLog, string>;
  settings!: Table<AppSettings, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  authSessions!: Table<AuthSessionRecord, string>;
  loginAttempts!: Table<LoginAttemptRecord, string>;
  counters!: Table<CounterRecord, string>;

  constructor() {
    super(import.meta.env.VITE_DATA_MODE === 'supabase' ? 'PagiFarmOS_Ephemeral' : 'PagiFarmOS_LocalDB', import.meta.env.VITE_DATA_MODE === 'supabase' ? { indexedDB, IDBKeyRange } : undefined);
    this.version(1).stores({
      staff: 'id, email, role, isActive',
      areas: 'id, code, zone, areaFunction, operationalStatus, verificationStatus, isArchived',
      crops: 'id, cropName, varietyName, isActive',
      nurseryBatches: 'id, batchCode, cropVarietyId, sowingDate, nurseryAreaId',
      plantingCycles: 'id, batchCode, areaId, cropVarietyId, status, originalEstimatedHarvestDate, isArchived',
      harvestRecords: 'id, harvestCode, plantingCycleId, areaId, harvestDate',
      monitoringLogs: 'id, inspectionDate, shift, areaId, employeeId, [areaId+inspectionDate+shift]',
      incidents: 'id, incidentCode, areaId, status, riskLevel, category, detectedAt',
      incidentHistory: 'id, incidentId, createdAt',
      tasks: 'id, taskCode, assignedToId, status, dueDate, recurrenceKey',
      inventoryItems: 'id, sku, category, isActive',
      inventoryMovements: 'id, itemId, movementDate, type, idempotencyKey',
      suppliers: 'id, name, isActive',
      purchases: 'id, purchaseCode, supplierId, purchaseDate, idempotencyKey',
      packingBatches: 'id, packingCode, harvestRecordId, packingDate',
      customers: 'id, customerCode, category, isActive',
      salesOrders: 'id, orderCode, customerId, orderDate, orderStatus, paymentStatus',
      invoices: 'id, invoiceNumber, salesOrderId, customerId, dueDate',
      payments: 'id, paymentCode, invoiceId, customerId, paymentDate, idempotencyKey',
      financialAccounts: 'id, name, isActive',
      cashTransactions: 'id, transactionCode, transactionDate, type, category, accountId, approvalStatus, idempotencyKey',
      notifications: 'id, isRead, type, dedupKey',
      auditLogs: 'id, actorId, entityType, createdAt',
      settings: 'id',
      syncQueue: 'id, userId, status, entityType, createdAt',
    });

    this.version(2).stores({
      staff: 'id, username, email, role, isActive',
      authSessions: 'token, userId, expiresAt',
      loginAttempts: 'username, lockedUntil',
      counters: 'key',
    });
    this.version(3).stores({ agendaEvents:'id, date, category, creatorId', trainingEvents:'id, eventDate' });
    this.version(4).stores({ supplierReceipts:'id, receiptCode, supplierId, receivedDate' });
  }
}

export const db = new PagiFarmDB();
