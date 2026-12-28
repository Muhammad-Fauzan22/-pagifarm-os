export type UserRole = 'OWNER' | 'MANAGER' | 'OPERATOR' | 'FINANCE' | 'MARKETING';

export type DataMode = 'demo' | 'supabase';

export type VerificationStatus = 'verified' | 'unverified' | 'provisional';

export type InstallationType = 'NFT' | 'DFT' | 'FLOATING_RAFT' | 'WICK' | 'NURSERY' | 'OTHER';

export type AreaFunction = 'production' | 'nursery' | 'display' | 'support';

export type AreaOperationalStatus =
  | 'empty'
  | 'nursery'
  | 'growing'
  | 'approaching_harvest'
  | 'ready_harvest'
  | 'overdue'
  | 'maintenance'
  | 'unverified';

export type PlantingStatus =
  | 'PENYEMAIAN'
  | 'PEMBIBITAN'
  | 'PINDAH_TANAM'
  | 'MASA_PERTUMBUHAN'
  | 'MENDEKATI_PANEN'
  | 'SIAP_PANEN'
  | 'SELESAI'
  | 'GAGAL';

export type HarvestMethod = 'single' | 'partial' | 'repeated_cutting';

export type HarvestAgeBasis = 'sowing' | 'transplant';

export type ShiftType = 'PAGI' | 'SORE';

export type PumpCondition = 'LANCAR' | 'TERSUMBAT' | 'MATI' | 'LAINNYA';

export type IncidentCategory =
  | 'KUALITAS_AIR_DAN_NUTRISI'
  | 'INSTALASI_HIDROPONIK'
  | 'KONDISI_TANAMAN'
  | 'LINGKUNGAN_KEBUN'
  | 'OPERASIONAL'
  | 'PERALATAN'
  | 'LAINNYA';

export type RiskLevel = 'RENDAH' | 'SEDANG' | 'TINGGI';

export type IncidentStatus =
  | 'BARU_DILAPORKAN'
  | 'DALAM_PEMERIKSAAN'
  | 'DALAM_PENANGANAN'
  | 'MENUNGGU_TINDAK_LANJUT'
  | 'SELESAI';

export type TaskPriority = 'RENDAH' | 'SEDANG' | 'TINGGI';

export type TaskStatus =
  | 'BELUM_DIKERJAKAN'
  | 'SEDANG_DIKERJAKAN'
  | 'MENUNGGU_VERIFIKASI'
  | 'SELESAI'
  | 'DIBATALKAN';

export type InventoryCategory =
  | 'BENIH'
  | 'NUTRISI_A'
  | 'NUTRISI_B'
  | 'ROCKWOOL'
  | 'NET_POT'
  | 'KEMASAN'
  | 'KEBERSIHAN'
  | 'POMPA'
  | 'SUKU_CADANG'
  | 'PERALATAN'
  | 'BAHAN_PERAWATAN'
  | 'HASIL_PANEN';

export type InventoryUnit =
  | 'gram'
  | 'kg'
  | 'ml'
  | 'liter'
  | 'pcs'
  | 'pack'
  | 'lembar'
  | 'botol'
  | 'roll'
  | 'slab';

export type MovementType =
  | 'PURCHASE_RECEIPT'
  | 'OPERATIONAL_USE'
  | 'HARVEST_RECEIPT'
  | 'SALES_DISPATCH'
  | 'STOCK_ADJUSTMENT'
  | 'DISPOSAL'
  | 'RETURN'
  | 'TRANSFER';

export type CustomerCategory =
  | 'RETAIL'
  | 'RESTORAN'
  | 'KAFE'
  | 'DISTRIBUTOR'
  | 'SUPERMARKET'
  | 'RESELLER'
  | 'LAINNYA';

export type OrderStatus =
  | 'DRAFT'
  | 'DIKONFIRMASI'
  | 'DISIAPKAN'
  | 'DIKIRIM'
  | 'SELESAI'
  | 'DIBATALKAN';

