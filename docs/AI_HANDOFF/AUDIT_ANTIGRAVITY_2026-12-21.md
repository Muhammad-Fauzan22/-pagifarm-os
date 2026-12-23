# FASE 0 — Laporan Audit & Pemahaman Sistem PagiFarm OS

**Tanggal Audit:** 21 Desember 2026 (WIB)  
**Baseline Target:** `PagiFarm OS v2.2.5 / Batch 35`  
**Mode Pelaksanaan:** **Strictly Read-Only** — tidak ada perubahan kode, instalasi dependency, migrasi, perubahan database, pembacaan data pelanggan/transaksi, commit, atau deploy.

**Konvensi label sumber dalam laporan ini:**
- **`[KODE]`** — Fakta diverifikasi langsung dari source code, konfigurasi, atau XML template di workspace.
- **`[SUPABASE-META]`** — Fakta metadata skema/migrasi/function/advisor read-only dari Supabase MCP (tanpa membaca isi baris pelanggan/transaksi).
- **`[KLAIM-QA]`** — Klaim dari laporan QA/handoff sebelumnya (belum diuji ulang secara live/eksekusi di sesi ini).
- **`[ANALISIS]`** — Sintesis, evaluasi risiko, atau rekomendasi arsitek/QA berdasarkan fakta di atas.

---

## A. Pemahaman Proyek

### Tujuan Utama
`[KODE]` `[KLAIM-QA]` **PagiFarm OS** (dikembangkan oleh Verkanta Digital) adalah sistem operasi operasional & bisnis terintegrasi untuk kebun hidroponik **PagiFarm Bogor** (denah referensi Blok A–F, 54 kode meja: 52 produksi + 2 semai B7–B8, 11 fasilitas, `39.724` lubang tanam referensi yang masih berstatus perlu verifikasi lapangan). Aplikasi dirancang menggantikan pencatatan spreadsheet/Excel terpisah menjadi satu alur terkendali dengan jejak audit.

### Model Bisnis PagiFarm
Berdasarkan struktur modul, domain rules, dan referensi template:
1. **Produksi & Penjualan Sayur Segar Hidroponik (B2B & Retail):** restoren, kafe, distributor, supermarket, reseller, dan retail; harga khusus per pelanggan/komoditas berbasis `kg` atau `pack` (dengan berat gram/pack tetap disnapshot saat order).
2. **Produk Hidroponik & Margin (Non-Sayur / Store):** pencatatan modal vs pendapatan pada worktable `hydro` (`Produk Hidroponik & Margin`), sementara katalog publik dikelola di Website Manager (nutrisi/media, benih, alat hidroponik, perlengkapan, starter kit).
3. **Pelatihan, Outing Class & Agro-Education (Bisdev):** paket pelatihan berbasis `peserta` atau `paket`, sistem booking dengan DP dan tenggat, checklist fasilitas, serta pencatatan beban/team fee/marketing/bagi hasil. Termasuk penjualan sayur langsung saat pelatihan (**1 pack = 250 g**) yang mengurangi sisa estimasi panen dan masuk kas satu kali.
4. **Kanal Publik (Ditahan):** *PagiFarm Living Experience* (`pagifarm-living-experience.netlify.app`, paket `03` dan `04`) berfungsi sebagai etalase publik berbasis snapshot terbit dari CMS internal PagiFarm OS — **saat ini ditahan** sampai OS benar-benar siap digunakan.

### Kebutuhan Pengguna & Prioritas Pengembangan
- **Kebutuhan inti:** Akurasi stok/uang (integer IDR & gram bulat, tanpa silent clamping, tanpa hapus permanen transaksi posted), kemudahan input mobile & desktop ala spreadsheet (aksi kanan, konfirmasi, audit), keamanan akses berbasis peran (divalidasi di backend), dan kemampuan cetak faktur profesional.
- **Prioritas pemilik saat ini:**
  1. **OS siap kerja terlebih dahulu** (stabilitas transaksi, role, staging/production parity, dan QA nyata lintas perangkat).
  2. **Batch 36 — Invoice Builder fleksibel** (Pemesanan & Pelunasan Edukasi, Hydroponic Store/delivery, invoice gabungan, tabel fleksibel + merge cells aman, ekspor PDF A4 & DOCX editable).
  3. **Website publik (`Living Experience`) tetap ditahan** hingga OS terverifikasi dan disetujui.

---

## B. Arsitektur Teknis

### Ringkasan Stack Aktual (`[KODE]`)
Dari `package.json` (`version: "2.2.5"`) dan konfigurasi build (mengalahkan dokumen lama):
- **Frontend:** React `18.3.1`, TypeScript `5.6.3`, Vite `6.4.6`, Tailwind CSS `3.4.17`, React Router DOM `7.18.8`, TanStack React Query `5.62.0`, React Hook Form `7.54.0`, Zod `4.6.7`, Lucide React `0.468.0`, Recharts `2.15.0`, `date-fns 3.6.0`.
- **State/Storage Client:** Dexie `4.0.10` + `dexie-react-hooks 1.1.7` + **`fake-indexeddb 6.2.5` (di `dependencies` produksi!)**.
- **Export/Import:** `jspdf 4.2.1`, `jspdf-autotable 5.0.7`, `write-excel-file 4.1.20`, `papaparse 5.5.3`, `fflate 0.8.2`.
- **Backend / API:** Supabase Edge Function `pagifarm-api` (dibundel dari `server/api.mjs` + `server/cmsMedia.mjs` via `scripts/build-edge.mjs` memakai `esbuild 0.25.12` ke `supabase/functions/pagifarm-api/index.js`).
- **Database & Auth:** Supabase PostgreSQL 17 (`ap-southeast-1`), Supabase Auth, Supabase Storage bucket `pf-website-media`.
- **Hosting & PWA:** Netlify (Node `22`, publish `dist`, SPA redirect `/* -> /index.html`, CSP ketat, `X-Robots-Tag: noindex, nofollow`), Service Worker custom (`public/sw.js` + `scripts/precache.mjs` + `release-policy.json`).
- **Mobile Wrapper (Konfigurasi):** `capacitor.config.ts` (`appId: id.pagifarm.os`, `webDir: dist`).

### Struktur Folder Utama (`pagifarm-os/`)
```text
src/
├── app/           # AppContext (session/mode/auth), AppLayout (sidebar/header/mobile nav), AppRouter & routePermissions
├── components/    # RequirePermission, UI primitives (InlineEditableCell, RowActionButton, ManagedRemoveButton, dll.)
├── design-system/ # tokens.ts, tokens.css, primitives.tsx
├── data/          # demo/seed.ts, catalog/ownerCatalogDraft.json
├── domain/        # Aturan bisnis murni, Zod schemas, calculations, commerceV2, commercialWorkflow, websiteCms, worktables
├── features/      # 27+ folder halaman/modul UI (dashboard, farm-map, nursery, planting, sales, receivables, website, dll.)
├── lib/           # env.ts, modeGuard.ts, releaseConfig.ts, supabase.ts
├── repositories/
│   ├── local/     # Dexie db.ts, store.ts (router lokal/cloud), engine.ts & 11 engine transaksi spesifik
│   ├── cloud/     # client.ts (RPC command/snapshot ke Edge Function), syncState.ts
│   └── supabase/  # index.ts (health/status boundary fail-closed)
├── services/      # reporting/ (printInvoice.ts, exportPdf.ts, exportExcel.ts), ai/ (DisabledAiProvider)
├── types/         # entities.ts (778 baris kontrak data TypeScript)
└── utils/         # csv.ts, format.ts, id.ts, password.ts, simpleZip.ts
server/            # api.mjs (authoritative Edge API handler), cmsMedia.mjs
scripts/           # build-edge.mjs, precache.mjs, import/, qa/
supabase/          # migrations/ (0000–0007), handoff/ (SQL review/historis), functions/, tests/
tests/             # unit/ (43+ file Vitest), moduleHistory.test.ts
```

