import { notebookReady } from '@/app/serverReady';
import type React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Download,
  FileBarChart2,
  Flower2,
  GraduationCap,
  Grid,
  History,
  LayoutDashboard,
  LineChart,
  Map,
  Receipt,
  Scissors,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Upload,
  UserCog,
  Users,
  Wallet,
  Warehouse,
  StickyNote,
  Tags,
} from 'lucide-react';
import type { Permission } from '@/domain/policies';

export interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
  /** Kata lain yang biasa dipakai orang untuk mencari halaman ini. */
  words?: string;
}

export interface NavGroup {
  key: string;
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    key: 'ringkasan',
    title: 'RINGKASAN',
    items: [
      { label: 'Beranda', to: '/', icon: LayoutDashboard, words: 'dashboard ringkasan kalender agenda' },
      { label: 'Peta Kebun', to: '/peta-kebun', icon: Map, permission: 'map.view', words: 'meja denah kebun' },
      ...(notebookReady ? [{ label: 'Catatan', to: '/catatan', icon: StickyNote, permission: 'dashboard.view' as const, words: 'keep memo ingat hari kerja tukang pekerja absen' }] : []),
    ],
  },
  {
    key: 'produksi',
    title: 'PRODUKSI',
    items: [
      { label: 'Persemaian', to: '/persemaian', icon: Sprout, permission: 'planting.view', words: 'semai bibit benih baki' },
      { label: 'Penanaman', to: '/penanaman', icon: Flower2, permission: 'planting.view', words: 'tanam pindah siklus batch' },
      { label: 'Estimasi Panen', to: '/estimasi-panen', icon: CalendarClock, permission: 'forecast.view', words: 'perkiraan jadwal panen' },
      { label: 'Realisasi Panen', to: '/realisasi-panen', icon: Scissors, permission: 'harvest.view', words: 'hasil panen timbang' },
      { label: 'Sortasi & Pengemasan', to: '/pengemasan', icon: Warehouse, permission: 'packing.manage', words: 'kemas pack stok siap jual' },
    ],
  },
  {
    key: 'operasional',
    title: 'OPERASIONAL',
    items: [
      { label: 'Monitoring Kebun', to: '/monitoring', icon: Activity, permission: 'monitoring.record', words: 'ph ppm nutrisi air' },
      { label: 'Temuan & Masalah', to: '/temuan', icon: AlertTriangle, permission: 'incidents.view', words: 'masalah hama penyakit laporan' },
      { label: 'Tugas Tim', to: '/tugas', icon: CheckSquare, permission: 'tasks.view', words: 'pekerjaan jadwal' },
      { label: 'Persediaan', to: '/persediaan', icon: Warehouse, permission: 'inventory.view', words: 'stok barang gudang inventaris' },
      { label: 'Pembelian', to: '/pembelian', icon: ShoppingCart, permission: 'purchasing.manage', words: 'belanja pemasok supplier' },
    ],
  },
  {
    key: 'komersial',
    title: 'KOMERSIAL',
    items: [
      { label: 'Penjualan', to: '/penjualan', icon: ShoppingBag, permission: 'sales.view', words: 'pesanan order invoice surat jalan' },
      { label: 'Pelanggan', to: '/pelanggan', icon: Users, permission: 'customers.view', words: 'pembeli customer tarif' },
      ...(notebookReady ? [{ label: 'Daftar Harga', to: '/harga', icon: Tags, permission: 'sales.view' as const, words: 'harga jual beli riwayat naik turun' }] : []),
      { label: 'Piutang', to: '/piutang', icon: Receipt, permission: 'receivables.view', words: 'tagihan invoice faktur pembayaran' },
      { label: 'Pelatihan', to: '/pelatihan', icon: GraduationCap, permission: 'training.view', words: 'booking kunjungan paket' },
    ],
  },
  {
    key: 'keuangan',
    title: 'KEUANGAN',
    items: [
      { label: 'Arus Kas', to: '/arus-kas', icon: Wallet, permission: 'finance.view', words: 'uang saldo keuangan' },
      { label: 'Pemasukan', to: '/pemasukan', icon: ArrowDownLeft, permission: 'finance.view', words: 'uang masuk' },
      { label: 'Pengeluaran', to: '/pengeluaran', icon: ArrowUpRight, permission: 'finance.view', words: 'uang keluar biaya' },
      { label: 'Analisis Keuangan', to: '/analisis-keuangan', icon: LineChart, permission: 'finance.view', words: 'laba rugi' },
    ],
  },
  {
    key: 'analisis',
    title: 'ANALISIS',
    items: [
      { label: 'Laporan', to: '/laporan', icon: FileBarChart2, permission: 'reports.view', words: 'grafik unduh excel pdf laba' },
      { label: 'Impor Data', to: '/impor', icon: Upload, permission: 'import.manage', words: 'unggah excel csv' },
      { label: 'Riwayat Aktivitas', to: '/riwayat-aktivitas', icon: History, permission: 'audit.view', words: 'audit log perubahan' },
    ],
  },
  {
    key: 'pengaturan',
    title: 'PENGATURAN',
    items: [
      { label: 'Data Kebun', to: '/area-tanam', icon: Grid, permission: 'areas.manage', words: 'meja kapasitas label qr' },
      { label: 'Komoditas', to: '/komoditas', icon: BookOpen, permission: 'planting.view', words: 'sayuran varietas batas aman ph ppm' },
      { label: 'Pengguna', to: '/pengguna', icon: UserCog, permission: 'users.manage', words: 'akun tim hak akses' },
      { label: 'Website', to: '/website', icon: BookOpen, permission: 'cms.manage', words: 'artikel produk video konten' },
      { label: 'Pengaturan', to: '/pengaturan', icon: Settings, permission: 'settings.manage', words: 'akun cadangan pilihan' },
      { label: 'Instal Aplikasi', to: '/pengaturan/instalasi', icon: Download, words: 'pasang aplikasi hp install' },
    ],
  },
];

export const QUICK_ACTIONS: { label: string; to: string; permission: Permission }[] = [
  { label: 'Catat Monitoring', to: '/monitoring?action=new', permission: 'monitoring.record' },
  { label: 'Tambah Penanaman', to: '/penanaman?action=new', permission: 'planting.manage' },
  { label: 'Catat Panen', to: '/realisasi-panen?action=new', permission: 'harvest.record' },
  { label: 'Buat Pesanan', to: '/penjualan?action=new', permission: 'sales.manage' },
  { label: 'Laporkan Temuan', to: '/temuan?action=new', permission: 'incidents.view' },
  { label: 'Catat Pengeluaran', to: '/pengeluaran?action=new', permission: 'finance.manage' },
];
