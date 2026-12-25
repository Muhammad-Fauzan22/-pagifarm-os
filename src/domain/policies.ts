import type { UserRole } from '@/types/entities';

export type Permission =
  | 'notifications.view'
  | 'notifications.create'
  | 'agenda.manage'
  | 'training.view'
  | 'training.manage'
  | 'dashboard.view'
  | 'map.view'
  | 'areas.manage'
  | 'crops.manage'
  | 'nursery.manage'
  | 'planting.view'
  | 'planting.manage'
  | 'forecast.view'
  | 'harvest.view'
  | 'harvest.record'
  | 'monitoring.record'
  | 'incidents.view'
  | 'incidents.manage'
  | 'tasks.view'
  | 'tasks.manage'
  | 'inventory.view'
  | 'inventory.manage'
  | 'purchasing.manage'
  | 'packing.manage'
  | 'customers.view'
  | 'customers.manage'
  | 'sales.view'
  | 'sales.manage'
  | 'receivables.view'
  | 'receivables.manage'
  | 'finance.view'
  | 'finance.manage'
  | 'reports.view'
  | 'reports.export_finance'
  | 'audit.view'
  | 'users.manage'
  | 'cms.manage'
  | 'settings.manage'
  | 'import.manage';

/** Hak ini baru berlaku bersama pagifarm-api versi 19, supaya menu tidak terbuka selagi server masih menolaknya. */
const SERVER_19 = import.meta.env.VITE_DATA_MODE !== 'supabase' || Number(import.meta.env.VITE_SERVER_READY) >= 19;
const MANAGER_COMMERCE: Permission[] = ['customers.view', 'customers.manage', 'sales.view', 'sales.manage', 'training.view', 'training.manage'];

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  OWNER: [
    'notifications.view', 'notifications.create', 'agenda.manage', 'training.view', 'training.manage',
    'dashboard.view',
    'map.view',
    'areas.manage',
    'crops.manage',
    'nursery.manage',
    'planting.view',
    'planting.manage',
    'forecast.view',
    'harvest.view',
    'harvest.record',
    'monitoring.record',
    'incidents.view',
    'incidents.manage',
    'tasks.view',
    'tasks.manage',
    'inventory.view',
    'inventory.manage',
    'purchasing.manage',
    'packing.manage',
    'customers.view',
    'customers.manage',
    'sales.view',
    'sales.manage',
    'receivables.view',
    'receivables.manage',
    'finance.view',
    'finance.manage',
    'reports.view',
    'reports.export_finance',
    'audit.view',
    'users.manage',
    'settings.manage',
    'cms.manage',
    'import.manage',
  ],
  MANAGER: [
    'notifications.view', 'agenda.manage',
    'dashboard.view',
    'map.view',
    'areas.manage',
    'crops.manage',
    'nursery.manage',
    'planting.view',
    'planting.manage',
    'forecast.view',
    'harvest.view',
    'harvest.record',
    'monitoring.record',
    'incidents.view',
    'incidents.manage',
    'tasks.view',
    'tasks.manage',
    'inventory.view',
    'inventory.manage',
    'purchasing.manage',
    'packing.manage',
    'reports.view',
    'import.manage',
    ...(SERVER_19 ? MANAGER_COMMERCE : []),
  ],
  OPERATOR: [
    'notifications.view',
    'dashboard.view',
    'map.view',
    'planting.view',
    'harvest.view',
    'harvest.record',
    'monitoring.record',
    'incidents.view',
    'tasks.view',
    'inventory.view',
    'packing.manage',
  ],
  FINANCE: [
    'notifications.view',
    'dashboard.view',
    'inventory.view',
    'purchasing.manage',
    'customers.view',
    'sales.view',
    'receivables.view',
    'receivables.manage',
    'finance.view',
    'finance.manage',
    'reports.view',
    'reports.export_finance',
    'import.manage',
  ],
  MARKETING: [
    'notifications.view',
    'dashboard.view',
    'forecast.view',
    'harvest.view',
    'inventory.view',
    'customers.view',
    'customers.manage',
    'sales.view',
    'sales.manage',
    'receivables.view',
    'reports.view',
  ],
};

