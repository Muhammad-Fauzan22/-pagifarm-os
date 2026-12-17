import type {
  AppNotification,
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
  IncidentCategory,
  IncidentHistory,
  InventoryItem,
  InventoryMovement,
  Invoice,
  MonitoringLog,
  NurseryBatch,
  PackingBatch,
  Payment,
  PlantingCycle,
  PlantingStatus,
  Purchase,
  RiskLevel,
  SalesOrder,
  StaffProfile,
  Supplier,
} from '@/types/entities';
import { addCalendarDays, getJakartaToday } from '@/utils/format';
import { calculateHarvestForecast, classifyHarvestReadiness } from '@/domain/calculations';
import { buildOperationalAlerts } from '@/domain/intelligence';
import { BOGOR_BED_COORDS } from '@/domain/farmLayout';

export interface DemoDataset {
  staff: StaffProfile[];
  areas: GrowingArea[];
  crops: CropVariety[];
  nurseryBatches: NurseryBatch[];
  plantingCycles: PlantingCycle[];
  harvestRecords: HarvestRecord[];
  monitoringLogs: MonitoringLog[];
  incidents: Incident[];
  incidentHistory: IncidentHistory[];
  tasks: FarmTask[];
  inventoryItems: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  suppliers: Supplier[];
  purchases: Purchase[];
  packingBatches: PackingBatch[];
  customers: Customer[];
  salesOrders: SalesOrder[];
  invoices: Invoice[];
  payments: Payment[];
  financialAccounts: FinancialAccount[];
  cashTransactions: CashTransaction[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  settings: AppSettings;
}

/** Deterministic PRNG (Mulberry32) */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function generateDemoDataset(todayJakarta: string = getJakartaToday()): DemoDataset {
  const rng = createRng(20261217);
  const nowIso = new Date().toISOString();

  // 1. Staff (fictional demo accounts)
  const staff: StaffProfile[] = [
    {
      id: 'staff-owner',
      username: 'owner',
      fullName: 'Budi Santoso (Demo)',
      email: 'owner.demo@pagifarm.local',
      phone: '0812-0000-0001',
      role: 'OWNER',
      isActive: true,
      lastLoginAt: nowIso,
      createdAt: addCalendarDays(todayJakarta, -365) + 'T08:00:00Z',
      updatedAt: nowIso,
    },
    {
      id: 'staff-manager',
      username: 'manajer',
      fullName: 'Rina Wijaya (Demo)',
      email: 'manager.demo@pagifarm.local',
      phone: '0812-0000-0002',
      role: 'MANAGER',
      isActive: true,
      lastLoginAt: nowIso,
      createdAt: addCalendarDays(todayJakarta, -350) + 'T08:00:00Z',
      updatedAt: nowIso,
    },
    {
      id: 'staff-op-1',
      username: 'operator1',
      fullName: 'Dedi Pratama (Demo)',
      email: 'operator1.demo@pagifarm.local',
      phone: '0812-0000-0003',
      role: 'OPERATOR',
      isActive: true,
      lastLoginAt: nowIso,
      createdAt: addCalendarDays(todayJakarta, -300) + 'T08:00:00Z',
      updatedAt: nowIso,
    },
    {
      id: 'staff-op-2',
      username: 'operator2',
      fullName: 'Siti Rahma (Demo)',
      email: 'operator2.demo@pagifarm.local',
      phone: '0812-0000-0004',
      role: 'OPERATOR',
      isActive: true,
      createdAt: addCalendarDays(todayJakarta, -260) + 'T08:00:00Z',
      updatedAt: nowIso,
    },
    {
      id: 'staff-finance',
      username: 'keuangan',
      fullName: 'Agus Setiawan (Demo)',
      email: 'finance.demo@pagifarm.local',
      phone: '0812-0000-0005',
      role: 'FINANCE',
      isActive: true,
      createdAt: addCalendarDays(todayJakarta, -320) + 'T08:00:00Z',
      updatedAt: nowIso,
    },
    {
      id: 'staff-marketing',
      username: 'pemasaran',
      fullName: 'Nadia Putri (Demo)',
      email: 'marketing.demo@pagifarm.local',
      phone: '0812-0000-0006',
      role: 'MARKETING',
      isActive: true,
      createdAt: addCalendarDays(todayJakarta, -280) + 'T08:00:00Z',
      updatedAt: nowIso,
    },
  ];

  // 2. Growing Areas matching the official Bogor blueprint (52 production + 2 nursery B7/B8 = 39.724 holes)
  const areas: GrowingArea[] = BOGOR_BED_COORDS.map((bed) => ({
    id: `area-${bed.code.toLowerCase()}`,
    code: bed.code,
    name: bed.areaFunction === 'nursery' ? `Meja Semai ${bed.code}` : `Meja ${bed.code}`,
    zone: bed.zone,
    installationType: bed.installationType,
    areaFunction: bed.areaFunction,
    capacityHoles: bed.capacityHoles,
    occupiedHoles: 0,
    verificationStatus: bed.needsPositionCheck ? 'provisional' : 'verified',
    operationalStatus: bed.needsPositionCheck
      ? 'unverified'
      : bed.areaFunction === 'nursery'
      ? 'nursery'
      : 'empty',
    notes: bed.notes,
    mapX: bed.x,
    mapY: bed.y,
    mapW: bed.w,
    mapH: bed.h,
    isArchived: false,
    createdAt: addCalendarDays(todayJakarta, -365) + 'T00:00:00Z',
    updatedAt: nowIso,
  }));

  // 3. Crop Varieties (reference parameters marked unverified!)
  const crops: CropVariety[] = [
    {
      id: 'crop-bayam-hijau',
      cropName: 'Bayam',
      varietyName: 'Bayam Hijau',
      category: 'Sayuran Daun',
      nurseryDays: 7,
      harvestDays: 25,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 80,
      expectedSurvivalPct: 92,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.8,
      phMax: 6.4,
      ecMin: 1.6,
      ecMax: 2.0,
      ppmMin: 950,
      ppmMax: 1150,
      waterTempMin: 22,
      waterTempMax: 28,
      harvestMethod: 'single',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Parameter referensi awal — belum terverifikasi secara agronomis.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-bayam-merah',
      cropName: 'Bayam',
      varietyName: 'Bayam Merah',
      category: 'Sayuran Daun',
      nurseryDays: 7,
      harvestDays: 25,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 70,
      expectedSurvivalPct: 92,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.8,
      phMax: 6.4,
      ecMin: 1.6,
      ecMax: 2.0,
      ppmMin: 950,
      ppmMax: 1150,
      waterTempMin: 22,
      waterTempMax: 28,
      harvestMethod: 'single',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Parameter referensi awal — belum terverifikasi secara agronomis.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-kangkung',
      cropName: 'Kangkung',
      varietyName: 'Kangkung Bangkok',
      category: 'Sayuran Daun',
      nurseryDays: 5,
      harvestDays: 25,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 100,
      expectedSurvivalPct: 92,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.8,
      phMax: 6.5,
      ecMin: 1.5,
      ecMax: 2.2,
      ppmMin: 900,
      ppmMax: 1200,
      waterTempMin: 22,
      waterTempMax: 29,
      harvestMethod: 'single',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Parameter referensi awal — belum terverifikasi secara agronomis.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-lollo-rossa',
      cropName: 'Selada',
      varietyName: 'Lollo Rossa',
      category: 'Selada Premium',
      nurseryDays: 12,
      harvestDays: 35,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 120,
      expectedSurvivalPct: 92,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.6,
      phMax: 6.2,
      ecMin: 1.2,
      ecMax: 1.6,
      ppmMin: 650,
      ppmMax: 900,
      waterTempMin: 20,
      waterTempMax: 26,
      harvestMethod: 'partial',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Parameter referensi awal — belum terverifikasi secara agronomis.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-skh-hijau',
      cropName: 'Selada',
      varietyName: 'SKH Hijau',
      category: 'Selada Premium',
      nurseryDays: 12,
      harvestDays: 35,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 130,
      expectedSurvivalPct: 92,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.6,
      phMax: 6.2,
      ecMin: 1.2,
      ecMax: 1.6,
      ppmMin: 650,
      ppmMax: 900,
      waterTempMin: 20,
      waterTempMax: 26,
      harvestMethod: 'partial',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Parameter referensi awal — belum terverifikasi secara agronomis.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-pakcoy',
      cropName: 'Pakcoy',
      varietyName: 'Pakcoy Hijau',
      category: 'Sayuran Daun',
      nurseryDays: 10,
      harvestDays: 30,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 150,
      expectedSurvivalPct: 90,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.8,
      phMax: 6.5,
      ecMin: 1.5,
      ecMax: 2.0,
      ppmMin: 950,
      ppmMax: 1200,
      waterTempMin: 22,
      waterTempMax: 27,
      harvestMethod: 'single',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Data simulasi untuk demonstrasi.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-selada-keriting',
      cropName: 'Selada',
      varietyName: 'Selada Keriting',
      category: 'Selada',
      nurseryDays: 12,
      harvestDays: 32,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 110,
      expectedSurvivalPct: 92,
      expectedLossPct: 5,
      plantsPerHole: 1,
      phMin: 5.6,
      phMax: 6.2,
      ecMin: 1.2,
      ecMax: 1.6,
      ppmMin: 700,
      ppmMax: 900,
      waterTempMin: 20,
      waterTempMax: 26,
      harvestMethod: 'partial',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Data simulasi untuk demonstrasi.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'crop-romaine',
      cropName: 'Selada',
      varietyName: 'Selada Romaine',
      category: 'Selada Premium',
      nurseryDays: 14,
      harvestDays: 40,
      harvestAgeBasis: 'transplant',
      targetWeightGrams: 160,
      expectedSurvivalPct: 88,
      expectedLossPct: 6,
      plantsPerHole: 1,
      phMin: 5.6,
      phMax: 6.2,
      ecMin: 1.2,
      ecMax: 1.6,
      ppmMin: 700,
      ppmMax: 900,
      waterTempMin: 20,
      waterTempMax: 26,
      harvestMethod: 'repeated_cutting',
      verificationStatus: 'unverified',
      isActive: true,
      notes: 'Data simulasi untuk demonstrasi. Parameter belum lengkap pada beberapa siklus uji.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  // 4. Nursery Batches
  const nurseryAreas = areas.filter((a) => a.areaFunction === 'nursery');
  const nurseryBatches: NurseryBatch[] = Array.from({ length: 8 }, (_, idx) => {
    const crop = crops[idx % crops.length];
    const sowingDate = addCalendarDays(todayJakarta, -(idx * 8 + 4));
    const seedsSown = 400 + Math.floor(rng() * 400);
    const successful = Math.round(seedsSown * (0.86 + rng() * 0.1));
    const failed = seedsSown - successful;
    const transplanted = idx >= 2 ? Math.round(successful * (0.65 + rng() * 0.25)) : 0;
    const rejected = idx >= 2 ? Math.min(successful - transplanted, Math.floor(rng() * 15)) : 0;
    return {
      id: `nursery-${idx + 1}`,
      batchCode: `SEM-${String(idx + 1).padStart(3, '0')}`,
      sowingDate,
      cropVarietyId: crop.id,
      seedLot: `LOT-2026-${String.fromCharCode(65 + idx)}`,
      seedsSown,
      successfulSeedlings: successful,
      failedSeedlings: failed,
      transplantedSeedlings: transplanted,
      rejectedSeedlings: rejected,
      nurseryAreaId: nurseryAreas[idx % nurseryAreas.length]?.id ?? 'area-b7',
      expectedTransplantDate: addCalendarDays(sowingDate, crop.nurseryDays ?? 10),
      actualTransplantDate: idx >= 2 ? addCalendarDays(sowingDate, (crop.nurseryDays ?? 10) + 1) : undefined,
      responsibleId: idx % 2 === 0 ? 'staff-op-1' : 'staff-op-2',
      notes: idx < 2 ? 'Bibit masih aktif di meja semai.' : 'Sebagian sudah dipindah tanam ke area produksi.',
      createdAt: sowingDate + 'T07:00:00Z',
      updatedAt: nowIso,
    };
  });

  // 5. Planting Cycles (64 cycles spanning 12 months) + Harvest Records (46+ events)
  const prodAreas = areas.filter(
    (a) => a.areaFunction === 'production' && a.verificationStatus === 'verified' && a.capacityHoles
  );
  const plantingCycles: PlantingCycle[] = [];
  const harvestRecords: HarvestRecord[] = [];
  let harvestSeq = 1;

  // 42 completed/historical cycles over past 330 days
  for (let i = 0; i < 42; i++) {
    const crop = crops[i % crops.length];
    const area = prodAreas[i % prodAreas.length];
    const daysAgo = 330 - Math.floor((i / 42) * 305);
    const sowingDate = addCalendarDays(todayJakarta, -daysAgo - (crop.nurseryDays ?? 10));
    const transplantDate = addCalendarDays(todayJakarta, -daysAgo);
    const transplantedPlants = Math.min(area.capacityHoles ?? 280, Math.round((area.capacityHoles ?? 280) * (0.78 + rng() * 0.2)));
    const isFailed = i === 11 || i === 29;
    const forecast = calculateHarvestForecast({
      sowingDate,
      transplantDate,
      harvestAgeBasis: crop.harvestAgeBasis,
      harvestDays: crop.harvestDays,
      transplantedPlants,
      survivalPct: crop.expectedSurvivalPct,
      targetWeightGrams: crop.targetWeightGrams,
      lossPct: crop.expectedLossPct,
    });
    const cycleId = `cycle-hist-${i + 1}`;
    const cycle: PlantingCycle = {
      id: cycleId,
      batchCode: `TNM-H${String(i + 1).padStart(3, '0')}`,
      sowingDate,
      transplantDate,
      cropVarietyId: crop.id,
      cropNameSnapshot: crop.cropName,
      varietyNameSnapshot: crop.varietyName,
      areaId: area.id,
      occupiedHoles: transplantedPlants,
      seedsSown: Math.round(transplantedPlants * 1.12),
      successfulSeedlings: Math.round(transplantedPlants * 1.03),
      transplantedPlants,
      confirmedMortality: isFailed ? Math.round(transplantedPlants * 0.65) : Math.round(transplantedPlants * (0.04 + rng() * 0.06)),
      targetWeightGrams: crop.targetWeightGrams,
      harvestDays: crop.harvestDays,
      harvestAgeBasis: crop.harvestAgeBasis,
      survivalPctSnapshot: crop.expectedSurvivalPct,
      lossPctSnapshot: crop.expectedLossPct,
      harvestMethod: crop.harvestMethod,
      originalEstimatedHarvestDate: forecast.estimatedHarvestDate,
      originalEstimatedGrossGrams: forecast.estimatedGrossGrams ? Math.round(forecast.estimatedGrossGrams) : null,
      originalEstimatedNetGrams: forecast.estimatedNetGrams ? Math.round(forecast.estimatedNetGrams) : null,
      forecastComplete: forecast.isComplete,
      responsibleId: i % 2 === 0 ? 'staff-op-1' : 'staff-op-2',
      status: isFailed ? 'GAGAL' : 'SELESAI',
      notes: isFailed ? 'Siklus gagal akibat gangguan pompa berkepanjangan (simulasi).' : undefined,
      isArchived: false,
      createdAt: transplantDate + 'T07:30:00Z',
      updatedAt: nowIso,
    };
    plantingCycles.push(cycle);

    if (!isFailed) {
      const targetNet = cycle.originalEstimatedNetGrams ?? transplantedPlants * 90;
      const numEvents = crop.harvestMethod === 'partial' && i % 3 === 0 ? 2 : 1;
      for (let e = 0; e < numEvents; e++) {
        const share = numEvents === 1 ? 1 : e === 0 ? 0.55 : 0.45;
        const performanceFactor = 0.84 + rng() * 0.28;
        const gross = Math.round(targetNet * share * performanceFactor / 0.92);
        const rejected = Math.round(gross * (0.02 + rng() * 0.06));
        const loss = Math.round(gross * (0.02 + rng() * 0.04));
        const saleable = gross - rejected - loss;
        const harvestDate = addCalendarDays(
          forecast.estimatedHarvestDate ?? todayJakarta,
          e === 0 ? Math.floor(rng() * 3 - 1) : 3
        );
        harvestRecords.push({
          id: `hrv-${harvestSeq}`,
          harvestCode: `PNN-${String(harvestSeq).padStart(3, '0')}`,
          plantingCycleId: cycleId,
          harvestDate: harvestDate <= todayJakarta ? harvestDate : todayJakarta,
          harvestTime: e === 0 ? '06:30' : '15:30',
          cropVarietyId: crop.id,
          areaId: area.id,
          harvestedPlants: Math.round((transplantedPlants - cycle.confirmedMortality) * share),
          grossWeightGrams: gross,
          saleableWeightGrams: saleable,
          rejectedWeightGrams: rejected,
          lossWeightGrams: loss,
          qualityGrade: rejected / gross > 0.06 ? 'B' : 'A',
          responsibleId: cycle.responsibleId,
          notes: numEvents > 1 ? `Panen bertahap ke-${e + 1}` : undefined,
          inventoryPosted: true,
          createdAt: (harvestDate <= todayJakarta ? harvestDate : todayJakarta) + 'T07:00:00Z',
        });
        harvestSeq++;
      }
    }
  }

  // 22 active planting cycles mapped cleanly to unique production areas
  const activeAreas = prodAreas.slice(0, 22);
  activeAreas.forEach((area, i) => {
    const crop = crops[i % crops.length];
    const hDays = crop.harvestDays ?? 30;
    // Create diverse stages: overdue, ready today, approaching 1-3d, growing, incomplete
    let offsetDays = 0;
    if (i < 2) offsetDays = -(hDays + 2 + i); // overdue
    else if (i < 4) offsetDays = -hDays; // ready today
    else if (i < 8) offsetDays = -(hDays - (i - 3)); // approaching
    else offsetDays = -(3 + ((i * 3) % (hDays - 6))); // growing

    const transplantDate = addCalendarDays(todayJakarta, offsetDays);
    const sowingDate = addCalendarDays(transplantDate, -(crop.nurseryDays ?? 10));
    const occupied = Math.round((area.capacityHoles ?? 300) * (0.72 + rng() * 0.24));
    const incompleteCase = i === 21; // deliberately incomplete forecast parameter

    const forecast = calculateHarvestForecast({
      sowingDate,
      transplantDate,
      harvestAgeBasis: crop.harvestAgeBasis,
      harvestDays: incompleteCase ? null : hDays,
      transplantedPlants: occupied,
      survivalPct: crop.expectedSurvivalPct,
      targetWeightGrams: incompleteCase ? null : crop.targetWeightGrams,
      lossPct: crop.expectedLossPct,
    });

    const readiness = classifyHarvestReadiness(forecast.estimatedHarvestDate, todayJakarta, 3);
    let status: PlantingStatus = 'MASA_PERTUMBUHAN';
    if (readiness === 'overdue' || readiness === 'ready') status = 'SIAP_PANEN';
    else if (readiness === 'approaching') status = 'MENDEKATI_PANEN';
    else if (Math.abs(offsetDays) <= 4) status = 'PINDAH_TANAM';

    const cycleId = `cycle-act-${i + 1}`;
    plantingCycles.push({
      id: cycleId,
      batchCode: `TNM-A${String(i + 1).padStart(3, '0')}`,
      sowingDate,
      transplantDate,
      cropVarietyId: crop.id,
      cropNameSnapshot: crop.cropName,
      varietyNameSnapshot: crop.varietyName,
      areaId: area.id,
      occupiedHoles: occupied,
      seedsSown: Math.round(occupied * 1.1),
      successfulSeedlings: Math.round(occupied * 1.03),
      transplantedPlants: occupied,
      confirmedMortality: Math.floor(rng() * 8),
      targetWeightGrams: incompleteCase ? null : crop.targetWeightGrams,
      harvestDays: incompleteCase ? null : hDays,
      harvestAgeBasis: crop.harvestAgeBasis,
      survivalPctSnapshot: crop.expectedSurvivalPct,
      lossPctSnapshot: crop.expectedLossPct,
      harvestMethod: crop.harvestMethod,
      originalEstimatedHarvestDate: forecast.estimatedHarvestDate,
      originalEstimatedGrossGrams: forecast.estimatedGrossGrams ? Math.round(forecast.estimatedGrossGrams) : null,
      originalEstimatedNetGrams: forecast.estimatedNetGrams ? Math.round(forecast.estimatedNetGrams) : null,
      forecastComplete: forecast.isComplete,
      responsibleId: i % 2 === 0 ? 'staff-op-1' : 'staff-op-2',
      status,
      notes: incompleteCase ? 'Contoh siklus dengan parameter estimasi belum lengkap.' : undefined,
      isArchived: false,
      createdAt: transplantDate + 'T07:30:00Z',
      updatedAt: nowIso,
    });

    // Update area occupied holes & operational status
    area.occupiedHoles = occupied;
    if (readiness === 'overdue') area.operationalStatus = 'overdue';
    else if (readiness === 'ready') area.operationalStatus = 'ready_harvest';
    else if (readiness === 'approaching') area.operationalStatus = 'approaching_harvest';
    else area.operationalStatus = 'growing';
  });

  // Mark nursery areas & 1 maintenance area
  areas.forEach((a) => {
    if (a.areaFunction === 'nursery') {
      a.operationalStatus = 'nursery';
      a.occupiedHoles = a.capacityHoles !== null ? Math.round(a.capacityHoles * 0.6) : 0;
    } else if (a.code === 'E8') {
      a.operationalStatus = 'maintenance';
    }
  });

  // 6. Monitoring Logs (216 records across 36 days × 3 key areas × 2 shifts)
  const monAreas = ['area-a1', 'area-c1', 'area-d1'];
  const monitoringLogs: MonitoringLog[] = [];
  let monIdx = 1;
  for (let d = 35; d >= 0; d--) {
    const dateStr = addCalendarDays(todayJakarta, -d);
    for (const areaId of monAreas) {
      for (const shift of ['PAGI', 'SORE'] as const) {
        // Leave 1 deliberate missing monitoring today on area-d1 SORE
        if (d === 0 && areaId === 'area-d1' && shift === 'SORE') continue;
        const pumpAnomaly = d === 4 && areaId === 'area-c1' && shift === 'SORE';
        monitoringLogs.push({
          id: `mon-${monIdx++}`,
          inspectionDate: dateStr,
          inspectionTime: shift === 'PAGI' ? '07:15' : '15:45',
          shift,
          areaId,
          employeeId: shift === 'PAGI' ? 'staff-op-1' : 'staff-op-2',
          ph: Number((5.85 + rng() * 0.5).toFixed(2)),
          ppm: Math.round(980 + rng() * 140),
          ec: Number((1.45 + rng() * 0.4).toFixed(2)),
          waterTempC: Number((24.8 + rng() * 3.1).toFixed(1)),
          ambientTempC: Number((shift === 'PAGI' ? 24.5 + rng() * 2.5 : 27.5 + rng() * 3.0).toFixed(1)),
          humidityPct: Math.round(62 + rng() * 22),
          waterLevel: pumpAnomaly ? 'RENDAH' : 'CUKUP',
          pumpCondition: pumpAnomaly ? 'TERSUMBAT' : 'LANCAR',
          waterCirculation: pumpAnomaly ? 'LEMAH' : 'BAIK',
          gullyCleanliness: d % 9 === 0 ? 'PERLU_DIBERSIHKAN' : 'BERSIH',
          areaCleanliness: 'BERSIH',
          plantCondition: pumpAnomaly ? 'LAYU_RINGAN' : 'SEHAT',
          pestObservation: d === 9 && areaId === 'area-a1' ? 'Ditemukan kutu daun ringan di sisi barat' : undefined,
          correctiveAction: pumpAnomaly ? 'Pembersihan filter pompa dan pengisian tandon.' : undefined,
          syncStatus: 'SYNCED',
          createdAt: `${dateStr}T${shift === 'PAGI' ? '07:20' : '15:50'}:00Z`,
          updatedAt: nowIso,
        });
      }
    }
  }

  // 7. Incidents (16) + History
  const incidentTemplates: Array<{ title: string; cat: IncidentCategory; risk: RiskLevel; area: string; open: boolean }> = [
    { title: 'Pompa tandon C1 tersumbat lumpur', cat: 'PERALATAN', risk: 'TINGGI', area: 'area-c1', open: true },
    { title: 'pH naik ke 6,9 pada jalur A4', cat: 'KUALITAS_AIR_DAN_NUTRISI', risk: 'SEDANG', area: 'area-a4', open: true },
    { title: 'Daun menguning di ujung meja D2', cat: 'KONDISI_TANAMAN', risk: 'SEDANG', area: 'area-d2', open: true },
    { title: 'Sambungan pipa bocor halus F3', cat: 'INSTALASI_HIDROPONIK', risk: 'TINGGI', area: 'area-f3', open: true },
    { title: 'Kutu daun pada sisi barat A1', cat: 'KONDISI_TANAMAN', risk: 'SEDANG', area: 'area-a1', open: false },
    { title: 'Suhu air tandon E2 mencapai 30°C', cat: 'LINGKUNGAN_KEBUN', risk: 'RENDAH', area: 'area-e2', open: false },
    { title: 'Net pot retak di baris B4', cat: 'INSTALASI_HIDROPONIK', risk: 'RENDAH', area: 'area-b4', open: false },
    { title: 'Timer pompa mati otomatis B1', cat: 'PERALATAN', risk: 'TINGGI', area: 'area-b1', open: false },
    { title: 'Lumut berlebih pada gully C3', cat: 'OPERASIONAL', risk: 'RENDAH', area: 'area-c3', open: true },
    { title: 'Stok nutrisi A hampir habis', cat: 'OPERASIONAL', risk: 'SEDANG', area: 'area-b7', open: true },
    { title: 'TDS/PPM turun di bawah target F1', cat: 'KUALITAS_AIR_DAN_NUTRISI', risk: 'SEDANG', area: 'area-f1', open: false },
    { title: 'Sirkulasi lambat di ujung D4', cat: 'INSTALASI_HIDROPONIK', risk: 'RENDAH', area: 'area-d4', open: false },
    { title: 'Atap UV robek kecil zona E', cat: 'LINGKUNGAN_KEBUN', risk: 'SEDANG', area: 'area-e5', open: false },
    { title: 'Kotoran daun di talang C5', cat: 'OPERASIONAL', risk: 'RENDAH', area: 'area-c5', open: false },
    { title: 'Kipas greenhouse bising D1', cat: 'PERALATAN', risk: 'RENDAH', area: 'area-d1', open: false },
    { title: 'Layu sementara siang hari F5', cat: 'KONDISI_TANAMAN', risk: 'SEDANG', area: 'area-f5', open: false },
  ];

  const incidents: Incident[] = [];
  const incidentHistory: IncidentHistory[] = [];
  incidentTemplates.forEach((tpl, idx) => {
    const detDate = addCalendarDays(todayJakarta, -(idx * 2 + 1));
    const incId = `inc-${idx + 1}`;
    const status = tpl.open
      ? idx === 0
        ? 'DALAM_PENANGANAN'
        : idx === 1
        ? 'BARU_DILAPORKAN'
        : 'DALAM_PEMERIKSAAN'
      : 'SELESAI';
    incidents.push({
      id: incId,
      incidentCode: `TMN-${String(idx + 1).padStart(3, '0')}`,
      detectedAt: `${detDate}T09:15:00Z`,
      areaId: tpl.area,
      category: tpl.cat,
      title: tpl.title,
      description: `${tpl.title}. Tercatat saat pemeriksaan operasional harian di Bogor (data simulasi).`,
      riskLevel: tpl.risk,
      affectedPlants: tpl.risk === 'TINGGI' ? 60 : tpl.risk === 'SEDANG' ? 25 : 8,
      reporterId: 'staff-op-1',
      responsibleId: idx % 2 === 0 ? 'staff-op-1' : 'staff-op-2',
      correctiveAction: tpl.open ? 'Sedang ditindaklanjuti sesuai prosedur.' : 'Sudah diperbaiki dan diverifikasi.',
      deadlineDate: addCalendarDays(detDate, tpl.risk === 'TINGGI' ? 1 : 3),
      resolvedAt: tpl.open ? undefined : `${addCalendarDays(detDate, 1)}T16:00:00Z`,
      status,
      createdAt: `${detDate}T09:15:00Z`,
      updatedAt: nowIso,
    });
    incidentHistory.push({
      id: `inh-${idx + 1}-1`,
      incidentId: incId,
      actorId: 'staff-op-1',
      fromStatus: null,
      toStatus: 'BARU_DILAPORKAN',
      note: 'Temuan dilaporkan oleh petugas lapangan.',
      createdAt: `${detDate}T09:15:00Z`,
    });
    if (status !== 'BARU_DILAPORKAN') {
      incidentHistory.push({
        id: `inh-${idx + 1}-2`,
        incidentId: incId,
        actorId: 'staff-manager',
        fromStatus: 'BARU_DILAPORKAN',
        toStatus: status,
        note: tpl.open ? 'Ditugaskan untuk pemeriksaan segera.' : 'Masalah selesai dan telah diverifikasi manajer.',
        createdAt: `${detDate}T14:00:00Z`,
      });
    }
  });

  // 8. Tasks (24)
  const taskTitles = [
    'Monitoring pagi area A, C, D',
    'Monitoring sore area A, C, D',
    'Pembersihan filter pompa tandon C1',
    'Kalibrasi alat pH meter',
    'Pemeriksaan stok nutrisi AB Mix',
    'Persiapan panen meja siap panen',
    'Pembersihan gully setelah panen',
    'Pemeriksaan meja persemaian B7 & B8',
  ];
  const tasks: FarmTask[] = Array.from({ length: 24 }, (_, idx) => {
    const dueOffset = idx < 3 ? -1 : idx < 8 ? 0 : idx - 6;
    const dueDate = addCalendarDays(todayJakarta, dueOffset);
    const status = idx < 3 ? 'BELUM_DIKERJAKAN' : idx >= 14 ? 'SELESAI' : idx % 3 === 0 ? 'SEDANG_DIKERJAKAN' : 'BELUM_DIKERJAKAN';
    return {
      id: `task-${idx + 1}`,
      taskCode: `TGS-${String(idx + 1).padStart(3, '0')}`,
      title: taskTitles[idx % taskTitles.length],
      description: 'Tugas operasional terjadwal (data simulasi).',
      areaId: prodAreas[idx % prodAreas.length]?.id,
      assignedToId: idx % 2 === 0 ? 'staff-op-1' : 'staff-op-2',
      startDate: addCalendarDays(dueDate, -1),
      dueDate,
      priority: idx % 4 === 0 ? 'TINGGI' : idx % 2 === 0 ? 'SEDANG' : 'RENDAH',
      status,
      isRecurring: idx < 4,
      recurrenceKey: idx < 4 ? `rec-${todayJakarta}-${idx}` : undefined,
      completedAt: status === 'SELESAI' ? `${dueDate}T15:00:00Z` : undefined,
      createdAt: `${addCalendarDays(dueDate, -2)}T07:00:00Z`,
      updatedAt: nowIso,
    };
  });

  // 9. Suppliers
  const suppliers: Supplier[] = [
    { id: 'sup-1', name: 'CV Agro Tani Mandiri', contactPerson: 'Hendra', phone: '0811-0001-1101', category: 'Nutrisi & Benih', isActive: true, createdAt: nowIso },
    { id: 'sup-2', name: 'Toko Kemasan Sejahtera', contactPerson: 'Dewi', phone: '0811-0001-1102', category: 'Kemasan', isActive: true, createdAt: nowIso },
    { id: 'sup-3', name: 'Bogor Hydro Teknik', contactPerson: 'Rizal', phone: '0811-0001-1103', category: 'Pompa & Pipa', isActive: true, createdAt: nowIso },
    { id: 'sup-4', name: 'PD Media Tanam Nusantara', contactPerson: 'Tono', phone: '0811-0001-1104', category: 'Rockwool & Net Pot', isActive: true, createdAt: nowIso },
  ];

  // 10. Inventory Items (18) & Movements
  const invDefs: Array<Omit<InventoryItem, 'createdAt' | 'updatedAt' | 'isActive'>> = [
    { id: 'inv-1', sku: 'BNH-BYH', name: 'Benih Bayam Hijau', category: 'BENIH', unit: 'pack', openingBalance: 20, currentStock: 14, minStock: 5, storageLocation: 'Gudang Utara Rak A', supplierId: 'sup-1', purchasePriceIdr: 35000, lotNumber: 'B-2026-01' },
    { id: 'inv-2', sku: 'BNH-BYM', name: 'Benih Bayam Merah', category: 'BENIH', unit: 'pack', openingBalance: 15, currentStock: 9, minStock: 5, storageLocation: 'Gudang Utara Rak A', supplierId: 'sup-1', purchasePriceIdr: 38000 },
    { id: 'inv-3', sku: 'BNH-KNG', name: 'Benih Kangkung Bangkok', category: 'BENIH', unit: 'pack', openingBalance: 25, currentStock: 18, minStock: 8, storageLocation: 'Gudang Utara Rak A', supplierId: 'sup-1', purchasePriceIdr: 28000 },
    { id: 'inv-4', sku: 'BNH-SLR', name: 'Benih Lollo Rossa', category: 'BENIH', unit: 'pack', openingBalance: 12, currentStock: 3, minStock: 5, storageLocation: 'Gudang Utara Rak A', supplierId: 'sup-1', purchasePriceIdr: 65000 },
    { id: 'inv-5', sku: 'BNH-SKH', name: 'Benih SKH Hijau', category: 'BENIH', unit: 'pack', openingBalance: 12, currentStock: 8, minStock: 4, storageLocation: 'Gudang Utara Rak A', supplierId: 'sup-1', purchasePriceIdr: 62000 },
    { id: 'inv-6', sku: 'NTR-A10', name: 'Nutrisi AB Mix — Stok A', category: 'NUTRISI_A', unit: 'liter', openingBalance: 40, currentStock: 9, minStock: 15, storageLocation: 'Gudang Utara Rak B', supplierId: 'sup-1', purchasePriceIdr: 55000 },
    { id: 'inv-7', sku: 'NTR-B10', name: 'Nutrisi AB Mix — Stok B', category: 'NUTRISI_B', unit: 'liter', openingBalance: 40, currentStock: 11, minStock: 15, storageLocation: 'Gudang Utara Rak B', supplierId: 'sup-1', purchasePriceIdr: 55000 },
    { id: 'inv-8', sku: 'RCK-SLB', name: 'Rockwool Slab 1m', category: 'ROCKWOOL', unit: 'lembar', openingBalance: 60, currentStock: 42, minStock: 20, storageLocation: 'Gudang Utara Rak C', supplierId: 'sup-4', purchasePriceIdr: 42000 },
    { id: 'inv-9', sku: 'NTP-005', name: 'Net Pot 5 cm', category: 'NET_POT', unit: 'pcs', openingBalance: 1500, currentStock: 1240, minStock: 500, storageLocation: 'Gudang Utara Rak C', supplierId: 'sup-4', purchasePriceIdr: 650 },
    { id: 'inv-10', sku: 'KMS-250', name: 'Plastik Gusset 250g', category: 'KEMASAN', unit: 'pack', openingBalance: 30, currentStock: 19, minStock: 10, storageLocation: 'Area Packing', supplierId: 'sup-2', purchasePriceIdr: 45000 },
    { id: 'inv-11', sku: 'KMS-500', name: 'Plastik Gusset 500g', category: 'KEMASAN', unit: 'pack', openingBalance: 20, currentStock: 7, minStock: 8, storageLocation: 'Area Packing', supplierId: 'sup-2', purchasePriceIdr: 52000 },
    { id: 'inv-12', sku: 'KMS-LBL', name: 'Stiker Label PagiFarm', category: 'KEMASAN', unit: 'pcs', openingBalance: 2000, currentStock: 1150, minStock: 500, storageLocation: 'Area Packing', supplierId: 'sup-2', purchasePriceIdr: 250 },
    { id: 'inv-13', sku: 'KBR-H2O', name: 'Hidrogen Peroksida Food Grade', category: 'KEBERSIHAN', unit: 'botol', openingBalance: 10, currentStock: 6, minStock: 3, storageLocation: 'Gudang Utara Rak D', supplierId: 'sup-1', purchasePriceIdr: 48000 },
    { id: 'inv-14', sku: 'PMP-105', name: 'Pompa Celup 105W', category: 'POMPA', unit: 'pcs', openingBalance: 4, currentStock: 2, minStock: 2, storageLocation: 'Gudang Utara Rak E', supplierId: 'sup-3', purchasePriceIdr: 485000 },
    { id: 'inv-15', sku: 'SKC-VAL', name: 'Ball Valve PVC 1 inch', category: 'SUKU_CADANG', unit: 'pcs', openingBalance: 15, currentStock: 11, minStock: 5, storageLocation: 'Gudang Utara Rak E', supplierId: 'sup-3', purchasePriceIdr: 24000 },
    { id: 'inv-16', sku: 'PRL-PHM', name: 'pH Meter Digital', category: 'PERALATAN', unit: 'pcs', openingBalance: 3, currentStock: 3, minStock: 1, storageLocation: 'Kantor', supplierId: 'sup-3', purchasePriceIdr: 185000 },
    { id: 'inv-17', sku: 'HSL-SLR', name: 'Sayuran Siap Jual (Selada)', category: 'HASIL_PANEN', unit: 'kg', openingBalance: 18, currentStock: 24.5, minStock: 10, storageLocation: 'Chiller Packing', purchasePriceIdr: 0 },
    { id: 'inv-18', sku: 'HSL-SYN', name: 'Sayuran Siap Jual (Bayam/Kangkung)', category: 'HASIL_PANEN', unit: 'kg', openingBalance: 22, currentStock: 31.2, minStock: 10, storageLocation: 'Chiller Packing', purchasePriceIdr: 0 },
  ];

  const inventoryItems: InventoryItem[] = invDefs.map((d) => ({
    ...d,
    isActive: true,
    createdAt: addCalendarDays(todayJakarta, -180) + 'T00:00:00Z',
    updatedAt: nowIso,
  }));

  const inventoryMovements: InventoryMovement[] = invDefs.map((d, i) => {
    const diff = d.currentStock - d.openingBalance;
    return {
      id: `mov-init-${i + 1}`,
      itemId: d.id,
      movementDate: addCalendarDays(todayJakarta, -7),
      type: diff >= 0 ? 'HARVEST_RECEIPT' : 'OPERATIONAL_USE',
      quantity: Math.abs(diff),
      direction: diff >= 0 ? 'IN' : 'OUT',
      actorId: 'staff-op-1',
      notes: 'Mutasi ringkasan simulasi untuk sinkronisasi saldo.',
      createdAt: addCalendarDays(todayJakarta, -7) + 'T09:00:00Z',
    };
  });

  // 11. Purchases (6)
  const purchases: Purchase[] = Array.from({ length: 6 }, (_, idx) => {
    const sup = suppliers[idx % suppliers.length];
    const inv = inventoryItems[(idx * 2) % 10];
    const qty = 5 + idx * 2;
    const subtotal = qty * inv.purchasePriceIdr;
    const pDate = addCalendarDays(todayJakarta, -(idx * 18 + 5));
    return {
      id: `pur-${idx + 1}`,
      purchaseCode: `PMB-${String(idx + 1).padStart(3, '0')}`,
      supplierId: sup.id,
      purchaseDate: pDate,
      receivedDate: addCalendarDays(pDate, 1),
      items: [
        {
          inventoryItemId: inv.id,
          itemName: inv.name,
          quantity: qty,
          unit: inv.unit,
          unitPriceIdr: inv.purchasePriceIdr,
          subtotalIdr: subtotal,
        },
      ],
      discountIdr: 0,
      additionalCostIdr: 15000,
      totalIdr: subtotal + 15000,
      paymentStatus: idx === 0 ? 'BELUM_DIBAYAR' : 'LUNAS',
      paidAmountIdr: idx === 0 ? 0 : subtotal + 15000,
      inventoryReceived: true,
      idempotencyKey: `idem-pur-${idx + 1}`,
      createdById: 'staff-finance',
      createdAt: pDate + 'T10:00:00Z',
    };
  });

  // 12. Packing Batches (10)
  const packingBatches: PackingBatch[] = harvestRecords.slice(0, 10).map((hrv, idx) => {
    const packSize = [200, 250, 500][idx % 3];
    const packCount = Math.floor((hrv.saleableWeightGrams * 0.85) / packSize);
    const packedGrams = packCount * packSize;
    const lossGrams = Math.round(hrv.saleableWeightGrams * 0.02);
    const remainingGrams = Math.max(0, hrv.saleableWeightGrams - packedGrams - lossGrams);
    return {
      id: `pck-${idx + 1}`,
      packingCode: `KMS-${String(idx + 1).padStart(3, '0')}`,
      harvestRecordId: hrv.id,
      cropVarietyId: hrv.cropVarietyId,
      packingDate: hrv.harvestDate,
      availableInputGrams: hrv.saleableWeightGrams,
      packSizeGrams: packSize,
      packCount,
      packedWeightGrams: packedGrams,
      remainingWeightGrams: remainingGrams,
      lossWeightGrams: lossGrams,
      responsibleId: 'staff-op-2',
      createdAt: hrv.harvestDate + 'T11:00:00Z',
    };
  });

  // 13. Fictional Customers (9)
  const customers: Customer[] = [
    { id: 'cust-1', customerCode: 'PLG-001', name: 'Restoran Hijau Asri (Demo)', category: 'RESTORAN', contactPerson: 'Ibu Maya', phone: '0856-0000-0101', address: 'Jl. Pajajaran No. 12, Bogor', paymentTermsDays: 14, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-2', customerCode: 'PLG-002', name: 'Kafe Kebun Pagi (Demo)', category: 'KAFE', contactPerson: 'Andi', phone: '0856-0000-0102', address: 'Jl. Suryakencana, Bogor', paymentTermsDays: 7, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-3', customerCode: 'PLG-003', name: 'Segar Mart Bogor (Demo)', category: 'SUPERMARKET', contactPerson: 'Heri', phone: '0856-0000-0103', address: 'Jl. Sholeh Iskandar, Bogor', paymentTermsDays: 30, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-4', customerCode: 'PLG-004', name: 'Warung Organik Cimahpar (Demo)', category: 'RETAIL', contactPerson: 'Sari', phone: '0856-0000-0104', address: 'Cimahpar, Bogor Utara', paymentTermsDays: 0, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-5', customerCode: 'PLG-005', name: 'Distributor Sayur Prima (Demo)', category: 'DISTRIBUTOR', contactPerson: 'Bambang', phone: '0856-0000-0105', address: 'Dramaga, Bogor', paymentTermsDays: 14, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-6', customerCode: 'PLG-006', name: 'Bistro Daun Muda (Demo)', category: 'RESTORAN', contactPerson: 'Lina', phone: '0856-0000-0106', address: 'Sentul City, Bogor', paymentTermsDays: 14, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-7', customerCode: 'PLG-007', name: 'Reseller Sehat Bersama (Demo)', category: 'RESELLER', contactPerson: 'Riko', phone: '0856-0000-0107', address: 'Tanah Sareal, Bogor', paymentTermsDays: 7, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-8', customerCode: 'PLG-008', name: 'Hotel Taman Sejuk (Demo)', category: 'RESTORAN', contactPerson: 'Fajar', phone: '0856-0000-0108', address: 'Puncak, Bogor', paymentTermsDays: 30, isActive: true, createdAt: nowIso, updatedAt: nowIso },
    { id: 'cust-9', customerCode: 'PLG-009', name: 'Kedai Salad Kota (Demo)', category: 'KAFE', contactPerson: 'Tia', phone: '0856-0000-0109', address: 'Bogor Tengah', paymentTermsDays: 7, isActive: true, createdAt: nowIso, updatedAt: nowIso },
  ];

  // 14. Sales Orders (34), Invoices & Payments
  const salesOrders: SalesOrder[] = [];
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  const financialAccounts: FinancialAccount[] = [
    { id: 'acc-cash', name: 'Kas Tunai Kebun', type: 'KAS_TUNAI', openingBalanceIdr: 3500000, isActive: true },
    { id: 'acc-bank', name: 'Rekening Bank Operasional', type: 'REKENING_BANK', openingBalanceIdr: 18500000, isActive: true },
    { id: 'acc-qris', name: 'Saldo QRIS / E-Wallet', type: 'EWALLET', openingBalanceIdr: 1200000, isActive: true },
  ];

  const cashTransactions: CashTransaction[] = [];
  let txSeq = 1;

  for (let i = 0; i < 34; i++) {
    const cust = customers[i % customers.length];
    const crop = crops[i % crops.length];
    const orderDate = addCalendarDays(todayJakarta, -(i * 7 + 1));
    const deliveryDate = addCalendarDays(orderDate, 1);
    const qtyKg = Number((5 + rng() * 18).toFixed(1));
    const pricePerKg = crop.category.includes('Premium') ? 45000 : crop.cropName === 'Selada' ? 38000 : 28000;
    const subtotal = Math.round(qtyKg * pricePerKg);
    const deliveryFee = cust.paymentTermsDays > 0 ? 20000 : 0;
    const total = subtotal + deliveryFee;
    const isUnpaid = i === 0 || i === 3;
    const isPartial = i === 1 || i === 5;
    const paidAmount = isUnpaid ? 0 : isPartial ? Math.round(total * 0.5) : total;
    const dueDate = addCalendarDays(orderDate, cust.paymentTermsDays || 7);
    const paymentStatus = isUnpaid
      ? dueDate < todayJakarta
        ? 'JATUH_TEMPO'
        : 'BELUM_DIBAYAR'
      : isPartial
      ? 'DIBAYAR_SEBAGIAN'
      : 'LUNAS';

    const orderId = `ord-${i + 1}`;
    const invId = `inv-ar-${i + 1}`;
    salesOrders.push({
      id: orderId,
      orderCode: `PJL-${String(i + 1).padStart(3, '0')}`,
      customerId: cust.id,
      orderDate,
      deliveryDate,
      items: [
        {
          cropVarietyId: crop.id,
          productName: crop.varietyName,
          quantityKg: qtyKg,
          unitPriceIdr: pricePerKg,
          subtotalIdr: subtotal,
        },
      ],
      discountIdr: 0,
      deliveryFeeIdr: deliveryFee,
      totalIdr: total,
      paymentTermsDays: cust.paymentTermsDays,
      orderStatus: i < 2 ? 'DIKIRIM' : 'SELESAI',
      paymentStatus,
      inventoryDispatched: true,
      createdById: 'staff-marketing',
      createdAt: orderDate + 'T08:00:00Z',
      updatedAt: nowIso,
    });

    invoices.push({
      id: invId,
      invoiceNumber: `INV-2026-${String(i + 1).padStart(4, '0')}`,
      salesOrderId: orderId,
      customerId: cust.id,
      invoiceDate: orderDate,
      dueDate,
      originalAmountIdr: total,
      paidAmountIdr: paidAmount,
      creditAmountIdr: 0,
      createdAt: orderDate + 'T08:30:00Z',
      updatedAt: nowIso,
    });

    if (paidAmount > 0) {
      const payDate = addCalendarDays(orderDate, isPartial ? 2 : Math.min(3, cust.paymentTermsDays || 1));
      const safePayDate = payDate <= todayJakarta ? payDate : todayJakarta;
      const method = i % 3 === 0 ? 'TUNAI' : i % 3 === 1 ? 'TRANSFER_BANK' : 'QRIS';
      const accId = method === 'TUNAI' ? 'acc-cash' : method === 'QRIS' ? 'acc-qris' : 'acc-bank';
      payments.push({
        id: `pay-${i + 1}`,
        paymentCode: `BYR-${String(i + 1).padStart(3, '0')}`,
        invoiceId: invId,
        customerId: cust.id,
        paymentDate: safePayDate,
        amountIdr: paidAmount,
        method,
        cashAccountId: accId,
        idempotencyKey: `idem-pay-${i + 1}`,
        recordedById: 'staff-finance',
        createdAt: safePayDate + 'T10:00:00Z',
      });

      cashTransactions.push({
        id: `tx-${txSeq}`,
        transactionCode: `KAS-${String(txSeq).padStart(4, '0')}`,
        transactionDate: safePayDate,
        type: 'PEMASUKAN',
        category: 'Penjualan sayuran',
        description: `Pembayaran INV-2026-${String(i + 1).padStart(4, '0')} (${cust.name})`,
        amountIdr: paidAmount,
        accountId: accId,
        paymentMethod: method,
        customerId: cust.id,
        invoiceId: invId,
        responsibleId: 'staff-finance',
        approvalStatus: 'DISETUJUI',
        createdAt: safePayDate + 'T10:00:00Z',
      });
      txSeq++;
    }
  }

  // 15. Additional operational expenses, income, owner contributions, internal transfers -> > 110 total cash transactions
  const expenseDefs = [
    { cat: 'Nutrisi', min: 165000, max: 350000, desc: 'Pembelian nutrisi AB Mix' },
    { cat: 'Benih', min: 95000, max: 220000, desc: 'Pembelian benih sayuran' },
    { cat: 'Listrik', min: 380000, max: 620000, desc: 'Token listrik operasional kebun' },
    { cat: 'Kemasan', min: 120000, max: 260000, desc: 'Plastik gusset & stiker label' },
    { cat: 'Tenaga kerja', min: 450000, max: 900000, desc: 'Upah operasional harian' },
    { cat: 'Transportasi', min: 75000, max: 185000, desc: 'BBM pengiriman pesanan Bogor' },
    { cat: 'Perawatan', min: 60000, max: 240000, desc: 'Perawatan instalasi & pompa' },
    { cat: 'Media tanam', min: 110000, max: 250000, desc: 'Rockwool & net pot' },
  ];

  for (let i = 0; i < 74; i++) {
    const def = pick(rng, expenseDefs);
    const txDate = addCalendarDays(todayJakarta, -(i * 3 + 1));
    const amt = Math.round((def.min + rng() * (def.max - def.min)) / 1000) * 1000;
    cashTransactions.push({
      id: `tx-${txSeq}`,
      transactionCode: `KAS-${String(txSeq).padStart(4, '0')}`,
      transactionDate: txDate,
      type: 'PENGELUARAN',
      category: def.cat,
      description: `${def.desc} (simulasi)`,
      amountIdr: amt,
      accountId: i % 4 === 0 ? 'acc-cash' : 'acc-bank',
      paymentMethod: i % 4 === 0 ? 'TUNAI' : 'TRANSFER_BANK',
      responsibleId: 'staff-finance',
      approvalStatus: 'DISETUJUI',
      createdAt: txDate + 'T11:00:00Z',
    });
    txSeq++;
  }

  // Add 3 owner contributions, 2 owner withdrawals, 3 internal transfers
  for (let i = 0; i < 3; i++) {
    const d = addCalendarDays(todayJakarta, -(i * 90 + 20));
    cashTransactions.push({
      id: `tx-${txSeq}`,
      transactionCode: `KAS-${String(txSeq).padStart(4, '0')}`,
      transactionDate: d,
      type: 'SETORAN_MODAL',
      category: 'Setoran modal',
      description: 'Tambahan modal kerja pemilik (simulasi)',
      amountIdr: 5000000,
      accountId: 'acc-bank',
      paymentMethod: 'TRANSFER_BANK',
      responsibleId: 'staff-owner',
      approvalStatus: 'DISETUJUI',
      createdAt: d + 'T09:00:00Z',
    });
    txSeq++;
  }

  for (let i = 0; i < 2; i++) {
    const d = addCalendarDays(todayJakarta, -(i * 60 + 15));
    cashTransactions.push({
      id: `tx-${txSeq}`,
      transactionCode: `KAS-${String(txSeq).padStart(4, '0')}`,
      transactionDate: d,
      type: 'PENARIKAN_PEMILIK',
      category: 'Penarikan pemilik',
      description: 'Prive pemilik (simulasi)',
      amountIdr: 1500000,
      accountId: 'acc-bank',
      paymentMethod: 'TRANSFER_BANK',
      responsibleId: 'staff-owner',
      approvalStatus: 'DISETUJUI',
      createdAt: d + 'T16:00:00Z',
    });
    txSeq++;
  }

  for (let i = 0; i < 3; i++) {
    const d = addCalendarDays(todayJakarta, -(i * 30 + 10));
    cashTransactions.push({
      id: `tx-${txSeq}`,
      transactionCode: `KAS-${String(txSeq).padStart(4, '0')}`,
      transactionDate: d,
      type: 'TRANSFER_INTERNAL',
      category: 'Transfer internal',
      description: 'Tarik tunai dari bank ke kas kebun',
      amountIdr: 1000000,
      accountId: 'acc-bank',
      destinationAccountId: 'acc-cash',
      paymentMethod: 'TRANSFER_BANK',
      responsibleId: 'staff-finance',
      approvalStatus: 'DISETUJUI',
      createdAt: d + 'T13:00:00Z',
    });
    txSeq++;
  }

  // Sort transactions newest first
  cashTransactions.sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));

  // 16. Settings
  const settings: AppSettings = {
    id: 'default',
    farmName: 'PagiFarm Bogor',
    farmLocation: 'Bogor, Jawa Barat, Indonesia',
    approachingHarvestDays: 3,
    defaultSurvivalPct: 92,
    defaultLossPct: 5,
    monitoringPhMin: 5.5,
    monitoringPhMax: 6.5,
    monitoringPpmMin: 800,
    monitoringPpmMax: 1200,
    monitoringTempMax: 29,
    updatedAt: nowIso,
  };

  // 17. Notifications from deterministic alerts
  const alerts = buildOperationalAlerts({
    todayJakarta,
    areas,
    plantingCycles,
    monitoringLogs,
    incidents,
    tasks,
    inventoryItems,
    invoices,
    approachingHarvestDays: settings.approachingHarvestDays,
  });

  const notifications: AppNotification[] = alerts.map((a, idx) => ({
    id: `notif-${idx + 1}`,
    type:
      a.id === 'alert-overdue-harvest'
        ? 'HARVEST_OVERDUE'
        : a.id === 'alert-incomplete-forecast'
        ? 'DATA_INCOMPLETE'
        : a.id === 'alert-high-incident'
        ? 'INCIDENT_HIGH'
        : a.id === 'alert-monitoring-missing'
        ? 'MONITORING_MISSING'
        : a.id === 'alert-overdue-tasks'
        ? 'TASK_OVERDUE'
        : a.id === 'alert-low-stock'
        ? 'LOW_STOCK'
        : a.id === 'alert-overdue-invoices'
        ? 'INVOICE_OVERDUE'
        : 'DATA_INCOMPLETE',
    title: a.title,
    message: a.detail,
    linkPath: a.linkPath,
    isRead: false,
    dedupKey: `${a.id}-${todayJakarta}`,
    createdAt: nowIso,
  }));

  // 18. Initial Audit Logs
  const auditLogs: AuditLog[] = [
    {
      id: 'audit-1',
      actorId: 'staff-owner',
      actorName: 'Budi Santoso (Demo)',
      actorRole: 'OWNER',
      action: 'SEED_DEMO_DATA',
      entityType: 'system',
      entityId: 'demo',
      summary: 'Data simulasi awal PagiFarm OS berhasil dimuat ke penyimpanan lokal.',
      createdAt: nowIso,
    },
  ];

  return {
    staff,
    areas,
    crops,
    nurseryBatches,
    plantingCycles,
    harvestRecords,
    monitoringLogs,
    incidents,
    incidentHistory,
    tasks,
    inventoryItems,
    inventoryMovements,
    suppliers,
    purchases,
    packingBatches,
    customers,
    salesOrders,
    invoices,
    payments,
    financialAccounts,
    cashTransactions,
    notifications,
    auditLogs,
    settings,
  };
}
