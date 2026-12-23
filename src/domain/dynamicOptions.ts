/**
 * PagiFarm OS V3 — Batch 1: Dynamic Master Options, Panduan Kontekstual & Waktu Submit Otomatis
 * Disimpan sebagai key opsional di state aplikasi / pf_runtime_state.payload
 * tanpa mengubah skema migrasi SQL 0000–0005.
 */

export interface DynamicOptionItem {
  id: string;
  label: string;
  active: boolean;
  isSystem?: boolean;
}

export interface DynamicMasterOptions {
  customRoles: DynamicOptionItem[];
  installationTypes: DynamicOptionItem[];
  inventoryCategories: DynamicOptionItem[];
  incomeCategories: DynamicOptionItem[];
  expenseCategories: DynamicOptionItem[];
  units: DynamicOptionItem[];
  harvestGrades: DynamicOptionItem[];
}

export interface PageGuideEntry {
  pageKey: string;
  title: string;
  summary: string;
  fieldTips: string[];
  updatedAt?: string;
}

export const DEFAULT_DYNAMIC_OPTIONS: DynamicMasterOptions = {
  customRoles: [
    { id: 'role-owner', label: 'Owner / Pemilik', active: true, isSystem: true },
    { id: 'role-manager', label: 'Farm Manager', active: true, isSystem: true },
    { id: 'role-operator', label: 'Operator Kebun', active: true },
    { id: 'role-finance', label: 'Keuangan & Admin', active: true },
    { id: 'role-marketing', label: 'Marketing & Pelatihan', active: true },
  ],
  installationTypes: [
    { id: 'inst-nft', label: 'NFT', active: true },
    { id: 'inst-dft', label: 'DFT', active: true },
    { id: 'inst-aframe', label: 'A-Frame', active: true },
    { id: 'inst-rakit', label: 'Rakit Apung', active: true },
    { id: 'inst-semai', label: 'Meja Semai', active: true },
  ],
  inventoryCategories: [
    { id: 'inv-nutrisi', label: 'Nutrisi / AB Mix', active: true },
    { id: 'inv-pestisida', label: 'Pestisida / Pengendalian Hama', active: true },
    { id: 'inv-benih', label: 'Benih', active: true },
    { id: 'inv-media', label: 'Media Tanam (Rockwool)', active: true },
    { id: 'inv-kemasan', label: 'Kemasan & Perlengkapan', active: true },
    { id: 'inv-listrik', label: 'Listrik & Utilitas', active: true },
  ],
  incomeCategories: [
    { id: 'inc-sayur', label: 'Penjualan Sayur', active: true },
    { id: 'inc-pelatihan', label: 'Penjualan Pelatihan', active: true },
    { id: 'inc-produk', label: 'Produk Hidroponik', active: true },
    { id: 'inc-lain', label: 'Pemasukan Lainnya', active: true },
  ],
  expenseCategories: [
    { id: 'exp-gaji', label: 'Gaji & Upah', active: true },
    { id: 'exp-nutrisi', label: 'Nutrisi & AB Mix', active: true },
    { id: 'exp-listrik', label: 'Listrik & Token', active: true },
    { id: 'exp-operasional', label: 'Operasional Kebun', active: true },
    { id: 'exp-marketing', label: 'Pemasaran & Pelatihan', active: true },
    { id: 'exp-lain', label: 'Biaya Lainnya', active: true },
  ],
  units: [
    { id: 'unit-kg', label: 'kg', active: true, isSystem: true },
    { id: 'unit-pcs', label: 'pcs', active: true },
    { id: 'unit-pack', label: 'pack', active: true },
    { id: 'unit-liter', label: 'liter', active: true },
    { id: 'unit-ml', label: 'ml', active: true },
    { id: 'unit-botol', label: 'botol', active: true },
    { id: 'unit-baki', label: 'baki', active: true },
  ],
  harvestGrades: [
    { id: 'grade-a', label: 'Grade A (Layak Jual)', active: true, isSystem: true },
    { id: 'grade-b', label: 'Grade B', active: true },
    { id: 'grade-off', label: 'Off Grade', active: true },
    { id: 'grade-rompesan', label: 'Rompesan', active: true },
  ],
};