export interface PermissionOverrides {
  grant?: string[];
  revoke?: string[];
}

export interface PermissionMeta {
  key: Permission;
  label: string;
  description: string;
}

export interface PermissionGroup {
  id: string;
  title: string;
  items: PermissionMeta[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  { id:'koordinasi', title:'Pemberitahuan, Agenda & Pelatihan', items:[
    {key:'notifications.view',label:'Lihat pemberitahuan',description:'Baca arahan yang ditujukan kepada akun/perannya. Atasan tetap memiliki akses pengawasan.'},
    {key:'notifications.create',label:'Buat & jadwalkan pemberitahuan',description:'Tulis, kirim, dan jadwalkan arahan; pemberian izin ini hanya oleh Pemilik.'},
    {key:'agenda.manage',label:'Kelola agenda bersama',description:'Buat dan batalkan agenda kebun; catatan personal tetap privat.'},
    {key:'training.view',label:'Lihat data pelatihan',description:'Lihat rincian pelatihan termasuk perhitungan biaya dan pendapatan.'},
    {key:'training.manage',label:'Isi & ubah data pelatihan',description:'Tambah, revisi, dan arsipkan program pelatihan.'},
  ]},
  {
    id: 'ringkasan',
    title: 'Ringkasan & Peta Kebun',
    items: [
      { key: 'dashboard.view', label: 'Lihat Beranda', description: 'Ringkasan KPI kebun harian' },
      { key: 'map.view', label: 'Lihat Peta Kebun', description: 'Akses denah interaktif & data area' },
      { key: 'areas.manage', label: 'Kelola & Verifikasi Meja', description: 'Ubah status, kapasitas, dan label fisik meja' },
    ],
  },
  {
    id: 'produksi',
    title: 'Produksi & Panen',
    items: [
      { key: 'crops.manage', label: 'Kelola Master Komoditas', description: 'Tambah/ubah varietas dan target panen' },
      { key: 'nursery.manage', label: 'Kelola Persemaian', description: 'Catat batch semai & pindah tanam' },
      { key: 'planting.view', label: 'Lihat Data Penanaman', description: 'Baca siklus tanam aktif dan riwayat' },
      { key: 'planting.manage', label: 'Kelola Penanaman', description: 'Buat dan perbarui siklus tanam' },
      { key: 'forecast.view', label: 'Lihat Estimasi Panen', description: 'Akses proyeksi panen & surplus' },
      { key: 'harvest.view', label: 'Lihat Realisasi Panen', description: 'Baca catatan hasil panen' },
      { key: 'harvest.record', label: 'Catat Realisasi Panen', description: 'Input berat bruto, layak jual, dan reject' },
      { key: 'packing.manage', label: 'Sortasi & Pengemasan', description: 'Kelola batch sortir & pack siap kirim' },
    ],
  },
  {
    id: 'operasional',
    title: 'Operasional Harian',
    items: [
      { key: 'monitoring.record', label: 'Monitoring Kebun', description: 'Catat inspeksi pH, PPM, EC, suhu, dan pompa' },
      { key: 'incidents.view', label: 'Lihat & Lapor Temuan', description: 'Baca dan buat laporan insiden lapangan' },
      { key: 'incidents.manage', label: 'Tindak Lanjut Temuan', description: 'Ubah status, PIC, dan tutup insiden' },
      { key: 'tasks.view', label: 'Lihat Tugas Tim', description: 'Baca jadwal tugas harian' },
      { key: 'tasks.manage', label: 'Kelola Tugas Tim', description: 'Buat dan tugaskan pekerjaan ke staf' },
      { key: 'inventory.view', label: 'Lihat Persediaan', description: 'Baca saldo stok gudang & nutrisi' },
      { key: 'inventory.manage', label: 'Kelola Persediaan', description: 'Catat mutasi masuk/keluar/penyesuaian stok' },
      { key: 'purchasing.manage', label: 'Kelola Pembelian', description: 'Buat PO dan penerimaan pembelian' },
    ],
  },
  {
    id: 'komersial',
    title: 'Komersial & Pelanggan',
    items: [
      { key: 'customers.view', label: 'Lihat Pelanggan', description: 'Baca direktori pelanggan' },
      { key: 'customers.manage', label: 'Kelola Pelanggan', description: 'Tambah/ubah data pelanggan' },
      { key: 'sales.view', label: 'Lihat Penjualan', description: 'Baca daftar pesanan & pengiriman' },
      { key: 'sales.manage', label: 'Kelola Penjualan', description: 'Buat dan proses order penjualan' },
      { key: 'receivables.view', label: 'Lihat Piutang', description: 'Pantau faktur belum lunas & jatuh tempo' },
      { key: 'receivables.manage', label: 'Kelola Pembayaran Piutang', description: 'Catat pelunasan faktur pelanggan' },
    ],
  },
  {
    id: 'keuangan',
    title: 'Keuangan & Arus Kas',
    items: [
      { key: 'finance.view', label: 'Lihat Data Keuangan', description: 'Akses buku kas, pemasukan, pengeluaran' },
      { key: 'finance.manage', label: 'Catat Transaksi Kas', description: 'Input transaksi dan jurnal pembalik' },
      { key: 'reports.export_finance', label: 'Ekspor Laporan Keuangan', description: 'Unduh Excel/PDF arus kas & piutang' },
    ],
  },
  {
    id: 'administrasi',
    title: 'Laporan, Audit & Sistem',
    items: [
      { key: 'reports.view', label: 'Lihat Laporan & Grafik', description: 'Akses analitik, grafik, dan ekspor operasional' },
      { key: 'import.manage', label: 'Impor Data', description: 'Unggah CSV/Excel massal' },
      { key: 'audit.view', label: 'Lihat Riwayat Aktivitas', description: 'Pantau log audit perubahan data' },
      { key: 'users.manage', label: 'Manajemen Pengguna', description: 'Buat akun, ubah peran, atur kuasa akses' },
      {key:'cms.manage',label:'Kelola draf website',description:'Edit konten publik di draf. Hanya Pemilik yang bisa menayangkan.'},
      { key: 'settings.manage', label: 'Pengaturan Sistem', description: 'Ubah parameter ambang monitoring & profil kebun' },
    ],
  },
];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

export function hasPermission(
  role: UserRole,
  permission: Permission,
  financeDelegated = false,
  overrides?: PermissionOverrides
): boolean {
  if (role === 'OWNER' && ['notifications.view','notifications.create','agenda.manage','training.view','training.manage'].includes(permission)) return true;
  if (overrides?.revoke?.includes(permission)) {
    return false;
  }
  if (overrides?.grant?.includes(permission)) {
    return true;
  }
  if (
    role === 'MANAGER' &&
    financeDelegated &&
    (permission === 'finance.view' ||
      permission === 'receivables.view' ||
      permission === 'reports.export_finance')
  ) {
    return true;
  }
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function getRolePermissions(role: UserRole): Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function getEffectivePermissions(
  role: UserRole,
  financeDelegated = false,
  overrides?: PermissionOverrides
): Permission[] {
  return ALL_PERMISSIONS.filter((p) => hasPermission(role, p, financeDelegated, overrides));
}

export function buildPermissionOverrides(
  role: UserRole,
  selected: Permission[],
  financeDelegated = false
): PermissionOverrides | undefined {
  const base = new Set(getEffectivePermissions(role, financeDelegated));
  const next = new Set(selected);
  const grant = ALL_PERMISSIONS.filter((p) => next.has(p) && !base.has(p));
  const revoke = ALL_PERMISSIONS.filter((p) => !next.has(p) && base.has(p));
  if (grant.length === 0 && revoke.length === 0) return undefined;
  return { grant, revoke };
}