### Temuan Arsitektur Paling Kritis (`[KODE]` `[SUPABASE-META]`)
1. **Single-Document JSON Runtime (`pf_runtime_state`), BUKAN Tabel Relasional Aktif:**  
   Di `server/api.mjs`, **seluruh data operasional OS** (staff, areas, crops, nursery, planting, harvest, monitoring, inventory, purchasing, sales, invoices, payments, cash, training, settings/worktables, auditLogs) disimpan dalam **1 baris JSONB** di `public.pf_runtime_state` (`id = 1`) dengan optimistic locking (`version`). Setiap mutasi:
   - Mengunduh seluruh JSON state -> menghidrasi ke `fake-indexeddb` in-memory -> menjalankan engine transaksi lokal -> menserialisasi ulang seluruh tabel -> menulis balik seluruh JSON dengan `version + 1`.
   - **Batas keras server:** `JSON.stringify(next).length > 6_000_000` (HTTP `507`).
   - Serialisasi in-isolate memakai Promise queue (`queue = queue.then(...)`), lintas isolate memakai `eq('version', ver)` (rawan HTTP `409` saat multi-user menulis bersamaan).
2. **Mode Supabase Memakai `fake-indexeddb` Ephemeral (Tanpa Offline Persistence):**  
   Di `src/repositories/local/db.ts` baris 83: saat `VITE_DATA_MODE=supabase`, Dexie memakai `PagiFarmOS_Ephemeral` dengan `{ indexedDB, IDBKeyRange }` dari `fake-indexeddb` di RAM — bukan IndexedDB browser. Artinya **tidak ada penyimpanan data lokal persisten / antrean offline** di produksi (hanya shell aset statis yang di-cache oleh Service Worker).
3. **Drift Besar Antara Production & Staging (`[SUPABASE-META]`):**
   - **Production (`fecttvtxbvdzgwmdwrbk`)**: Postgres `17.12.0.009`, **21 tabel** di `public`, **8 migrasi**, `pagifarm-api` **v18** (`ACTIVE`, `verify_jwt: false`, sha256 `0061d105...`).
   - **Staging (`zmojqmdkifpajdkwkvts`)**: Postgres `17.12.0.010`, **38 tabel** di `public`, **14 migrasi**, `pagifarm-api` **v4** (`ACTIVE`, `verify_jwt: false`, sha256 `79e1ecb3...`).
   - Seluruh tabel relasional (`staff_profiles`, `growing_areas`, `planting_cycles`, `sales_orders`, dll.) di kedua lingkungan memiliki **`0` rows**, sedangkan `pf_runtime_state` memiliki **`1` row**.
4. **CMS Menggunakan Tabel Relasional Terpisah + RPC:**  
   Berbeda dari modul operasional, Website Manager membaca/menulis tabel `pf_cms_*` lewat RPC (`pf_cms_read`, `pf_cms_mutate`, `pf_cms_publish`, `pf_cms_history`) dan menyimpan media pada Storage bucket privat `pf-website-media`, disajikan publik hanya jika URL-nya ada di `pf_website_publication` (`GET ?media=...`).
5. **Keamanan Auth & Edge Function:**
   - `verify_jwt: false` pada `pagifarm-api` karena autentikasi dijalankan manual via `admin.auth.getUser(token)` (pengecualian: `GET ?media=...` dan `POST bootstrap` selama `bootstrap_hash` aktif & `staff` kosong).
   - CORS pada `server/api.mjs` masih `Access-Control-Allow-Origin: '*'`.
   - `get_advisors` Supabase melaporkan **`auth_leaked_password_protection` (WARN)** nonaktif di Production dan Staging.
   - `vite.config.ts` memanggil `validateReleaseConfig()` saat build agar build hosting/prod **fail-closed** (`VITE_DATA_MODE=supabase`, menolak `VITE_SERVICE_ROLE`/`SECRET`, memvalidasi project ref Supabase).
   - **AI (`src/services/ai/index.ts`):** `getAiProvider()` selalu mengembalikan `DisabledAiProvider` walaupun `VITE_ENABLE_AI=true`.
6. **PWA & Release Gate:**  
   `public/sw.js` hanya menyimpan app shell & aset hashed (tidak pernah cache API/Supabase/HTML arbitrer). Aktivasi update SW memerlukan persetujuan eksplisit satu jendela (`PF_ACTIVATE_RELEASE`). Server mendukung `PF_MIN_CLIENT_VERSION` (HTTP `426` untuk mutasi dari klien lama).

### Diagram Arsitektur Sistem

```mermaid
flowchart TD
    User["Pengguna (Desktop / Mobile PWA)"] --> Netlify["Netlify CDN (pagifarm-os.netlify.app)\nSPA dist + CSP + SW v2.2.5"]
    Netlify --> AppShell["React 18 + Router 7\nAppContext / AppLayout / Features"]
    AppShell --> Mode{"VITE_DATA_MODE"}
    Mode -- "demo (lokal dev)" --> LocalIDB["Dexie IndexedDB Browser\n(PagiFarmOS_LocalDB)"]
    Mode -- "supabase (prod/staging)" --> MemDB["Dexie In-Memory (fake-indexeddb)\nPagiFarmOS_Ephemeral"]
    AppShell --> CloudClient["cloud/client.ts\nfetch POST + Bearer JWT"]
    CloudClient --> EdgeAPI["Supabase Edge Function\npagifarm-api (server/api.mjs)\nverify_jwt: false + manual getUser()"]
    EdgeAPI --> Runtime["PostgreSQL: public.pf_runtime_state\n(1 row JSONB blob, version lock, cap 6 MB)"]
    EdgeAPI --> Auth["Supabase Auth\n(JWT & admin.createUser)"]
    EdgeAPI --> CMSRPC["PostgreSQL RPC: pf_cms_*\n(read / mutate / publish / history)"]
    CMSRPC --> CMSTables["Tabel Relasional pf_cms_*\n& pf_website_publication"]
    EdgeAPI --> Media["Supabase Storage\nbucket: pf-website-media"]
    EdgeAPI -- "GET ?media=... (published only)" --> PublicWeb["Living Experience Website\n(DITAHAN - Batch 25)"]
    CMSTables -. "publikasi atomik (Owner)" .-> PublicWeb
    AppShell --> Export["Export Lokal\njsPDF / AutoTable / write-excel-file / CSV"]
```

---

## C. Struktur Aplikasi (Menu, Submenu, Fitur & Hak Akses)

`[KODE]` Diverifikasi langsung dari `NAV_GROUPS` di `src/app/layouts/AppLayout.tsx`, `AppRouter.tsx`, `routePermissions.ts`, dan `ROLE_PERMISSIONS` di `src/domain/policies.ts`.

Terdapat **7 grup & 29 menu sidebar** (+ rute global `/notifikasi`, redirect `/kalender -> /#agenda`, dan layar Auth/SetupOwner).

