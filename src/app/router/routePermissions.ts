import type { Permission } from '@/domain/policies';

/**
 * Single source of truth mapping every protected application route to its required RBAC permission.
 * Routes mapped to `null` are accessible to any authenticated user.
 */
export const ROUTE_PERMISSIONS: Record<string, Permission | null> = {
  '/': 'dashboard.view',
  '/peta-kebun': 'map.view',
  '/area-tanam': 'areas.manage',
  '/komoditas': 'planting.view',
  '/persemaian': 'planting.view',
  '/penanaman': 'planting.view',
  '/estimasi-panen': 'forecast.view',
  '/realisasi-panen': 'harvest.view',
  '/pengemasan': 'packing.manage',
  '/monitoring': 'monitoring.record',
  '/temuan': 'incidents.view',
  '/tugas': 'tasks.view',
  '/persediaan': 'inventory.view',
  '/pembelian': 'purchasing.manage',
  '/penjualan': 'sales.view',
  '/pelanggan': 'customers.view',
  '/piutang': 'receivables.view',
  '/pelatihan': 'training.view',
  '/kalender': 'dashboard.view',
  '/arus-kas': 'finance.view',
  '/pemasukan': 'finance.view',
  '/pengeluaran': 'finance.view',
  '/analisis-keuangan': 'finance.view',
  '/laporan': 'reports.view',
  '/impor': 'import.manage',
  '/riwayat-aktivitas': 'audit.view',
  '/pengguna': 'users.manage',
  '/website': 'cms.manage',
  '/pengaturan': 'settings.manage',
  '/pengaturan/instalasi': null,
  '/notifikasi': null,
  '/catatan': 'dashboard.view',
  '/harga': 'sales.view',
};
