import { waterProblems } from './waterLimits';
import type {
  CropVariety,
  FarmTask,
  GrowingArea,
  Incident,
  InventoryItem,
  Invoice,
  MonitoringLog,
  PlantingCycle,
} from '@/types/entities';
import {
  areaNeedsCheck,
  calculateOutstandingReceivable,
  classifyHarvestReadiness,
} from './calculations';

export interface IntelligenceAlert {
  id: string;
  severity: 'danger' | 'warning' | 'info';
  title: string;
  detail: string;
  linkPath: string;
  category: string;
}

/**
 * Mesin rekomendasi & peringatan deterministik berbasis aturan transparan (tanpa AI).
 */
export function buildOperationalAlerts(params: {
  todayJakarta: string;
  areas: GrowingArea[];
  plantingCycles: PlantingCycle[];
  monitoringLogs: MonitoringLog[];
  incidents: Incident[];
  tasks: FarmTask[];
  inventoryItems: InventoryItem[];
  invoices: Invoice[];
  approachingHarvestDays?: number;
  /** Diisi bila batas aman air boleh dipakai untuk peringatan. */
  crops?: CropVariety[];
}): IntelligenceAlert[] {
  const alerts: IntelligenceAlert[] = [];
  const {
    todayJakarta,
    areas,
    plantingCycles,
    monitoringLogs,
    incidents,
    tasks,
    inventoryItems,
    invoices,
    approachingHarvestDays = 3,
  } = params;

  const activeCycles = plantingCycles.filter(
    (c) => !c.isArchived && c.status !== 'SELESAI' && c.status !== 'GAGAL'
  );

  // 1. Jadwal panen terlewati
  const overdueHarvests = activeCycles.filter(
    (c) =>
      classifyHarvestReadiness(c.originalEstimatedHarvestDate, todayJakarta, approachingHarvestDays) ===
      'overdue'
  );
  if (overdueHarvests.length > 0) {
    alerts.push({
      id: 'alert-overdue-harvest',
      severity: 'danger',
      title: `${overdueHarvests.length} siklus melewati jadwal panen`,
      detail: 'Tinjau realisasi panen dan perbarui status siklus yang tertunda.',
      linkPath: '/estimasi-panen',
      category: 'Panen',
    });
  }

  // 2. Data estimasi belum lengkap
  const incompleteForecasts = activeCycles.filter((c) => !c.forecastComplete);
  if (incompleteForecasts.length > 0) {
    alerts.push({
      id: 'alert-incomplete-forecast',
      severity: 'warning',
      title: `${incompleteForecasts.length} siklus memiliki data estimasi belum lengkap`,
      detail: 'Lengkapi parameter bobot target, daya hidup, atau durasi panen.',
      linkPath: '/penanaman',
      category: 'Data',
    });
  }

  // 3. Temuan berisiko tinggi belum selesai
  const highIncidents = incidents.filter((i) => i.status !== 'SELESAI' && i.riskLevel === 'TINGGI');
  if (highIncidents.length > 0) {
    alerts.push({
      id: 'alert-high-incident',
      severity: 'danger',
      title: `${highIncidents.length} temuan berisiko tinggi belum selesai`,
      detail: highIncidents.map((i) => i.title).slice(0, 2).join('; '),
      linkPath: '/temuan',
      category: 'Temuan',
    });
  }

  // 4. Monitoring hari ini belum lengkap
  const todayLogs = monitoringLogs.filter((l) => l.inspectionDate === todayJakarta);
  const occupiedAreas = areas.filter((a) => !a.isArchived && a.occupiedHoles > 0);
  if (occupiedAreas.length > 0 && todayLogs.length === 0) {
    alerts.push({
      id: 'alert-monitoring-missing',
      severity: 'warning',
      title: 'Monitoring harian hari ini belum tercatat',
      detail: 'Belum ada pemeriksaan shift pagi atau sore untuk tanggal berjalan.',
      linkPath: '/monitoring',
      category: 'Monitoring',
    });
  }

  const water = params.crops ? waterProblems({ areas, cycles: plantingCycles, crops: params.crops, logs: monitoringLogs }, todayJakarta) : [];
  if (water.length) alerts.push({ id: 'alert-water-limits', severity: 'danger', title: `pH atau PPM di luar batas aman di ${water.length} meja`, detail: water.slice(0, 3).map(w => `${w.code}: ${w.text}`).join(' · ') + (water.length > 3 ? ` · dan ${water.length - 3} meja lain` : ''), linkPath: water.length === 1 ? '/meja/' + encodeURIComponent(water[0].areaId) : '/monitoring', category: 'Air' });

  // 5. Tugas terlambat
  const overdueTasks = tasks.filter(
    (t) =>
      t.status !== 'SELESAI' && t.status !== 'DIBATALKAN' && t.dueDate < todayJakarta
  );
  if (overdueTasks.length > 0) {
    alerts.push({
      id: 'alert-overdue-tasks',
      severity: 'warning',
      title: `${overdueTasks.length} tugas tim melewati tenggat`,
      detail: 'Perlu penjadwalan ulang atau verifikasi penyelesaian.',
      linkPath: '/tugas',
      category: 'Tugas',
    });
  }

  // 6. Persediaan di bawah batas minimum
  const lowStock = inventoryItems.filter(
    (item) => item.isActive && !item.stockInitializationPending && item.currentStock <= item.minStock
  );
  if (lowStock.length > 0) {
    alerts.push({
      id: 'alert-low-stock',
      severity: 'warning',
      title: `${lowStock.length} item persediaan berada di bawah batas minimum`,
      detail: lowStock.map((i) => i.name).slice(0, 3).join(', '),
      linkPath: '/persediaan',
      category: 'Persediaan',
    });
  }

  // 7. Piutang melewati jatuh tempo
  const overdueInvoices = invoices.filter(
    (inv) => calculateOutstandingReceivable(inv) > 0 && (inv.dpDueDate&&inv.paidAmountIdr<(inv.dpRequiredIdr??0)?inv.dpDueDate:inv.dueDate) < todayJakarta
  );
  if (overdueInvoices.length > 0) {
    alerts.push({
      id: 'alert-overdue-invoices',
      severity: 'danger',
      title: `${overdueInvoices.length} faktur piutang telah jatuh tempo`,
      detail: 'Tindak lanjuti penagihan kepada pelanggan terkait.',
      linkPath: '/piutang',
      category: 'Keuangan',
    });
  }

  // 8. Area belum terverifikasi
  const unverifiedAreas = areas.filter((a) => !a.isArchived && a.areaFunction !== 'support' && areaNeedsCheck(a));
  if (unverifiedAreas.length > 0) {
    alerts.push({
      id: 'alert-unverified-areas',
      severity: 'info',
      title: `${unverifiedAreas.length} meja belum terverifikasi`,
      detail: 'Kapasitas area yang belum terverifikasi tidak dihitung dalam total operasional.',
      linkPath: '/area-tanam',
      category: 'Data',
    });
  }

  return alerts;
}