| Grup | Menu (Route) | Permission | Fitur Utama |
|---|---|---|---|
| **RINGKASAN (2)** | Dashboard (`/`) | `dashboard.view` | KPI, grafik panen/okupansi/grade, agenda internal (`#agenda`), ringkasan kas/piutang berizin, pengumuman, peringatan. |
| | Peta Kebun (`/peta-kebun`) | `map.view` | Denah interaktif Blok A–F & fasilitas (Status, Kapasitas, Denah Asli, Daftar), simulasi panen, aksi cepat & verifikasi meja. |
| **PRODUKSI (5)** | Persemaian (`/persemaian`) | `planting.view` | Batch semai V2 (tanggal manual, baki, lot, PIC), sensus bibit, edit/hapus dengan guard alokasi. |
| | Penanaman (`/penanaman`) | `planting.view` | Pindah tanam V2 dari batch semai/tanpa batch, jumlah aktual, kapasitas meja, siklus aktif, edit/hapus. |
| | Estimasi Panen (`/estimasi-panen`) | `forecast.view` | Prediksi deterministik dari snapshot parameter; estimasi awal vs sisa target (memotong sayur pelatihan 250g/pack). |
| | Realisasi Panen (`/realisasi-panen`) | `harvest.view` | Input per grade (`A`, `B`, `OFF`, `ROMPESAN`), disposisi saleable/reject/loss, posting stok tujuan, edit/hapus. |
| | Sortasi & Pengemasan (`/pengemasan`) | `packing.manage` | Batch pascapanen, ukuran & jumlah pack, susut, ketertelusuran sumber panen, hapus batch terbaru. |
| **OPERASIONAL (5)** | Monitoring Kebun (`/monitoring`) | `monitoring.record` | Log V2 pagi/sore: pH & PPM awal/akhir terpisah, nutrisi/pH Up/Down mL, filter & grafik, koreksi/hapus berizin. |
| | Temuan & Masalah (`/temuan`) | `incidents.view` | Insiden lokasi/risiko/PIC/status, riwayat status, edit, hapus hanya bila tidak terhubung tugas. |
| | Tugas Tim (`/tugas`) | `tasks.view` | Tugas, PIC, tenggat, prioritas, pengingat terjadwal; batal tugas membatalkan pengingat. |
| | Persediaan (`/persediaan`) | `inventory.view` | Tab: Persediaan (AB Mix/Benih/dll), Aset Kantor (`office`), Sarana Kebun (`facilities`), Listrik kWh (`electricity`). Mutasi stok & arsip. |
| | Pembelian (`/pembelian`) | `purchasing.manage` | Pemasok, PO V2, terima penuh/sebagian, bayar kas/dana pribadi, reimburse, reversal bayar/reimburse, batal draf. |
| **KOMERSIAL (4)** | Penjualan (`/penjualan`) | `sales.view` | Tab: Penjualan Sayur (order V2 kg/pack, tarif otomatis, kirim penuh/sebagian, faktur otomatis, batal draf) & Produk Hidroponik (`hydro`). |
| | Pelanggan (`/pelanggan`) | `customers.view` | Master pelanggan, termin, tarif default & per komoditas (kg/pack, gram/pack), edit inline, arsip/aktif. |
| | Piutang (`/piutang`) | `receivables.view` | Aging piutang, catat bayar sebagian/lunas, reversal pembayaran, gabung/pisah faktur, pemetaan metode bayar ke akun kas, PDF dasar. |
| | Pelatihan (`/pelatihan`) | `training.view` | Tab: Mendatang/Booking (master paket, checklist fasilitas, DP, agenda & invoice otomatis) & Terlaksana/Bisdev (biaya, fee, bagi hasil, sayur 250g). |
| **KEUANGAN (4)** | Arus Kas (`/arus-kas`) | `finance.view` | Tab: Transaksi Kas, Beban Tetap (`fixed`), Gaji Mingguan (`payroll`). Berbagi komponen `FinancePage`. |
| | Pemasukan (`/pemasukan`) | `finance.view` | Filter pemasukan & setoran modal pada `FinancePage`. |
| | Pengeluaran (`/pengeluaran`) | `finance.view` | Filter pengeluaran & penarikan pemilik pada `FinancePage`. |
| | Analisis Keuangan (`/analisis-keuangan`) | `finance.view` | Ringkasan arus kas & distribusi pengeluaran per kategori (bukan laba rugi akuntansi). |
| **ANALISIS (3)** | Laporan (`/laporan`) | `reports.view` | Laporan panen, monitoring, persediaan, arus kas (sesuai izin); ekspor PDF (`exportPdf.ts`) & XLSX (`exportExcel.ts`). |
| | Impor Data (`/impor`) | `import.manage` | Impor massal CSV/XLSX 1 lembar (maks 100 baris / 2 MB) untuk: pelanggan, area tanam, barang gudang, kas. |
| | Riwayat Aktivitas (`/riwayat-aktivitas`) | `audit.view` | Log audit read-only perubahan/koreksi/penghapusan. |
| **PENGATURAN (6)** | Data Kebun (`/area-tanam`) | `areas.manage` | Master meja/area, zona, tipe instalasi, kapasitas, verifikasi posisi, arsip aman. |
| | Master Komoditas (`/komoditas`) | `planting.view` | Varietas, umur tanam, target bobot, survival/loss, rentang pH/EC/PPM/suhu, arsip aman. |
| | Manajemen Pengguna (`/pengguna`) | `users.manage` | Akun staf, peran, reset sandi sementara (min 12 karakter, wajib ganti), `permissionOverrides`, aktif/nonaktif. |
| | Content / Website Manager (`/website`) | `cms.manage` | 8 tab: Katalog, Pratinjau, Media, Konten, Teks, Pengaturan, Penempatan, Riwayat (Owner). |
| | Pengaturan Sistem (`/pengaturan`) | `settings.manage` | Profil, mode data, opsi dropdown dinamis, disposisi grade panen, master paket pelatihan, pembaruan PWA. |
| | Instal Aplikasi (`/pengaturan/instalasi`) | *(semua user)* | Panduan & tombol instalasi PWA. |

**Fungsi Global di luar sidebar:** Login, ganti kata sandi paksa/mandiri, Notifikasi (`/notifikasi`: masuk/belum dibaca/terkirim/terjadwal), Aksi Cepat (5 shortcut sesuai izin), Tema, indikator sinkronisasi/offline.