export const DEFAULT_PAGE_GUIDES: Record<string, PageGuideEntry> = {
  dashboard: {
    pageKey: 'dashboard',
    title: 'Panduan Ringkasan',
    summary: 'Pantau KPI kebun, arahan Owner, dan performa periode berdasarkan rentang tanggal yang dipilih.',
    fieldTips: [
      'Gunakan filter tanggal Dari–Sampai agar semua grafik mengikuti periode yang sama.',
      'Angka uang memakai Rupiah bulat (IDR), berat panen ditampilkan dalam kg.',
    ],
  },
  nursery: {
    pageKey: 'nursery',
    title: 'Panduan Persemaian',
    summary: 'Catat penyemaian menggunakan jumlah baki agar lebih ringkas di lapangan.',
    fieldTips: ['Jumlah Baki menggantikan input meja semai.', 'Waktu pencatatan diambil otomatis saat tombol Simpan ditekan.'],
  },
  planting: {
    pageKey: 'planting',
    title: 'Panduan Penanaman',
    summary: 'Catat aktivitas tanam baru secara fleksibel tanpa harus mengisi field opsional yang belum tersedia.',
    fieldTips: ['Kode siklus tanam bersifat opsional di tahap awal.'],
  },
  harvest: {
    pageKey: 'harvest',
    title: 'Panduan Realisasi Panen',
    summary: 'Masukkan bobot per grade dalam satuan kilogram (kg). Total Bruto dihitung otomatis.',
    fieldTips: [
      'Bruto = Grade A (Layak Jual) + Grade B + Off Grade + Rompesan.',
      'Jam panen tercatat otomatis dari waktu Submit (WIB).',
    ],
  },
  monitoring: {
    pageKey: 'monitoring',
    title: 'Panduan Monitoring & Pestisida',
    summary: 'Catat pH, PPM, kondisi tanaman, dan lampiran foto/PDF/dokumen pendukung.',
    fieldTips: ['Panduan dosis pestisida/AB Mix bersifat tentatif dan dapat diperbarui Owner kapan saja.'],
  },
  inventory: {
    pageKey: 'inventory',
    title: 'Panduan Persediaan',
    summary: 'Ubah stok langsung di baris tabel. Rumus kekurangan = max(kebutuhan per bulan − saldo saat ini, 0).',
    fieldTips: ['Delta bertanda negatif berarti stok kurang dari kebutuhan bulanan.'],
  },
  finance: {
    pageKey: 'finance',
    title: 'Panduan Keuangan & Reimburse',
    summary: 'Pembelian yang dibayar otomatis masuk pengeluaran sekali saja. Gunakan kategori Uang Pribadi untuk reimburse.',
    fieldTips: ['Gaji dan biaya operasional rutin dapat diinput langsung beserta bukti transfer.'],
  },
  settings: {
    pageKey: 'settings',
    title: 'Panduan Opsi Dinamis & Pengaturan',
    summary: 'Owner dapat menambah atau mengubah label dropdown (peran, tipe instalasi, kategori, satuan) langsung dari aplikasi.',
    fieldTips: ['Perubahan langsung tersimpan dan berlaku sebagai pilihan aktif di modul terkait.'],
  },
};

export function addDynamicOption(
  options: DynamicMasterOptions,
  group: keyof DynamicMasterOptions,
  label: string,
): DynamicMasterOptions {
  const clean = label.trim();
  if (!clean) return options;
  const exists = options[group].some((item) => item.label.toLowerCase() === clean.toLowerCase());
  if (exists) return options;

  const id = `${group}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    ...options,
    [group]: [...options[group], { id, label: clean, active: true }],
  };
}

export function renameDynamicOption(
  options: DynamicMasterOptions,
  group: keyof DynamicMasterOptions,
  id: string,
  newLabel: string,
): DynamicMasterOptions {
  const clean = newLabel.trim();
  if (!clean) return options;
  return {
    ...options,
    [group]: options[group].map((item) =>
      item.id === id ? { ...item, label: clean } : item,
    ),
  };
}

export function toggleDynamicOption(
  options: DynamicMasterOptions,
  group: keyof DynamicMasterOptions,
  id: string,
): DynamicMasterOptions {
  return {
    ...options,
    [group]: options[group].map((item) =>
      item.id === id && !item.isSystem ? { ...item, active: !item.active } : item,
    ),
  };
}

export function getActiveOptionLabels(
  options: DynamicMasterOptions,
  group: keyof DynamicMasterOptions,
): string[] {
  const active = options[group].filter((item) => item.active).map((item) => item.label);
  return active.length > 0 ? active : DEFAULT_DYNAMIC_OPTIONS[group].map((i) => i.label);
}

export function getPageGuide(
  pageKey: string,
  overrides?: Record<string, PageGuideEntry>,
): PageGuideEntry {
  return (
    overrides?.[pageKey] ??
    DEFAULT_PAGE_GUIDES[pageKey] ?? {
      pageKey,
      title: 'Panduan Halaman',
      summary: 'Isi data yang tersedia terlebih dahulu. Waktu pencatatan disimpan otomatis saat tombol Simpan ditekan.',
      fieldTips: ['Hubungi Owner atau Farm Manager bila memerlukan perubahan pilihan dropdown atau aturan operasional.'],
    }
  );
}

/**
 * Mengembalikan timestamp ISO & label jam lokal Asia/Jakarta saat form disubmit
 * sehingga pekerja tidak perlu mengisi jam secara manual.
 */
export function getCurrentSubmitTimestampWib(now: Date = new Date()): {
  isoUtc: string;
  dateWib: string;
  timeWib: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const dateWib = `${year}-${month}-${day}`;
  const timeWib = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(now)
    .replace('.', ':');

  return {
    isoUtc: now.toISOString(),
    dateWib,
    timeWib: `${timeWib} WIB`,
  };
}
