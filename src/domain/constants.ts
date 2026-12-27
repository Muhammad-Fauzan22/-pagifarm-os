import type {
  AreaOperationalStatus,
  CustomerCategory,
  IncidentCategory,
  IncidentStatus,
  InstallationType,
  InventoryCategory,
  OrderStatus,
  PaymentStatus,
  PlantingStatus,
  RiskLevel,
  TaskPriority,
  TaskStatus,
  TransactionType,
  UserRole,
} from '@/types/entities';

export const ROLE_LABELS: Record<UserRole, string> = {
  OWNER: 'Pemilik',
  MANAGER: 'Manajer Operasional',
  OPERATOR: 'Operator Kebun',
  FINANCE: 'Keuangan',
  MARKETING: 'Pemasaran',
};

export const AREA_STATUS_LABELS: Record<AreaOperationalStatus, string> = {
  empty: 'Kosong',
  nursery: 'Persemaian',
  growing: 'Masa Pertumbuhan',
  approaching_harvest: 'Mendekati Panen',
  ready_harvest: 'Siap Panen',
  overdue: 'Terlambat Panen',
  maintenance: 'Perawatan',
  unverified: 'Belum Terverifikasi',
};

export const AREA_STATUS_COLORS: Record<AreaOperationalStatus, { fill: string; stroke: string; text: string }> = {
  empty: { fill: '#EEF1EF', stroke: '#B8C4BC', text: '#53675C' },
  nursery: { fill: '#DCEBFA', stroke: '#2865AC', text: '#1F4F87' },
  growing: { fill: '#CBEBD6', stroke: '#3D9B65', text: '#164B35' },
  approaching_harvest: { fill: '#FEF3C7', stroke: '#B7791F', text: '#7C4D0E' },
  ready_harvest: { fill: '#164B35', stroke: '#0F3525', text: '#FFFFFF' },
  overdue: { fill: '#FEE2E2', stroke: '#C43D3D', text: '#8C2323' },
  maintenance: { fill: '#EDE9FE', stroke: '#6D28D9', text: '#4C1D95' },
  unverified: { fill: '#F7F9F6', stroke: '#687970', text: '#53675C' },
};

export const PLANTING_STATUS_LABELS: Record<PlantingStatus, string> = {
  PENYEMAIAN: 'Penyemaian',
  PEMBIBITAN: 'Pembibitan',
  PINDAH_TANAM: 'Pindah Tanam',
  MASA_PERTUMBUHAN: 'Masa Pertumbuhan',
  MENDEKATI_PANEN: 'Mendekati Panen',
  SIAP_PANEN: 'Siap Panen',
  SELESAI: 'Selesai',
  GAGAL: 'Gagal',
};

export const INCIDENT_CATEGORY_LABELS: Record<IncidentCategory, string> = {
  KUALITAS_AIR_DAN_NUTRISI: 'Kualitas Air dan Nutrisi',
  INSTALASI_HIDROPONIK: 'Instalasi Hidroponik',
  KONDISI_TANAMAN: 'Kondisi Tanaman',
  LINGKUNGAN_KEBUN: 'Lingkungan Kebun',
  OPERASIONAL: 'Operasional',
  PERALATAN: 'Peralatan',
  LAINNYA: 'Lainnya',
};

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  RENDAH: 'Rendah',
  SEDANG: 'Sedang',
  TINGGI: 'Tinggi',
};

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  BARU_DILAPORKAN: 'Baru Dilaporkan',
  DALAM_PEMERIKSAAN: 'Dalam Pemeriksaan',
  DALAM_PENANGANAN: 'Dalam Penanganan',
  MENUNGGU_TINDAK_LANJUT: 'Menunggu Tindak Lanjut',
  SELESAI: 'Selesai',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  RENDAH: 'Rendah',
  SEDANG: 'Sedang',
  TINGGI: 'Tinggi',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  BELUM_DIKERJAKAN: 'Belum Dikerjakan',
  SEDANG_DIKERJAKAN: 'Sedang Dikerjakan',
  MENUNGGU_VERIFIKASI: 'Menunggu Verifikasi',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
};

export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  BENIH: 'Benih',
  NUTRISI_A: 'Nutrisi A',
  NUTRISI_B: 'Nutrisi B',
  ROCKWOOL: 'Rockwool',
  NET_POT: 'Net Pot',
  KEMASAN: 'Kemasan',
  KEBERSIHAN: 'Kebersihan',
  POMPA: 'Pompa',
  SUKU_CADANG: 'Suku Cadang',
  PERALATAN: 'Peralatan',
  BAHAN_PERAWATAN: 'Bahan perawatan tanaman & air',
  HASIL_PANEN: 'Hasil Panen',
};

export const CUSTOMER_CATEGORY_LABELS: Record<CustomerCategory, string> = {
  RETAIL: 'Retail',
  RESTORAN: 'Restoran',
  KAFE: 'Kafe',
  DISTRIBUTOR: 'Distributor',
  SUPERMARKET: 'Supermarket',
  RESELLER: 'Reseller',
  LAINNYA: 'Lainnya',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  DRAFT: 'Draft',
  DIKONFIRMASI: 'Dikonfirmasi',
  DISIAPKAN: 'Disiapkan',
  DIKIRIM: 'Dikirim',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  BELUM_DIBAYAR: 'Belum Dibayar',
  DIBAYAR_SEBAGIAN: 'Dibayar Sebagian',
  LUNAS: 'Lunas',
  JATUH_TEMPO: 'Jatuh Tempo',
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  PEMASUKAN: 'Pemasukan',
  PENGELUARAN: 'Pengeluaran',
  TRANSFER_INTERNAL: 'Transfer Internal',
  SETORAN_MODAL: 'Setoran Modal',
  PENARIKAN_PEMILIK: 'Penarikan Pemilik',
  KOREKSI: 'Koreksi',
};

export const INCOME_CATEGORIES = [
  'Penjualan sayuran',
  'Penjualan bibit',
  'Pelatihan',
  'Kunjungan kebun',
  'Pendapatan lainnya',
] as const;

export const INSTALLATION_LABELS: Record<InstallationType, string> = { NFT: 'NFT', DFT: 'DFT', FLOATING_RAFT: 'Rakit Apung', WICK: 'Sumbu (wick)', NURSERY: 'Persemaian', OTHER: 'Lainnya' };

export const EXPENSE_CATEGORIES = [
  'Benih',
  'Nutrisi',
  'Media tanam',
  'Kemasan',
  'Listrik',
  'Air',
  'Transportasi',
  'Tenaga kerja',
  'Perawatan',
  'Peralatan',
  'Administrasi',
  'Pemasaran',
  'Biaya lainnya',
] as const;

export const PACKAGING_SIZES_GRAMS = [100, 150, 200, 250, 500, 1000] as const;

export const PAYMENT_METHOD_LABELS = {
  TRANSFER_BANK: 'Transfer Bank',
  TUNAI: 'Tunai',
  QRIS: 'QRIS',
  EWALLET: 'E-Wallet',
} as const;