export type PaymentStatus = 'BELUM_DIBAYAR' | 'DIBAYAR_SEBAGIAN' | 'LUNAS' | 'JATUH_TEMPO';

export type TransactionType =
  | 'PEMASUKAN'
  | 'PENGELUARAN'
  | 'TRANSFER_INTERNAL'
  | 'SETORAN_MODAL'
  | 'PENARIKAN_PEMILIK'
  | 'KOREKSI';

export type SyncStatus =
  | 'LOCAL_SAVED'
  | 'PENDING_SYNC'
  | 'SYNCING'
  | 'SYNCED'
  | 'FAILED'
  | 'CONFLICT';

export interface StaffProfile {
  id: string;
  username?: string;
  passwordSalt?: string;
  passwordHash?: string;
  mustChangePassword?: boolean;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt?: string;
  financeDelegated?: boolean;
  permissionOverrides?: {
    grant?: string[];
    revoke?: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface GrowingArea {
  id: string;
  code: string;
  name: string;
  zone: string;
  installationType: InstallationType;
  areaFunction: AreaFunction;
  capacityHoles: number | null; // null if unverified/unknown
  occupiedHoles: number;
  verificationStatus: VerificationStatus;
  operationalStatus: AreaOperationalStatus;
  notes?: string;
  mapX: number;
  mapY: number;
  mapW: number;
  mapH: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CropVariety {
  id: string;
  cropName: string;
  varietyName: string;
  category: string;
  nurseryDays: number | null;
  harvestDays: number | null;
  harvestAgeBasis: HarvestAgeBasis;
  targetWeightGrams: number | null;
  expectedSurvivalPct: number | null;
  expectedLossPct: number | null;
  plantsPerHole: number;
  phMin: number | null;
  phMax: number | null;
  ecMin: number | null;
  ecMax: number | null;
  ppmMin: number | null;
  ppmMax: number | null;
  waterTempMin: number | null;
  waterTempMax: number | null;
  harvestMethod: HarvestMethod;
  verificationStatus: VerificationStatus;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NurseryBatch {
  id: string;
  batchCode: string;
  sowingDate: string; // YYYY-MM-DD
  cropVarietyId: string;
  seedLot?: string;
  recordingVersion?: 2;
  trayCount?: number;
  seedsSown: number | null;
  successfulSeedlings: number | null;
  failedSeedlings: number | null;
  transplantedSeedlings: number | null;
  rejectedSeedlings: number | null;
  nurseryAreaId: string;
  expectedTransplantDate: string | null;
  actualTransplantDate?: string;
  responsibleId: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransplantAllocation {
  id: string;
  nurseryBatchId: string;
  plantingCycleId: string;
  areaId: string;
  quantity: number;
  transplantDate: string;
  createdAt: string;
}

export interface PlantingCycle {
  trainingSales?: import("@/domain/trainingProduce").TrainingProduceAllocation[];
  id: string;
  batchCode: string;
  recordingVersion?: 2;
  recordedById?: string;
  sowingDate: string | null;
  transplantDate: string | null;
  cropVarietyId: string;
  cropNameSnapshot: string;
  varietyNameSnapshot: string;
  areaId: string;
  nurseryBatchId?: string;
  occupiedHoles: number;
  seedsSown: number | null;
  successfulSeedlings: number | null;
  transplantedPlants: number | null;
  confirmedMortality: number;
  // Parameter snapshots (immutable historical basis)
  targetWeightGrams: number | null;
  harvestDays: number | null;
  harvestAgeBasis: HarvestAgeBasis;
  survivalPctSnapshot: number | null;
  lossPctSnapshot: number | null;
  harvestMethod: HarvestMethod;
  // Original forecast snapshot (never overwritten by actual harvest)
  originalEstimatedHarvestDate: string | null;
  originalEstimatedGrossGrams: number | null;
  originalEstimatedNetGrams: number | null;
  forecastComplete: boolean;
  responsibleId: string;
  status: PlantingStatus;
  notes?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HarvestRecord {
  id: string;
  harvestCode: string;
  plantingCycleId: string;
  harvestDate: string;
  harvestTime: string; // HH:mm
  cropVarietyId: string;
  areaId: string;
  recordingVersion?: 2;
  harvestedPlants: number | null;
  gradeWeights?: import('@/domain/productionV2').GradeWeights;
  gradeDisposition?: import('@/domain/productionV2').GradeDisposition;
  inventoryItemId?: string | null;
  initialInventoryItemId?: string | null;
  inventoryPostedAt?: string;
  cycleClosed?: boolean;
  grossWeightGrams: number;
  saleableWeightGrams: number;
  rejectedWeightGrams: number;
  lossWeightGrams: number;
  qualityGrade: 'A' | 'B' | 'C' | null;
  responsibleId: string;
  notes?: string;
  inventoryPosted: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface MonitoringLog {
  id: string;
  inspectionDate: string;
  inspectionTime: string;
  shift: ShiftType | 'TIDAK_TERCATAT';
  areaId: string;
  employeeId: string;
  /** Absent for legacy rows. New records use clearly labelled measured phases. */
  measurementVersion?: 2;
  phBefore?: number | null;
  ppmBefore?: number | null;
  nutrientAddedMl?: number | null;
  phUpAddedMl?: number | null;
  phDownAddedMl?: number | null;
  phAfter?: number | null;
  ppmAfter?: number | null;
  /** Legacy reading, phase unspecified; never substitute for a before/after value. */
  ph: number | null;
  ppm: number | null;
  ec: number | null;
  waterTempC: number | null;
  waterAddedL?: number | null;
  weather?: 'CERAH' | 'BERAWAN' | 'HUJAN' | null;
  ambientTempC: number | null;
  humidityPct: number | null;
  waterLevel: 'CUKUP' | 'RENDAH' | 'KRITIS' | null;
  pumpCondition: PumpCondition | 'TIDAK_TERCATAT';
  waterCirculation: 'BAIK' | 'LEMAH' | 'BERHENTI' | 'TIDAK_TERCATAT';
  gullyCleanliness: 'BERSIH' | 'PERLU_DIBERSIHKAN' | 'KOTOR' | 'TIDAK_TERCATAT';
  areaCleanliness: 'BERSIH' | 'PERLU_DIBERSIHKAN' | 'KOTOR' | 'TIDAK_TERCATAT';
  plantCondition: 'SEHAT' | 'LAYU_RINGAN' | 'STRES' | 'SAKIT' | 'TIDAK_TERCATAT';
  pestObservation?: string;
  nutrientCondition?: string;
  correctiveAction?: string;
  notes?: string;
  historicalSource?: {
    fileSha: string;
    sheet: string;
    row: number;
    crop?: string;
    plantConditionRaw?: string;
    abMixMl?: number | null;
    ppmAfter?: number | null;
    phAfter?: number | null;
  };
  correctionHistory?: import('@/domain/monitoringCorrection').MonitoringCorrection[];
  syncStatus: SyncStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Incident {
  id: string;
  incidentCode: string;
  detectedAt: string; // ISO
  areaId: string;
  plantingCycleId?: string;
  category: IncidentCategory;
  title: string;
  description: string;
  suspectedCause?: string;
  riskLevel: RiskLevel;
  affectedPlants: number | null;
  reporterId: string;
  responsibleId: string;
  correctiveAction?: string;
  deadlineDate?: string;
  resolvedAt?: string;
  status: IncidentStatus;
  verificationNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentHistory {
  id: string;
  incidentId: string;
  actorId: string;
  fromStatus: IncidentStatus | null;
  toStatus: IncidentStatus;
  note: string;
  createdAt: string;
}

export interface FarmTask {
  id: string;
  taskCode: string;
  title: string;
  description?: string;
  areaId?: string;
  plantingCycleId?: string;
  incidentId?: string;
  assignedToId: string;
  startDate: string;
  dueDate: string;
  dueTime?: string; // WIB, HH:mm
  reminderAt?: string;
  priority: TaskPriority;
  status: TaskStatus;
  isRecurring: boolean;
  recurrenceKey?: string; // idempotency key for recurring task
  repeat?: import('@/domain/taskRepeat').TaskRepeat | null;
  seriesId?: string;
  steps?: import('@/domain/taskRepeat').TaskStep[];
  completionNotes?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  openingBalance: number;
  currentStock: number;
  /** True until the restored catalog item receives an explicit physical count. */
  stockInitializationPending?: boolean;
  minStock: number;
  storageLocation: string;
  supplierId?: string;
  purchasePriceIdr: number;
  expiryDate?: string;
  lotNumber?: string;
  notes?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  movementDate: string;
  type: MovementType;
  quantity: number; // positive integer/decimal
  direction: 'IN' | 'OUT';
  referenceType?: string;
  referenceId?: string;
  idempotencyKey?: string;
  actorId: string;
  notes?: string;
  createdAt: string;
}

export interface Supplier {
  updatedAt?:string;
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  address?: string;
  category?: string;
  isActive: boolean;
  createdAt: string;
}

export interface PurchaseItem {
  inventoryItemId: string;
  itemName: string;
  quantity: number;
  unit: InventoryUnit;
  unitPriceIdr: number;
  subtotalIdr: number;
}

export interface PurchaseReceiptEntry {
  id: string;
  receivedDate: string;
  actorId: string;
  signature: string;
  items: { inventoryItemId: string; quantityMilli: number }[];
}
export interface SalesDispatchEntry {
  id: string;
  deliveryDate: string;
  actorId: string;
  signature: string;
  items: { lineIndex: number; inventoryItemId: string; quantityGrams: number }[];
}
export interface PurchaseReimbursement {id:string;date:string;accountId:string;method:Payment['method'];actorId:string;}
export interface ReversedPurchaseReimbursement extends PurchaseReimbursement {correction:{id:string;date:string;actorId:string;reason:string;cashReversalId:string};}
export interface PurchasePaymentEntry {
  id:string;
  amountIdr:number;
  paymentDate:string;
  source:'FARM_CASH'|'PERSONAL_MONEY';
  cashAccountId:string|null;
  paidByStaffId:string|null;
  method:Payment['method'];
  notes:string;
  actorId:string;
  reimbursement?:PurchaseReimbursement;
  reversedReimbursements?:ReversedPurchaseReimbursement[];
  reversal?:{id:string;date:string;actorId:string;reason:string;cashReversalId:string|null};
}
export interface DraftCorrection {
  requestId:string; actorId:string; date:string; reason:string; signature:string; before:Record<string,unknown>; after:Record<string,unknown>;
}

export interface Purchase {
  cancelledAt?:string;
  id: string;
  recordingVersion?:2;
  requestSignature?:string;
  initialReceivedDate?:string|null;
  updatedAt?:string;
  draftCorrections?:DraftCorrection[];
  paymentEntries?:PurchasePaymentEntry[];
  receiptEntries?:PurchaseReceiptEntry[];
  purchaseCode: string;
  supplierId: string;
  purchaseDate: string;
  receivedDate?: string;
  items: PurchaseItem[];
  discountIdr: number;
  additionalCostIdr: number;
  totalIdr: number;
  paymentStatus: PaymentStatus;
  paidAmountIdr: number;
  inventoryReceived: boolean;
  idempotencyKey: string;
  notes?: string;
  createdById: string;
  createdAt: string;
}

/** Sayur kiriman pemasok yang dikemas dan dijual kebun. Bukan hasil panen meja, jadi tidak pernah masuk harvestRecords. */
export interface SupplierReceipt {
  id: string;
  receiptCode: string;
  supplierId: string;
  cropVarietyId: string;
  receivedDate: string;
  receivedGrams: number;
  rejectedGrams: number;
  /** Pilihan stok saat pertama disimpan, untuk mengenali kiriman ulang yang sama. */
  initialInventoryItemId: string | null;
  inventoryItemId: string | null;
  inventoryPosted: boolean;
  responsibleId: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PackingBatch {
  id: string;
  packingCode: string;
  /** Terisi bila sayurnya dari panen sendiri. */
  harvestRecordId?: string;
  /** Terisi bila sayurnya dari kiriman pemasok. */
  supplierReceiptId?: string;
  cropVarietyId: string;
  packingDate: string;
  availableInputGrams: number;
  packSizeGrams: number;
  packCount: number;
  packedWeightGrams: number;
  remainingWeightGrams: number;
  lossWeightGrams: number;
  responsibleId: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Customer {
  tariffs?: import("@/domain/commercialWorkflow").CustomerTariff[];
  id: string;
  customerCode: string;
  name: string;
  businessName?: string;
  category: CustomerCategory;
  contactPerson?: string;
  phone?: string;
  address?: string;
  paymentTermsDays: number;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalesOrderItem {
  quantityGrams?:number;
  priceBasis?:'kg'|'pack';
  packCount?:number|null;
  packWeightGrams?:number|null;
  inventoryItemId?:string|null;
  cropVarietyId: string;
  productName: string;
  quantityKg: number;
  unitPriceIdr: number;
  subtotalIdr: number;
  harvestBatchRef?: string;
}

export interface SalesOrder {
  groupedInvoiceId?:string;
  id: string;
  recordingVersion?:2;
  requestSignature?:string;
  actualDeliveryDate?:string;
  draftCorrections?:DraftCorrection[];
  dispatchEntries?:SalesDispatchEntry[];
  returnEntries?:import('@/domain/salesReturns').SalesReturnEntry[];
  orderCode: string;
  customerId: string;
  orderDate: string;
  deliveryDate: string;
  items: SalesOrderItem[];
  discountIdr: number;
  deliveryFeeIdr: number;
  totalIdr: number;
  paymentTermsDays: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  inventoryDispatched: boolean;
  notes?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  salesOrderIds?:string[];
  sourceInvoiceIds?:string[];
  supersededByInvoiceId?:string;
  billingCancelled?:boolean;
  trainingEventId?:string;
  dpRequiredIdr?:number;
  dpDueDate?:string;
  billingDescription?:string;
  id: string;
  invoiceNumber: string;
  salesOrderId: string;
  customerId: string;
  invoiceDate: string;
  dueDate: string;
  originalAmountIdr: number;
  paidAmountIdr: number;
  creditAmountIdr: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  paymentCode: string;
  invoiceId: string;
  customerId: string;
  paymentDate: string;
  amountIdr: number;
  method: 'TRANSFER_BANK' | 'TUNAI' | 'QRIS' | 'EWALLET';
  cashAccountId: string;
  idempotencyKey: string;
  notes?: string;
  recordedById: string;
  reversedAt?:string;
  reversalCashId?:string;
  reversalReason?:string;
  createdAt: string;
}

export interface FinancialAccount {
  id: string;
  name: string;
  type: 'KAS_TUNAI' | 'REKENING_BANK' | 'EWALLET';
  openingBalanceIdr: number;
  isActive: boolean;
}

export interface CashTransaction {
  trainingSaleId?: string;
  id: string;
  transactionCode: string;
  transactionDate: string;
  type: TransactionType;
  category: string;
  description: string;
  amountIdr: number; // integer IDR, always >= 0
  accountId: string;
  destinationAccountId?: string; // for TRANSFER_INTERNAL
  paymentMethod: 'TRANSFER_BANK' | 'TUNAI' | 'QRIS' | 'EWALLET';
  supplierId?: string;
  customerId?: string;
  purchaseId?: string;
  invoiceId?: string;
  responsibleId: string;
  approvalStatus: 'DRAFT' | 'DISETUJUI' | 'DIBATALKAN';
  isReversal?: boolean;
  reversalVersion?:2;
  reversalTransactionId?:string;
  reversedTransactionId?: string;
  reversalReason?: string;
  sourceRef?: string;
  idempotencyKey?: string;
  notes?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type:
    | 'HARVEST_UPCOMING'
    | 'HARVEST_OVERDUE'
    | 'MONITORING_MISSING'
    | 'INCIDENT_HIGH'
    | 'TASK_ASSIGNED'
    | 'TASK_OVERDUE'
    | 'LOW_STOCK'
    | 'INVOICE_DUE'
    | 'INVOICE_OVERDUE'
    | 'SYNC_FAILED'
    | 'DATA_INCOMPLETE'
    | 'DIRECTIVE'
    | 'ANNOUNCEMENT';
  category?: 'SYSTEM' | 'DIRECTIVE';
  priority?: 'RENDAH' | 'SEDANG' | 'TINGGI';
  targetUserId?: string;
  targetRole?: UserRole | 'ALL';
  senderId?: string;
  senderName?: string;
  readByUserIds?: string[];
  scheduledAt?: string;
  cancelledAt?: string;
  taskId?: string;
  agendaId?: string;
  privateToUser?: boolean;
  title: string;
  message: string;
  linkPath: string;
  isRead: boolean;
  dedupKey: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface AppSettings {
  invoiceProfile?: import("@/domain/invoicePayment").InvoiceProfile;
  paymentMapping?: import("@/domain/commercialWorkflow").PaymentMapping;
  trainingPackages?: import("@/domain/commercialWorkflow").TrainingPackage[];
  id: string;
  farmName: string;
  farmLocation: string;
  approachingHarvestDays: number;
  defaultSurvivalPct: number;
  defaultLossPct: number;
  monitoringPhMin: number;
  monitoringPhMax: number;
  monitoringPpmMin: number;
  monitoringPpmMax: number;
  monitoringTempMax: number;
  harvestGradeDisposition?: import('@/domain/productionV2').GradeDisposition;
  reminderLeadMinutes?: number | null;
  worktables?: import('@/domain/worktables').Worktables;
  pageGuides?: Record<string,{pageKey:string;title:string;summary:string;fieldTips:string[];updatedAt?:string}>; // undefined = reminders disabled by default
  updatedAt: string;
}

export interface SyncQueueItem {
  id: string;
  userId: string;
  entityType: string;
  entityId: string;
  operation: 'CREATE' | 'UPDATE';
  payload: string;
  status: SyncStatus;
  retryCount: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export type AgendaCategory = 'KEBUN' | 'PERSONAL' | 'PELATIHAN' | 'PANEN' | 'PENGIRIMAN' | 'TUGAS';
export interface AgendaEvent {
  id: string; date: string; time?: string; title: string; category: AgendaCategory; notes?: string;
  creatorId: string; reminderAt?: string; cancelledAt?: string; source?: 'training'; linkPath?: string;
}
export interface TrainingEvent {
  produceSales?: import("@/domain/trainingProduce").TrainingProduceSale[];
  booking?: import("@/domain/commercialWorkflow").TrainingBooking;
  id: string; title: string; packageName?: string; syllabus?: string; eventDate: string;
  participants: number; revenueIdr: number; expenseIdr: number; teamFeeIdr?: number;
  marketingBudgetIdr?: number; primarySharePct: number; archivedAt?: string;
  historicalReference?: { source: string; row: number; organization?: string };
  updatedAt?: string;
}