### Matriks Hak Akses Default per Peran (`[KODE]` `src/domain/policies.ts`)
| Domain / Akses Kunci | `OWNER` | `MANAGER` | `OPERATOR` | `FINANCE` | `MARKETING` |
|---|---|---|---|---|---|
| Dashboard, Notifikasi (baca) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Buat/Jadwalkan Notifikasi | ✅ | ❌ | ❌ | ❌ | ❌ |
| Agenda Bersama | ✅ | ✅ | ❌ | ❌ | ❌ |
| Peta Kebun, Monitoring, Panen (catat), Packing | ✅ | ✅ | ✅ | ❌ | ❌ |
| Area/Komoditas/Persemaian/Penanaman (kelola), Tugas (kelola), Insiden (kelola), Inventaris (kelola) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Pembelian (`purchasing.manage`) | ✅ | ✅ | ❌ | ✅ | ❌ |
| Persediaan (lihat) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Pelanggan (lihat/kelola), Penjualan (lihat/kelola) | ✅ | ❌ | ❌ | Lihat saja | ✅ |
| Piutang (lihat) | ✅ | ⚠️ jika `financeDelegated` | ❌ | ✅ | ✅ |
| Piutang (kelola bayar) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Keuangan (lihat/kelola) | ✅ | ⚠️ Lihat saja jika `financeDelegated` | ❌ | ✅ | ❌ |
| Pelatihan (`training.view` / `training.manage`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Laporan (`reports.view`) | ✅ | ✅ | ❌ | ✅ | ✅ |
| Ekspor Keuangan (`reports.export_finance`) | ✅ | ⚠️ jika `financeDelegated` | ❌ | ✅ | ❌ |
| Impor Data (`import.manage`) | ✅ | ✅ | ❌ | ✅ | ❌ |
| Audit, Pengguna, Pengaturan | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Website Manager (`cms.manage`)** | ✅ | **❌ (perlu override!)** | ❌ | ❌ | ❌ |
| **Publish / Riwayat Website** | ✅ (cek `role==='OWNER'`) | ❌ | ❌ | ❌ | ❌ |

> **Temuan penting:** Di `src/domain/policies.ts`, `MANAGER` **tidak memiliki** `cms.manage` secara default — bertentangan dengan pernyataan di `Struktur_Menu_PagiFarm_OS_v2.2.5.md` ("Owner & Manajer Operasional bisa mengedit draf"). `MANAGER` hanya bisa mengedit draf CMS jika diberi `permissionOverrides.grant`.

---

## D. Hubungan Antarmodul & Aliran Data

### Aliran Inti Lintas Modul (`[KODE]`)
1. **Persemaian → Penanaman → Estimasi → Panen → Sortasi → Persediaan:**
   - `NurseryBatch` menyimpan tanggal semai, jumlah baki (`trayCount`), dan sensus bibit.
   - `PlantingCycle` V2 dapat merujuk `nurseryBatchId` (membuat alokasi bibit) atau tanpa batch; menyalin *snapshot* parameter komoditas (`targetWeightGrams`, `harvestDays`, `survivalPctSnapshot`, `lossPctSnapshot`) serta `originalEstimatedHarvestDate/Gross/Net` agar tidak tertimpa saat realisasi panen.
   - `HarvestRecord` V2 mencatat berat per grade (`A`, `B`, `OFF`, `ROMPESAN`), menghitung neraca massa (`bruto = layak jual + reject + susut`), lalu memposting ke `InventoryItem` kategori `HASIL_PANEN` melalui `InventoryMovement` bertipe `HARVEST_RECEIPT` (idempotent).
   - `PackingBatch` mengambil sisa berat layak jual dari `HarvestRecord` (validasi tidak melebihi sisa).
2. **Monitoring & Temuan → Tugas → Notifikasi:**
   - `MonitoringLog` V2 merekam `phBefore/phAfter`, `ppmBefore/ppmAfter`, volume nutrisi/pH Up/Down (mL) per area & shift; area `provisional` atau `archived` ditolak di backend.
   - `Incident` menyimpan histori status (`incidentHistory`), dapat ditautkan ke `FarmTask` (mencegah penghapusan insiden yang sudah punya tugas).
   - Membatalkan `FarmTask` ikut membatalkan `AppNotification` pengingat terjadwal terkait.
3. **Pembelian → Persediaan & Arus Kas:**
   - `Purchase` V2 memisahkan **penerimaan stok** (`receivePurchasePartialTx` / `receivePurchaseV2Tx` → `PURCHASE_RECEIPT` masuk ke `InventoryMovement`) dan **pembayaran** (`payPurchaseV2Tx`: sumber `FARM_CASH` langsung membuat `CashTransaction` `PENGELUARAN`, atau `PERSONAL_MONEY` menunggu `reimbursePurchaseV2Tx` sebelum keluar kas).
   - Pembayaran dan reimburse dapat di-reversal dengan jurnal pembalik kas (idempotent).
4. **Pelanggan & Tarif → Penjualan → Pengiriman → Invoice → Piutang → Kas:**
   - `Customer.tariffs` mendukung tarif default (`cropVarietyId: null`) atau khusus per komoditas (`kg` atau `pack` + `packWeightGrams`).
   - `createSalesV2Tx` membuat `SalesOrder` V2 + `Invoice` (`INV-YYYY-XXXX`) **secara atomik**; stok dan kas belum berubah.
   - Pengiriman (`dispatchSalesPartialTx`) memotong `InventoryItem` hasil panen (`SALES_DISPATCH`).
   - Beberapa faktur belum dibayar dari pelanggan sama dapat digabung (`groupInvoicesTx` → `INV-G-<UUID>`, faktur asal diberi `supersededByInvoiceId`, `SalesOrder` diberi `groupedInvoiceId`) atau dipisah kembali (`splitInvoiceGroupTx`).
   - Pembayaran (`recordCustomerPaymentTx`) mewajibkan `settings.paymentMapping` yang aktif & cocok tipe akun (`compatibleAccount`), lalu membuat `Payment` + `CashTransaction` `PEMASUKAN`. Reversal pembayaran memulihkan piutang dan membuat jurnal pembalik kas `reversalVersion: 2`.
5. **Pelatihan → Booking → Agenda + Invoice/Piutang + Sayur Latihan (250g) → Kas & Estimasi:**
   - `saveBookingTx` membuat `TrainingEvent` (dengan objek `booking`), `AgendaEvent` (`training-<id>`), dan `Invoice` (`INV-T-<UUID>`) lengkap dengan `dpRequiredIdr` & `dpDueDate`.
   - Pembayaran DP/pelunasan dicatat melalui modul **Piutang** → masuk `CashTransaction`.
   - Pendapatan kontrak baru masuk rekap Bisdev setelah `finishBookingTx` mengubah status menjadi `COMPLETED`.
   - **Sayur pelatihan** (`saveTrainingProduceTx`): 1 pack = 250 g dari siklus meja aktif → mencatat `CashTransaction` `PEMASUKAN` secara langsung **dan** menambahkan `trainingSales` ke `PlantingCycle` sehingga menurunkan `forecastRemaining()` tanpa double count panen gudang.
6. **Website Manager → Website Publik (Ditahan):**
   - `pf_cms_catalog_products` menautkan produk `ready` ke `inventory_item_id` (backend mencegah arsip barang gudang yang masih terpetakan ke katalog CMS!).
   - Draft CMS terpisah dari `pf_website_publication`; hanya `OWNER` yang dapat menerbitkan snapshot atomik.

### Diagram Aliran Data (Data Flow)

```mermaid
flowchart LR
    subgraph Prod["Alur Produksi"]
        NB["NurseryBatch"] --> PC["PlantingCycle V2\n(snapshot forecast)"]
        PC --> HR["HarvestRecord V2\n(A/B/OFF/ROMPESAN)"]
        HR --> PB["PackingBatch"]
        HR --> IM["InventoryMovement\n(HARVEST_RECEIPT)"]
    end
    subgraph Ops["Pembelian & Persediaan"]
        SUP["Supplier"] --> PO["Purchase V2"]
        PO -- "terima penuh/sebagian" --> IM
        IM --> INV["InventoryItem\n(currentStock)"]
        PO -- "FARM_CASH / Reimburse" --> CT["CashTransaction\n(ledger kas)"]
    end
    subgraph Com["Penjualan & Piutang"]
        CUST["Customer + Tariffs"] --> SO["SalesOrder V2"]
        SO -- "dispatch" --> IM
        SO --> INVR["Invoice\n(single / group INV-G)"]
        INVR --> PAY["Payment"]
        PAY -- "via paymentMapping" --> CT
        PAY -. "update paidAmountIdr" .-> INVR
    end
    subgraph Trn["Pelatihan & Bisdev"]
        PKG["TrainingPackage"] --> BK["TrainingEvent\n(booking)"]
        BK --> AG["AgendaEvent"]
        BK --> INVT["Invoice\n(INV-T + DP)"]
        INVT --> PAY
        BK --> TP["TrainingProduceSale\n(250g/pack)"]
        TP -- "kurangi sisa estimasi" --> PC
        TP -- "kas langsung" --> CT
    end
    subgraph Web["CMS (Ditahan)"]
        INV -. "guard inventory_item_id" .-> CMS["pf_cms_catalog_products"]
        CMS -- "Owner publish" --> PUB["pf_website_publication"]
    end
```

---

## E. Struktur Database & Integritas Transaksi

### Dua Lapisan Skema yang Berbeda (`[KODE]` `[SUPABASE-META]`)
1. **Runtime JSONB Aktif (`public.pf_runtime_state`):**
   - Kolom: `id smallint PK CHECK (id=1)`, `version int >= 0`, `payload jsonb`, `bootstrap_hash text`, `updated_at timestamptz`.
   - RLS enabled, **tanpa policy**, `REVOKE ALL` dari `PUBLIC, anon, authenticated`, hanya `service_role`.
   - Menyimpan 27 koleksi `tableNames` (sesuai `db.ts` tanpa `syncQueue`, `authSessions`, `loginAttempts`), termasuk `settings.worktables` (`fixed`, `payroll`, `rab`, `office`, `facilities`, `electricity`, `hydro`) dan `monitoringLogs` historis yang difilter dari snapshot klien namun tetap memakan kuota 6 MB!
2. **Tabel Relasional CMS & Publikasi (Aktif di Supabase):**
   - `pf_cms_revision`, `pf_cms_site_settings`, `pf_cms_site_strings`, `pf_cms_page_sections`, `pf_cms_content_posts`, `pf_cms_content_placements`, `pf_cms_catalog_products`, `pf_cms_catalog_programs`, `pf_cms_audit`, `pf_cms_publication_history`, `pf_website_publication`.
   - `pf_cms_*` tidak punya policy langsung (diakses via `SECURITY DEFINER` RPC & service role).
   - **Jumlah baris metadata read-only di Production saat audit (`fecttvtxbvdzgwmdwrbk`):** `pf_cms_catalog_products` (9), `pf_cms_catalog_programs` (3), `pf_cms_site_strings` (20), `pf_cms_page_sections` (1), `pf_cms_audit` (75), `pf_website_publication` (1), `pf_cms_publication_history` (1).
3. **Tabel Relasional Operasional (Migrasi `0000`–`0004`, saat ini `0 rows`):**
   - Production hanya punya **9 tabel awal** (`staff_profiles`, `growing_areas`, `crop_varieties`, `planting_cycles`, `monitoring_logs`, `harvest_records`, `incidents`, `incident_history`, `cash_transactions`).
   - Staging punya **lengkap 26 tabel operasional** (+ `nursery_batches`, `transplant_allocations`, `tasks`, `suppliers`, `inventory_items`, `inventory_movements`, `purchases`, `purchase_items`, `packing_batches`, `customers`, `sales_orders`, `sales_order_items`, `invoices`, `financial_accounts`, `payments`, `audit_logs`, `application_settings`).
4. **Schema Privat `pagifarm_import` (terlihat di Supabase Advisors):**
   - Production: `module_datasets`, `monitoring_review`, `runtime_checkpoint`, `source_files`, `source_rows` (RLS on, no policy).
   - Staging: `module_datasets`, `source_files`, `source_rows`.

### Aturan Validasi & Perlindungan Integritas (`[KODE]`)
- **Aritmetika Uang & Berat:** Integer IDR (menggunakan `BigInt` di `moneyFromMilli`), gram bulat, kuantitas stok `milli` (maks 3 desimal untuk kg/liter; bulat untuk unit diskrit seperti `pcs`, `pack`, `botol`).
- **Optimistic Concurrency:** `expectedUpdatedAt` pada hampir semua mutasi edit/arsip/hapus, plus `version` global pada `pf_runtime_state`.
- **Idempotency:** UUID `requestId` / `idempotencyKey` pada `SalesOrder`, `Purchase`, `Payment`, `InventoryMovement`, `CashTransaction`, `TrainingProduceSale`, `groupInvoicesTx`.
- **Immutable Audit & Reversal:** Transaksi keuangan/pembayaran yang sudah dibukukan tidak boleh dihapus permanen — menggunakan `isReversal` + `reversalVersion: 2`. Penghapusan/pengarsipan master di `removeManagedRowEngine.ts` memblokir data dengan stok ≠ 0, transaksi terbuka, referensi produksi, atau pemetaan katalog CMS.
- **Celah Integritas / Risiko Skema yang Terdeteksi (`[ANALISIS]`):**
  - Penomoran `orderCode` (`PJL-...`) dan `invoiceNumber` (`INV-YYYY-XXXX`) memakai `.count() + 1` (berisiko bentrok jika suatu saat ada baris yang pernah dihapus atau saat race di luar serializer).
  - Nomor invoice gabungan (`INV-G-<UUID>`) dan pelatihan (`INV-T-<UUID>`) memakai UUID penuh — tidak ramah dibaca pelanggan.
  - `salesV2Schema` membatasi maksimal **30 baris item per SalesOrder** (`max(30)`), sehingga invoice 100+ item hanya bisa terjadi dari gabungan ≥ 4 pesanan (atau jika batas ini sengaja dinaikkan di Batch 36).
  - Indeks FK belum lengkap pada tabel relasional dormant di Production (8 `unindexed_foreign_keys` `INFO` dari advisor — belum berdampak selama memakai `pf_runtime_state`, namun wajib dibereskan jika nanti migrasi ke relasional).

---

## F. Status Pengembangan

### Verifikasi Versi & Checkpoint
| Sumber | Versi / Build | Catatan |
|---|---|---|
| `package.json` & `release-policy.json` (`[KODE]`) | **`2.2.5`** (min `2.1.4`) | Cocok dengan target **v2.2.5 Batch 35** |
| Laporan `QA_PagiFarm_OS_Batch35.md` (`[KLAIM-QA]`) | v2.2.5, commit `0124b92`, Netlify `6b29096458b96a81001111c9`, `217/217` tes / 44 file lulus | Tidak dijalankan ulang pada Fase 0 |
| Supabase Production `pagifarm-api` (`[SUPABASE-META]`) | **v18 ACTIVE** (updatedAt epoch `1797851413244`) | Cocok dengan klaim QA Batch 35 |
| Supabase Staging `pagifarm-api` (`[SUPABASE-META]`) | **v4 ACTIVE** | **Tertinggal jauh dari v18!** |

> **Catatan:** Folder `c:\.nduypagifarm` bukan repositori `.git` (handover berbasis arsip ZIP), sehingga commit hash `0124b92` tidak dapat diverifikasi lokal dari git history.

### Status Fitur
- **Sudah selesai di kode (menunggu verifikasi manual lintas peran/perangkat):**
  - Shell aplikasi, auth/RBAC/override, setup owner, PWA update gate, fail-closed env guard.
  - Produksi V2 (Persemaian, Penanaman, Estimasi, Realisasi multi-grade, Sortasi/Pengemasan).
  - Monitoring V2 (pH/PPM awal-akhir terpisah, mL nutrisi), Temuan & riwayat, Tugas & notifikasi terjadwal.
  - Persediaan & Pembelian V2 (terima sebagian, bayar kas/pribadi, reimburse, reversal).
  - Pelanggan + tarif khusus kg/pack, Penjualan V2 + kirim sebagian, Piutang + gabung/pisah faktur + payment mapping.
  - Pelatihan V2 (master paket, booking, DP, terlaksana/Bisdev, sayur pelatihan 250 g).
  - Worktables (7 tabel pendukung), Impor CSV/XLSX (4 jenis, maks 100 baris), Laporan PDF/XLSX dasar.
  - Batch 35: tombol hapus/arsip/batal/koreksi ber-guard & ber-audit lintas modul operasional & master.
- **Baru sebagian berfungsi / terbatas:**
  - **Invoice / PDF:** hanya 13 baris teks polos (`printInvoice.ts`), **tidak menampilkan item untuk invoice pelatihan**, tanpa logo/tabel/header berulang/tanda tangan/rekening/DOCX.
  - **Website Manager:** UI 8 tab & RPC lengkap, tetapi `MANAGER` belum punya `cms.manage` default; di production ada 1 record publikasi (`pf_cms_publication_history`), namun alur publish/hide/withdraw + website publik belum diuji end-to-end dengan pemilik.
  - **Offline Mode:** hanya berlaku di mode `demo` lokal; mode `supabase` **tidak bisa menyimpan antrean offline** (`fake-indexeddb` ephemeral).
  - **Arsip Excel / Riwayat Modul:** endpoint `moduleHistory`, `excelArchiveCatalog`, `excelArchiveRows` di `server/api.mjs` kini sengaja mengembalikan array kosong (legacy stub).
- **Belum dikerjakan:**
  - **Invoice Builder fleksibel (Batch 36)** + ekspor PDF A4 adaptif & DOCX editable.
  - Migrasi dari single-JSON `pf_runtime_state` (batas 6 MB) ke tabel relasional penuh.
  - Integrasi AI nyata (masih disabled placeholder).
  - Uji manual menyeluruh lintas peran, perangkat HP/desktop, multi-user konflik versi, dan backup/restore.

### Technical Debt & Masalah Belum Terverifikasi
1. **Drift Staging vs Production:** Staging Edge API tertinggal di `v4` sementara Production di `v18`; skema tabel relasional Staging & Production tidak sama.
2. **Batas Arsitektur 6 MB & Race Global:** `pf_runtime_state` tidak skalabel jangka panjang dan rentan `409 Conflict` saat 2+ staf menyimpan bersamaan; `monitoringLogs` historis ikut memperbesar JSON walau disembunyikan dari klien.
3. **`fake-indexeddb` di `dependencies` produksi:** memperbesar bundle client (walau disengaja agar tidak ada kebocoran data di IndexedDB browser).
4. **Inkosistensi `store.ts`:** `createSupplier` dan `createInventoryItem` (baris 31–32) langsung memanggil `cloudCommand` tanpa cabang lokal `isCloud`.
5. **UX Tidak Seragam:** `ReceivablesPage.tsx`, `InvoiceTools.tsx`, dan `TrainingProducePanel.tsx` masih memakai `window.prompt()` / `window.confirm()`, sementara modul baru memakai `Modal`.
6. **Hardcode `PACKAGE_TEMPLATES` tersisa** di `src/features/training/TrainingPage.tsx` (berdampingan dengan `settings.trainingPackages` dinamis).
7. **CORS `*`** pada `server/api.mjs` dan **Leaked Password Protection nonaktif** di Supabase Auth.
8. **Dokumen repo sangat usang** (lihat tabel kontradiksi di Bagian I).
9. **Belum terverifikasi:** seluruh QA Batch 35 hanya otomatis (Vitest/lint/typecheck/build) tanpa uji browser login, uji sentuh HP, uji matriks peran, atau uji transaksi staging/produksi.

---

## G. Pemahaman Kebutuhan Invoice Builder (Batch 36)

### Analisis Kondisi Saat Ini (`[KODE]`)
- `src/services/reporting/printInvoice.ts` hanya **13 baris** `jsPDF` teks berbaris (`pdf.text()`), **tanpa AutoTable**, tanpa logo, tanpa border/tabel, tanpa footer/nomor halaman, tanpa blok pembayaran/tanda tangan.
- **Bug nyata:** `BookingPanel.tsx` baris 33 memanggil `printInvoice(inv, c, [])` (array `orders` kosong), sehingga **invoice pelatihan/edukasi tidak mencetak rincian paket, jumlah peserta, pendamping, maupun benefit/fasilitas**.
- `InvoiceTools.tsx` langsung men-download PDF tanpa preview, tanpa pemilihan template, dan memakai `INV-G-<UUID>` / `INV-T-<UUID>` mentah sebagai nomor & nama file PDF (belum di-sanitize untuk karakter ilegal filename).

### Analisis Template DOCX Anonim Referensi (`[KODE]` XML inspection)
Dari `PagiFarm_Gemini_02_Invoice_dan_Referensi_Master/REFERENSI/`:
1. **`Template_Pemesanan_Edukasi_Anonim.docx`**
   - Ukuran **A4** (`11900 × 16840` twips ≈ 210 × 297 mm), margin sangat rapat (`left 283`, `right 425`, `top 1200`, `bottom 280` twips), 1 gambar embedded (`word/media/image1.jpeg`).
   - Struktur: Judul `INVOICE PEMESANAN KUNJUNGAN EDUKASI` → Info Header (No. Invoice, Tanggal Invoice, Tanggal Kunjungan, Waktu Kunjungan, Status Bayar) → Blok *DITAGIHKAN KEPADA* (Nama EO/Klien, Contact Person, No. HP/WA, Email, Alamat, Jml. Rombongan Peserta, Keterangan) → **Tabel item 4 kolom** (`No | Paket | Jumlah | Harga/pax (Rp) | Subtotal (Rp)` dengan baris subtotal/total `colspan=3` & `colspan=4`) → **Detail Benefit 2 kolom** (checklist `✓`) → **Detail Pembayaran** (Bank, No. Rekening, Atas Nama, instruksi kirim bukti) → Tanda tangan (`Hormat kami, Supervisor PagiFarm`).
2. **`Template_Pelunasan_Edukasi_Anonim.docx`**
   - Ukuran **A4** (`11900 × 16840` twips), margin kiri/kanan `283` twips, 1 gambar embedded (`word/media/image1.jpeg`).
   - Struktur: Judul `INVOICE PELUNASAN KUNJUNGAN EDUKASI` → **Tabel Metadata 4×3** (No. Invoice, Tanggal Invoice, Tanggal Kunjungan, Status Bayar, Waktu Kunjungan, **Tanggal Pelunasan**) → Blok *DITAGIHKAN KEPADA* (+ field **Tujuan Kunjungan**) → **Tabel item 4×8** dengan **`vMerge` (merge vertikal baris Subtotal & Diskon)** dan baris `TOTAL PEMBAYARAN` dengan 2 sel `colspan=2` → **Detail Pembayaran** (+ field **Batas Waktu**, mis. *Maks. H-2 sebelum kunjungan*) → catatan & tanda tangan.
3. **Referensi tambahan yang disebutkan di `04_INVOICE_BUILDER_SPEC.md`:** Hydroponic Store/delivery & Outing Class/Agro-Education/booking-DP (**3 gambar referensi tidak terdapat di paket 02**, hanya di arsip privat 05 — lihat Bagian J).

### Kebutuhan Desain Target & Integrasi Data
- **Pemisahan tegas:** `InvoiceRecord` (data finansial immutable dari engine `commerceV2` / `commercialWorkflow`) **dipisahkan** dari `InvoiceDocumentTemplate` & `InvoicePresentationDraft` (layout, kolom opsional, label, benefit, catatan, merge sel presentasi). **Editor tidak boleh mengubah total/saldo transaksi resmi.**
- **Jenis Invoice yang harus didukung:** Penjualan/pengiriman sayur (kg & pack), Invoice gabungan (multi-order), Booking Edukasi/Pelatihan, DP, dan Pelunasan.
- **Tabel fleksibel & Merge Cells aman:**
  - Stable ID baris/kolom; tambah/hapus/duplikasi baris & kolom pada blok presentasi/catatan.
  - `rowSpan` / `colSpan` **hanya pada sel presentasi/non-hitung** dengan validasi grid anti-overlap, anti-orphan span, dan larangan merge kolom kalkulasi (qty, tarif, subtotal, total, dibayar, sisa).
- **Integrasi Pembayaran & Snapshot:** Menarik snapshot tarif/gram/pack, diskon, ongkir, `dpRequiredIdr`, `dpDueDate`, `paidAmountIdr` dari `Payment`, sisa dari `calculateOutstandingReceivable()`. Perubahan template di masa depan tidak mengubah snapshot invoice historis.
- **Dua Output dari Satu Model Data/Layout:**
  - **PDF A4:** teks tajam (vector `jsPDF` + `AutoTable`, bukan raster screenshot), logo rasio terjaga, header tabel berulang, text wrapping alamat/benefit panjang, pagination 1 / 20+ / 100+ item, footer nomor halaman, blok total/tanda tangan tidak terpotong.
  - **DOCX editable:** ukuran A4, border rapi, dukungan `gridSpan`/`vMerge`, repeat header row (`tblHeader`), dapat dibuka/diedit di Word & LibreOffice (memerlukan evaluasi library ringan seperti `docx` atau XML generator teruji + `fflate` yang sudah ada).

### Risiko Implementasi Invoice Builder (`[ANALISIS]`)
1. **Ukuran Payload 6 MB:** Jika template/draft layout atau snapshot gambar logo base64 disimpan ke dalam `pf_runtime_state`, JSON akan cepat mendekati batas 6 MB! **Mitigasi:** simpan referensi aset logo statis/Storage URL, bukan base64 di JSON, dan pisahkan template/snapshot dokumen atau batasi ukuran revisi.
2. **Desinkronisasi Visual PDF vs DOCX:** Rendering A4 dari `jsPDF/AutoTable` vs OpenXML (`word/document.xml`) memiliki engine layout teks berbeda (wrapping/height). **Mitigasi:** satu *Document AST/model* terstruktur + fixture sintetis uji visual wajib (1, 20+, 100+ item).
3. **Batas `max(30)` item per SalesOrder:** Harus diuji dengan invoice gabungan ≥ 4 order untuk skenario 100+ item.
4. **Nomor Invoice Tidak Ramah Pelanggan:** `INV-G-<UUID>` dan `INV-T-<UUID>` terlalu panjang untuk header cetak dan berpotensi merusak tata letak kolom metadata sempit. Perlu strategi display code pendek yang konsisten tanpa mengubah ID relasi internal.
5. **Merge Cell Rusak di AutoTable/DOCX:** Salah menghitung `rowSpan`/`colSpan` saat pagination (page break tepat di tengah `vMerge`) menyebabkan tabel rusak/hilang. **Mitigasi:** larang `vMerge` pada baris item dinamis; izinkan merge hanya di header/summary/blok tetap dengan `keepTogether`.
6. **Kebocoran Data Asli dari Arsip:** Pastikan detail bank/kontak/rekening dikonfigurasi di Settings/Profil Invoice, **bukan di-hardcode** dari contoh template asli.
7. **Kinerja Mobile & Undo/Autosave:** Editor spreadsheet di HP rawan lambat/hilang ketikan. Perlu state draft terisolasi, undo/reset, dan tidak auto-commit mutasi ke `pf_runtime_state` di setiap keystroke (mencegah badai HTTP `409`).

---

## H. Rencana Kelanjutan (Setelah Persetujuan)

> Pengembangan website publik (`Living Experience`, paket 03–04) **tetap DITAHAN** sampai OS siap produksi dan disetujui pemilik.

| Prioritas | Ruang Lingkup | Dependencies | Acceptance Criteria |
|---|---|---|---|
| **P0 — Stabilitas & Fondasi Operasional** | 1. Sinkronkan `pagifarm-api` Staging agar sejajar Production (`v18`) dan dokumentasikan drift skema. <br>2. Aktifkan *Leaked Password Protection* di Supabase Auth. <br>3. Perbaiki `store.ts` (`createSupplier`/`createInventoryItem` branch `isCloud`). <br>4. Selaraskan `MANAGER` + `cms.manage` (keputusan pemilik: default grant atau tetap override). | Akses & persetujuan pemilik pada Staging/Auth. | Staging & Prod menjalankan sumber API yang sama; tidak ada discrepancy role tanpa persetujuan; test lokal `demo` supplier/inventory tidak gagal. |
| **P1 — Invoice Builder (Batch 36)** | **M1:** Skema `InvoiceDocumentTemplate` + model AST terpisah, editor tabel fleksibel + merge aman, preview HTML A4 dengan fixture sintetis (Edukasi Pemesanan & Pelunasan, Store/Delivery, Gabungan), feedback visual pemilik. <br>**M2:** Export **PDF A4** (jsPDF/AutoTable vector) & **DOCX** (editable OpenXML), integrasi penuh ke `ReceivablesPage`, `InvoiceTools`, `SalesPage`, & `BookingPanel` (memperbaiki bug item pelatihan kosong), nomor tampilan invoice ramah cetak, konfigurasi rekening/kontak/T&C di Settings, regression tests (1, 20+, 100+ item). | Keputusan format nomor invoice, bank/rekening & logo resmi, serta 3 gambar referensi (jika masih diperlukan). | Hitungan identik dengan engine (`83 pack × 250g = 20,75kg; Rp373.500 - Rp300.000 = Rp73.500`); merge/unmerge tanpa overlap; PDF & DOCX lulus inspeksi visual A4 multipage; tidak mengubah nilai invoice posted; tidak menyimpan base64 logo ke `pf_runtime_state`. |
| **P2 — Kesiapan Produksi & Hardening** | **M3:** Smoke test OS lintas modul di **Staging** (save/reload, matriks 5 peran, konflik multi-device `409`, PWA soft/mandatory update, backup/restore). Ganti `window.prompt`/`window.confirm` tersisa ke Modal. Bersihkan `PACKAGE_TEMPLATES` hardcode. Perketat CORS Edge Function. <br>**M4:** Deploy OS ke domain sama setelah persetujuan. | M1–M2 lulus QA + akun tes staging per peran. | Seluruh checklist E2E staging lulus tertulis; backup teruji; tidak ada error konsol/CSP. |
| **P2+ (Pasca-OS Siap)** | Rencana migrasi keluar dari single-JSON `pf_runtime_state` (batas 6 MB) ke tabel relasional penuh. <br>**M5 (Ditunda):** Validasi end-to-end Website Manager → publikasi → `Living Experience`. | OS stabil & disetujui pemilik. | Keputusan arsitektur migrasi data disetujui; tidak ada data hilang. |

### Strategi Testing
1. **Unit & Contract Tests (Vitest):** Aritmetika integer IDR/gram, kalkulasi DP/partial/gabungan, validasi grid merge/unmerge (anti-overlap), permission guard Backend API, serialisasi AST → PDF/DOCX.
2. **Static & Build Gates:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build:edge`, `npm run build`.
3. **Verifikasi Output Dokumen:** Render sampel PDF (1, 20+, 100+ item, alamat panjang, multipage) dan konversi/buka DOCX di Word/LibreOffice untuk cek border, `vMerge`/`gridSpan`, dan repeat header.
4. **Staging E2E & Role Matrix (Playwright / Manual):** Login per peran (`OWNER`, `MANAGER`, `OPERATOR`, `FINANCE`, `MARKETING`), uji simpan/reload, aksi hapus/arsip/batal/reversal, konflik dua tab/perangkat (`409`), dan tampilan mobile (≤ 390px) & desktop.

---

## I. Bukti Pembacaan & Kontradiksi Dokumen

### File & Simbol Kunci yang Diverifikasi
| Area | Path File | Fungsi / Simbol Utama |
|---|---|---|
| Entrypoint & Shell | `pagifarm-os/src/app/router/AppRouter.tsx`, `routePermissions.ts`, `AppLayout.tsx`, `AppContext.tsx` | `AppRouter`, `ROUTE_PERMISSIONS`, `NAV_GROUPS`, `AppProvider` |
| RBAC & Validasi | `pagifarm-os/src/domain/policies.ts`, `src/lib/releaseConfig.ts`, `src/domain/appRelease.ts` | `ROLE_PERMISSIONS`, `hasPermission`, `validateReleaseConfig`, `clientVersionAllowed` |
| Backend Edge & Media | `pagifarm-os/server/api.mjs`, `server/cmsMedia.mjs`, `scripts/build-edge.mjs` | `handle()`, `run()`, `filterSnapshot()`, `save()`, `serveImage()`, `previews()` |
| Database Client | `pagifarm-os/src/repositories/local/db.ts`, `src/repositories/cloud/client.ts`, `src/repositories/local/store.ts` | `PagiFarmDB` (`PagiFarmOS_Ephemeral`), `request()`, `cloudCommand()`, `cloudRefresh()` |
| Domain & Transaksi | `pagifarm-os/src/types/entities.ts`, `domain/calculations.ts`, `domain/commerceV2.ts`, `domain/commercialWorkflow.ts`, `domain/productionV2.ts`, `domain/trainingProduce.ts`, `domain/worktables.ts`, `domain/websiteCms.ts`, `domain/importBatch.ts` | `moneyFromMilli`, `saleSubtotal`, `calculateCashSummary`, `calculateOutstandingReceivable`, `calculateHarvestForecast`, `forecastRemaining`, `parseCmsMutation` |
| Transactional Engines | `pagifarm-os/src/repositories/local/commerceEngine.ts`, `commercialWorkflowEngine.ts`, `removeManagedRowEngine.ts`, `removeOperationalEngine.ts`, `trainingProduceEngine.ts`, `financialAccountEngine.ts` | `createSalesV2Tx`, `createPurchaseV2Tx`, `groupInvoicesTx`, `splitInvoiceGroupTx`, `saveBookingTx`, `finishBookingTx`, `removeManagedRowTx`, `saveTrainingProduceTx` |
| Invoice & Reporting | `pagifarm-os/src/services/reporting/printInvoice.ts`, `exportPdf.ts`, `exportExcel.ts`, `src/features/receivables/InvoiceTools.tsx`, `ReceivablesPage.tsx`, `src/features/training/BookingPanel.tsx` | `printInvoice`, `exportToPdf`, `exportToExcel`, `InvoiceTools`, `ReceivablesPage`, `BookingPanel` |
| Template DOCX | `PagiFarm_Gemini_02_Invoice_dan_Referensi_Master/REFERENSI/Template_Pemesanan_Edukasi_Anonim.docx`, `Template_Pelunasan_Edukasi_Anonim.docx` | Ekstraksi XML `word/document.xml` (`pgSz`, `pgMar`, `tbl`, `gridSpan`, `vMerge`) |
| SQL & PWA | `pagifarm-os/supabase/migrations/0000_initial_schema.sql`, `0002_rls_and_functions.sql`, `0003_rls_hardening.sql`, `0005_runtime_pilot.sql`, `public/sw.js`, `scripts/precache.mjs`, `netlify.toml`, `package.json`, `release-policy.json` | `pf_runtime_state`, `get_active_staff_role`, SW cache & `PF_ACTIVATE_RELEASE` |
| Modul UI Sampel | `src/features/sales/SalesPage.tsx`, `customers/CustomersPage.tsx`, `finance/FinancePage.tsx`, `training/TrainingPage.tsx`, `training/TrainingProducePanel.tsx`, `website/WebsiteManagerPage.tsx`, `worktables/WorktablePanel.tsx`, `dashboard/DashboardPage.tsx`, `settings/SettingsPage.tsx`, `tests/unit/batch35.test.ts` | `SalesPage`, `CustomersPage`, `FinancePage`, `TrainingPage`, `WebsiteManagerEnabledPage`, `WorktablePanel` |

### Daftar Kontradiksi Dokumen vs Fakta Aktual (dan Sumber Otoritas)
| Topik | Klaim Dokumen | Fakta Aktual | Sumber Paling Valid |
|---|---|---|---|
| **Versi OS & Supabase** | `README.md`: "v2.0 — Pilot"; `docs/IMPLEMENTATION_STATUS.md`: "v1.4" & "Supabase frontend belum terhubung"; `HANDOFF_STATUS.md`: "Batch 03 / DO NOT DEPLOY"; `GEMINI_SOURCE_HANDOFF.md`: "Batch 02, 72/72 tes" | Aplikasi aktual adalah **`2.2.5`** (`package.json`, `release-policy.json`), Supabase Edge API v18 aktif di Production | **`package.json` + `server/api.mjs` + `[SUPABASE-META]`** |
| **Hak `MANAGER` pada CMS** | `Struktur_Menu_PagiFarm_OS_v2.2.5.md`: "Owner & Manajer Operasional bisa mengedit draf" | `ROLE_PERMISSIONS.MANAGER` di `src/domain/policies.ts` **tidak memiliki** `cms.manage` (harus lewat `permissionOverrides`) | **`src/domain/policies.ts`** |
| **Status Publikasi CMS Prod** | `HANDOFF_STATUS_PagiFarm_2026-12-21_Batch25.md`: "revisi 56 dan nol publikasi" | Production `pf_cms_publication_history` kini memiliki **`rows: 1`** dan `pf_website_publication` **`rows: 1`** | **`[SUPABASE-META]` (`list_tables`)** |
| **Penyimpanan Offline Prod** | `docs/OFFLINE_SYNC_DESIGN.md` & keberadaan tabel `SyncQueueItem` mengesankan adanya sinkronisasi offline penuh | Di mode `supabase`, `db.ts` memakai `fake-indexeddb` di RAM (`PagiFarmOS_Ephemeral`); tidak ada offline write queue | **`src/repositories/local/db.ts` & `src/repositories/cloud/client.ts`** |
| **Status `npm audit`** | `docs/IMPLEMENTATION_STATUS.md`: "14 kerentanan" vs `HANDOFF_STATUS.md` Batch 02: "zero audit findings" | Belum dijalankan ulang di Fase 0 (read-only tanpa install/audit baru) | **Perlu dijalankan di fase eksekusi** |
| **Paket Pelatihan Hardcode** | `BookingPanel.tsx` & `Struktur_Menu`: master paket dinamis | `TrainingPage.tsx` masih menyisakan `PACKAGE_TEMPLATES` (`Paket 1`–`5`) statis | **`src/features/training/TrainingPage.tsx`** |
| **Staging vs Production** | `00_MULAI_DI_SINI.md` merekomendasikan uji di staging | Staging Edge API masih **`v4`** dan skema 38 tabel; Production API **`v18`** dan skema 21 tabel | **`[SUPABASE-META]`** |

---

## J. Hal yang Belum Dipahami & Pertanyaan Terbuka

### File / Informasi yang Tidak Diakses atau Tidak Tersedia
1. **`PagiFarm_Gemini_05_ARSIP_PRIVAT_hanya_jika_diperlukan/`** — sengaja **tidak dibuka** sesuai instruksi (mengandung arsip privat, contoh invoice asli, dan zip SQL historis).
2. **3 gambar referensi Invoice tambahan** (Hydroponic Store/delivery & Outing Class/Agro-Education/booking-DP) yang disebut dalam `04_INVOICE_BUILDER_SPEC.md` tidak ada di paket `02` (kemungkinan berada di paket `05`).
3. **Isi baris database (termasuk payload `pf_runtime_state`, `pf_cms_*`, dan daftar akun)** — sengaja **tidak dibaca** untuk menjaga privasi dan aturan Fase 0.
4. **Riwayat Git & commit `0124b92`** — folder workspace bukan repositori `.git`, sehingga hash commit tidak dapat diverifikasi lokal.
5. **Hasil test terminal & build (`typecheck`, `lint`, `vitest`, `build`, `npm audit`)** — tidak dijalankan ulang pada Fase 0; angka `217/217` dikutip sebagai `[KLAIM-QA]`.
6. **Status live Netlify deploy & konfigurasi environment secret** — tidak ada akses MCP Netlify/dashboard environment.

### Pertanyaan Kunci Sebelum Masuk ke Fase Berikutnya
1. **Referensi Visual Invoice (Batch 36):** Apakah Anda bersedia membagikan/menunjuk 3 gambar referensi *Hydroponic Store* & *Outing Class/Agro-Education* (yang telah disanitasi), atau cukup menggunakan 2 DOCX anonim di paket `02` sebagai acuan tata letak awal?
2. **Identitas Visual & Pembayaran Invoice:** Data apa saja yang akan dimasukkan sebagai *default konfigurasi* di Pengaturan Invoice (logo resolusi tinggi, nama usaha resmi, alamat, nomor WA/email, rekening bank default, jabatan penandatangan)?
3. **Format Nomor Invoice:** Apakah nomor `INV-G-<UUID>` (gabungan) dan `INV-T-<UUID>` (pelatihan) boleh ditambah **nomor tampilan ramah cetak** (mis. `INV-G-2026-0001` / `INV-EDU-2026-0001`) dengan tetap mempertahankan ID relasi internal?
4. **Batas Item & Penyimpanan Template:** Di mana Anda ingin template/draft layout Invoice Builder disimpan — tetap di dalam `pf_runtime_state` (dengan risiko mendekati batas 6 MB), atau membuat tabel/migrasi Supabase **additive** terpisah (mis. `pf_invoice_templates` / `pf_invoice_documents`)?
5. **Izin `MANAGER` pada Website Manager:** Apakah `MANAGER` memang seharusnya punya `cms.manage` secara default di kode, atau sengaja tetap harus diberi manual lewat `permissionOverrides` oleh `OWNER`?
6. **Urutan Eksekusi:** Apakah kita mulai dari **P0 (sinkronisasi Staging `pagifarm-api` v4→v18 & cek perbaikan kecil)** terlebih dahulu, atau langsung masuk ke **M1 Invoice Builder** (editor + preview lokal sintetis) untuk mendapat feedback awal lebih cepat?
