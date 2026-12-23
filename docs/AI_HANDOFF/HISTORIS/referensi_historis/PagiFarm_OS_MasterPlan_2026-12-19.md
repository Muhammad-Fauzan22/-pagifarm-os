# PagiFarm OS — Master Plan pengembangan lanjutan
**Verkanta Digital | 19 Desember 2026 WIB | INTERNAL / PRIVAT**

## 0. Keputusan awal dan batas pekerjaan
Ini merupakan pekerjaan atas aplikasi existing, bukan membangun ulang sistem ERP baru dan bukan pemindahan basis data. Sumber spesifikasi: Master Prompt V2 REAL DATA dan Data Contracts, kemudian checkpoint/MASTER_PROMPT_Akun_Baru 19 Desember 2026 yang mengoreksi status historis; jika bertentangan, hasil read-only terbaru mengungguli status historis. Urutan pekerjaan: baseline, QA, integritas data, native workflows, UX dan reporting, lalu Website Manager. Website Living Experience terpisah; tidak ada deployment, push GitHub, SQL mutasi, reset, maupun penggunaan layanan berbayar pada tahap planning.

## 1. Bukti baseline aktual — read-only
| Komponen | Verifikasi | Keputusan |
|---|---|---|
| GitHub private | Muhammad-Fauzan22/-pagifarm-os; hak admin/pull/push tersedia. main = 625723816846285ad35efc5a6c3c8464153026cb (Initial commit); package.json di main 404. Branch feature/v3-monitoring-import-batch02 = 624ac89a43909207a51ea2b1ecbf529eede70e75 (cocok checkpoint lama). | Jangan mengembangkan dari main atau force push. Bandingkan branch Batch02 dan snapshot kumulatif, rencanakan branch baru dari basis relevan setelah audit lokal. |
| Supabase | Project existing fecttvtxbvdzgwmdwrbk, ACTIVE_HEALTHY, PostgreSQL 17, Asia Tenggara. Runtime id 1 version 50; 925 monitoring, 81 kas, 22 customer, 26 inventory, 1 sales order, 2 purchase, 1 invoice, 1 payment, 2 nursery, 3 planting cycle, 0 harvest, 0 training events, 55 areas, 8 crops. | Runtime JSONB masih authoritative. Jangan reset atau reimport. Angka area termasuk seluruh collection; belum sama dengan validasi jumlah meja fisik. |
| Edge | pagifarm-api v7 ACTIVE; verify_jwt=false; SHA-256 file index.js server dan ZIP handover sama: ce30b5200b08fb7f3f12464b4c5297caa4f539258ed3fadec20792bffbbe5c51. | Pertahankan server-side auth/permission; tidak ada alasan redeploy fungsi yang identik. |
| Raw archive | 9 workbook, 9.974 source rows, 23 module_datasets. Hash dan row count masing-masing workbook cocok dengan manifest lokal dan salinan Gemini. | Raw archive sudah staged. Klasifikasi dan normalisasi incremental, bukan import ulang. |
| CMS | Query katalog 5 nama tabel inti mengembalikan 0 baris; migrasi content_posts/content_placements terdapat di source website saja. | Integrasi CMS belum terpasang pada DB existing. Tidak jalankan SQL website sebelum alignment role dan API. |
| Netlify | Plugin profile dan team berhasil; team Owner Free terlihat, tetapi 2 site yang terdaftar tidak bernama pagifarm-os. Get site handover ID 854ba5c0-3bb7-4d17-9dc7-9d5613f7c957 INVALID_ARGUMENT. Search pagifarm [] dan daftar team tidak memuat site itu. | Akses target belum terverifikasi, tidak bisa menyatakan versi live saat ini. Minta konfirmasi team/site existing sebelum publikasi; jangan membuat/mengubah site lain. |
| Figma | whoami berhasil, akun Muhammad Fauzan, paket Starter. | Dapat dipakai untuk UX review/prototype sesuai izin; bukan dependensi runtime. |
| Google Drive/Sheets | Tersedia di directory tetapi belum terpasang. | Opsional; tidak perlu karena seluruh Excel lokal tersedia. |
| Superdesign/Kite | Tidak muncul sebagai tool aktif maupun hasil pencarian nama di directory. | Jangan mengandalkan plugin ini. |
| Local coding | Node v24.24.0, npm 11.21.3, Python openpyxl 3.1.5, Blender executable tersedia. | Pekerjaan offline dapat dilanjut; node_modules tidak disertakan; lifecycle QA npm perlu dependency resolve, belum diuji pada sesi ini. |

Snapshot runtime diperiksa via SELECT yang hanya mengambil metadata/count, bukan pemindahan isi transaksi. Enam migrasi Supabase tercatat (core foundation, runtime pilot, private import staging, monitoring review, Excel archive owner read, module history read models). Tidak ada mutasi cloud.

## 2. Urutan sumber, arsip, dan kandidat
Seluruh enam ZIP baru/lama yang tersedia secara lokal lulus CRC; nested source Gemini diekstrak. SHA manifest handover 197 entri dan paket privat 37 entri diverifikasi dengan sha256sum. Dua kandidat produksi di handover juga lulus CRC.
- **Sumber pengembangan utama:** PagiFarm_OS_01_Source_dan_Handover.zip / 01_source_code/pagifarm-os.
- **PagiFarm_OS_V4_Excel_Archive_Source.zip**: versi pembanding yang lebih lama. Diff membuktikan snapshot handover menambah domain/moduleHistory.ts, ModuleHistoryPanel.tsx, tests/moduleHistory.test.ts, migration 0007, perubahan server/API serta halaman banyak modul.
- **PagiFarm_Gemini_Full_Work_Package (1).zip**: baseline Batch02, spesifikasi, kontrak data, 9 Excel original identik dengan arsip privat. Bukan baseline source terbaru.
- **deploy-6b24d9056f3813a71ded7243.zip**: arsip deployment lama Excel Archive; jangan otomatis publish ulang.
- **PagiFarm_OS_Module_History_Production.zip** (nested handover): kandidat 67 file, CRC lulus; belum terbukti login dan mobile QA pada sesi ini.
- **pagifarm-living-experience (5).zip**: website publik separate; blueprint CMS 5 tabel; gunakan untuk kontrak alignment, bukan untuk mengganti React 18 OS dengan React 19 website.
- **PagiFarm_OS_02_Data_Asli_dan_Referensi_PRIVAT.zip**: arsip original dan data turunan; jangan commit, upload ke hosting publik, atau menaruh JSON raw pada bundle frontend. Bukan backup database lengkap.
- Dokumen IMPLEMENTATION_STATUS v1.4 dan metadata package version 2.0.1 adalah dokumen/nomor legacy, tidak membuktikan status current. Checkpoint dan kode aktual lebih baru.

## 3. Arsitektur target — evolusi, bukan rewrite
```
PWA React 18 / TS / Vite / Tailwind 3
   |-- UI, role guard, state/query/cache, form
   |-- domain pure: perhitungan, validasi, kebijakan
   |-- repository API + cache Dexie scoped
   v
pagifarm-api (auth JWT via server, explicit permission, input validation)
   |-- transaksi domain + version / optimistic concurrency
   |-- runtime row id=1 (authoritative pilot)
   |-- private import table + owner-only read models
   |-- attachment storage privat (design/verify)
   +-- eventual public projection untuk Living Experience (published only)
```
Aplikasi OS memakai React 18, bukan stack web publik React 19. Pertahankan separation src/domain, src/repositories, src/services, src/features dan struktur server/api.mjs. Data canonical existing tetap pf_runtime_state. Perubahan satu aksi bisnis harus atomic dalam command yang sama; cek expected version, idempotency key dan konflik. Tidak ada ledger kedua. Relationalization dievaluasi per domain hanya setelah backup, mapping, dual-read verification dan cutover atomik. Jangan gunakan runtime penuh untuk website publik.

## 4. Inventaris asli dan ketentuan rekonsiliasi
Pemindaian XML Excel langsung: setiap sheet dihitung dari row yang memiliki cell value, inline string, atau formula; row kosong berformat saja dikecualikan. Formula dicatat tetapi tidak dieksekusi. Formula cached dihitung hanya jika node value memiliki isi; cached kosong bukan otomatis error atau nol (bisa formula kosong yang disengaja). Empat sheet hidden termasuk dalam 79. 12.093 formula, 5.815 dengan nilai cache nonkosong, 6.278 tanpa nilai cache nonkosong. Ini bukan jumlah transaksi.

| Workbook | Sheet | Baris sumber | Formula | Cache nonkosong | Hidden sheet | SHA sama Gemini |
|---|---:|---:|---:|---:|---:|---|
| Laporan Keuangan Overall.xlsx | 3 | 121 | 41 | 41 | 0 | Ya |
| Laporan PenjualanPagi Farm 2026.xlsx | 6 | 3122 | 4606 | 1776 | 0 | Ya |
| Pagi Farm Bisdev Pelatihan.xlsx | 20 | 639 | 1400 | 1400 | 2 | Ya |
| Pagifarm Inventory Management.xlsx | 13 | 1168 | 1254 | 1217 | 2 | Ya |
| Pengajuan kebutuhan kebun 20_08_2026.xlsx | 20 | 258 | 252 | 252 | 0 | Ya |
| Rekap Monitoring Kebun HARIAN.xlsx | 7 | 4028 | 4353 | 942 | 0 | Ya |
| TOTALAN.xlsx | 3 | 85 | 99 | 99 | 0 | Ya |
| Weekly financial report.xlsx | 6 | 516 | 88 | 88 | 0 | Ya |
| Worksheet Monitoring Kebun Pagi Farm V2.xlsx | 1 | 37 | 0 | 0 | 0 | Ya |
| **TOTAL** | **79** | **9.974** | **12.093** | **5.815** | **4** | **9/9** |

### Work queue per sumber
| Sumber | Target | Risiko & langkah sebelum posting |
|---|---|---|
| Penjualan 2026 + TOTALAN + piutang weekly | customer/product, invoice/sales, payment, return, receivable | Pack ≠ kg, tanggal bayar tidak boleh dibuat, status pembayaran ambigu dan antar-workbook overlap. Tetapkan canonical transaction source. |
| Keuangan overall + Weekly report | kas, expense, payroll, account & reconciliation | Dana pribadi ≠ kas perusahaan; income/expense budget/summary jangan diposting. 80 kas historis sudah diposting; sisa konflik held. |
| Inventory Management | master SKU + snapshot/stock adjustment, nutrisi A/B terpisah | Snapshot tidak membuat purchase/movement semu. Basis nilai dan timestamp stock harus verified. |
| Pengajuan kebutuhan | purchase request, supplier, receipt, reimbursement | Form revisi dan pengajuan berbeda dari receipt/payment. Qty/harga per unit di-review. |
| Rekap monitoring + Worksheet monitoring | pH/PPM, semai, panen, area/cycle | 924 historical monitoring telah diposting. Preserve source and review; tidak mengarang cycle atau timestamp. |
| Bisdev Pelatihan | package/rate/version, booking/event, biaya/pendapatan, profit sharing | 20 sheet, termasuk hidden dan simulasi. Pisahkan budget, target, actual, booking, settlement. |
Seluruh baris relevan harus bisa dilacak ke file SHA + sheet + row, cell coordinates bila perlu. Pisahkan record ID, source key dan business key; generate deterministic ID; preview conflicts dan reason. Klasifikasi: source-reported actual / verified actual / estimate / budget / subtotal / template / duplicate / conflict / invalid / held / posted. Tidak menyimpulkan missing = 0. Simpan nilai asli dan unit; tidak melakukan formula eval bebas.

### Modul historis saat ini
23 dataset / 1.040 baris referensi: finance 468, sales 171, training 13, receivables 8, harvest 64, nursery 33, inventory 104, purchasing 179. Historical panel bukan native stock/cash/event record. Prioritas mendasarnya adalah membuat Owner bisa melihat semua historical data dan kemudian mengubah subset yang benar-benar valid menjadi transaksi native menggunakan approval dan dedup. 523 monitoring held (kategori duplikat, tanpa observasi, invalid, konflik, area), 14 jurnal held, 315 weekly rows perlu reconciliation; angka ini berasal dari checkpoint, bukan klasifikasi ulang row-by-row sesi ini.

## 5. Backlog produk dan acceptance criteria per modul
Status di bawah: "ada source" berarti komponen ditemukan, **bukan sertifikasi end-to-end**. Coding dimulai sesudah QA baseline. P0 wajib untuk melindungi data; P1 core operations; P2 productivity/reporting; P3 integration.

| ID/prio | Modul / jejak kode | Pekerjaan dan kriteria penerimaan |
|---|---|---|
| A01/P0 | AppRouter, AppContext, RequirePermission, server/api.mjs | Fail-closed auth, explicit authorize tiap command, no demo fallback, permission matrix Owner/Manager/operator/custom, signed session, no unauthorized read incl. raw archive/payroll. Role custom tidak dapat grant di atas dirinya. Uji login, logout, reset password sementara, disable/force change, session refresh. |
| A02/P0 | FinancePage, ModuleHistoryPanel, ExcelArchivePanel, domain/moduleHistory.ts | Validasi finance 81 kas; history 23 dataset / 1.040 row dan raw 9 workbook/79 sheet masing-masing sesuai scope, pencarian, pagination, error nyata, all-date range. Owner sees, non-granted denied. |
| A03/P0 | shared data/version, runtime API | Cek optimistic conflict, retry aman, idempotent command per aksi, no duplicate by double click/retry, rollback atomic, audit before/after. Audit ukuran/kuota dengan real measurement. |
| A04/P1 | FarmMapPage, GrowingAreasPage, CropsPage | Denah Kebun.webp final, kode A–F, B7/B8 semai, label ambigu diselesaikan bersama Owner; master kapasitas/tipe edit, map zoom/pan/click/table popup, current crop + occupancy + monitoring + quick action. 55 collection record bukan bukti 55 meja produksi. |
| A05/P1 | NurseryPage, PlantingPage, ForecastingPage | Jumlah baki, tanggal otomatis submit, optional fields, hilangkan jumlah berhasil/input pindah tanam seperti permintaan. Missing crop/siklus muncul empty state dan simpan draft terbatas, bukan fake link. Forecast null bila basis kosong. |
| A06/P1 | HarvestingPage, batch2Production | Grade A/B/Off Grade/Rompesan field langsung, custom grade Owner, kg UI/integer gram internal; bruto read-only. Partial harvest aman, actual vs estimated. Hide menu packing, preserve record/route migration jika diperlukan. |
| A07/P1 | MonitoringPage, IncidentsPage | pH & PPM, tanpa EC/suhu air pada input OS. No jam wajib bug. Foto, PNG/JPG/PDF/DOCX sesuai MIME/size. No tanaman terdampak/tenggat pada temuan. Upload access scoped, signed URL, private. |
| A08/P1 | InventoryPage, InventoryExtras, batch3Commerce | Spreadsheet-like inline edit/add/adjust, SKU dan satuan konsisten, saldo dari movement, kebutuhan bulanan dan shortage, nilai stok per basis harga. Nutrisi komponen A/B BOM/version, no double deduction. |
| A09/P1 | PurchasingPage, server command | Request multiline, supplier/approval, partial receipt/payment, personal reimbursement, retur/revisi/void dengan audit, no automatic cash on approval, no duplicate receipt. Uji status-perubahan end-to-end; command update/correction khusus harus ditelusuri dan dilengkapi jika belum ada. |
| A10/P1 | SalesPage, CustomersPage, ReceivablesPage | Customer inline dan master, order multi-product, qty/kg/pack explicit, invoice/pembayaran parsial/credit note, retur, status delivery. Native import sales tidak otomatis kas. |
| A11/P1 | FinancePage, FinanceExtrasPanel, calculation domains | Ledger posted, kas langsung untuk gaji/operasional; purchase/payments/reimburse/sourceLink, saldo periode, accrual vs cash, laporan P&L/HPP dan margin jika data verified. Edit via source, reversal approved, payroll authorization, no double count. |
| A12/P1 | TrainingPage, batch4Management | Paket/version/rate, lead/booking/event, target & actual participant, biaya fixed/variable, invoice/payment, profit allocation basis and percentage editable Owner. No projection as actual, no double count sales/training. |
| A13/P2 | DynamicOptionsEditor, SettingsPage, domain/dynamicOptions, PageGuideButton | Semua options Owner-editable: role, crop, install type, inventory/finance category, units, grades, task & risk, SOP; stable IDs, semantic fields (sellable/unit/porsi) and version; inactive not destructive. Panduan visual per page, editable SOP. |
| A14/P2 | DashboardCalendarWidget, TasksPage, NotificationsPage, coordination | Kalender di Dashboard, agenda panen/event/delivery/tasks, reminder due date+time WIB, periodic task/tupoksi, target role/user/all, Owner announcement draft/schedule/cancel, explicit grant & idempotent delivery. Polling vs push dibedakan. |
| A15/P2 | DashboardAnalytics, ReportingPage, dateRange | Owner layout fleksibel, KPI role-specific, all-date/date range inclusive, drill-through identical filters, per-module production/commercial/finance/stock/training reports and master. No-data/unknown separated. |
| A16/P2 | ImportPage, services/reporting, ExcelJS/jsPDF | Import/export dua arah per module, guide/template, header mapping, preview/errors/conflict, versioned stable keys, ZIP date-range manifest/hash counts, archived copy verified and reminder only, delete/restore authority explicit, transaction reversals. |
| A17/P2 | Login, InstallationPage, InstallAppButton, AppLayout/styles | Responsive 320–430px, 768px, desktop; date/time/keyboard safe area, reachable modal CTA, semantic table/lazy pagination, dark/light, focus, PWA Android/iOS guidance, cache versioning and private cache purging on logout. |
| A18/P3 | Website Manager (baru) | Five CMS core tables + validated public projection, staff draft, Owner publish scope, preview/ordering/presets, media/consent, all site strings, safe fallback, versioned simulation params, no runtime data leakage. No CMS migration production until approval. |
| A19/P3 | Optional Google Apps Script connector | Only if needed after local roundtrip stable. DB authoritative, row stable ID, signed replay-safe webhook, conflict queue, retry/quota, no credentials from chat. |

## 6. Logika ekonomi & hubungan data yang wajib diuji
- Penjualan: nilai invoice = sum(qty × unit price) − diskon + ongkir sesuai kebijakan; invoice bukan kas. Pembayaran menciptakan receipt yang mengurangi piutang; retur dibuktikan dengan credit note dan refund bila benar terjadi. Harga/unit historis tidak berubah karena master terbaru.
- Pembelian: request → approval → receipt (stok bertambah sekali) → pembayaran (kas keluar sekali); status terpisah. Pembayaran dana pribadi menghasilkan reimburse payable, bukan pengeluaran kas perusahaan. Reimburse melunasi kewajiban, bukan biaya kedua.
- Persediaan: saldo = opening verified + movement masuk − movement keluar + adjustment approved; shortage = max(0,kebutuhan−saldo); nilai saldo tergantung harga/basis yang terdokumentasi. Unit per SKU konsisten, adjustment audit.
- Panen: bruto kg = sum grade kg; jual layak berdasarkan metadata grade Owner, bukan label semata. Forecast = populated holes × survival × target gram × (1−loss) hanya jika basis lengkap dan rasio berbeda tidak menghitung kehilangan ganda; gunakan integer gram. Estimasi vs aktual per siklus tidak bercampur.
- Keuangan: cash-flow opening verified + transaksi sebelum range, movement within range, transfer internal konsolidasi net 0; kas akhir bukan laba. Laba accrual = revenue recognized − HPP/beban valid. HPP, penyusutan, opening balance dan basis pajak belum final tanpa keputusan data; jangan berasumsi.
- Pelatihan: estimasi biaya = fixed + variable per peserta + extra, actual biaya sesuai transaksi; margin event = recognized revenue net − direct cost. Basis profit sharing (laba/revenue, pembulatan integer IDR, total alokasi ≤100% bila pool bersama) dipilih Owner per versi, bukan hardcode.
- Forecast, budget, realisasi, sumber referensi, dan unknown harus mempunyai label berbeda di seluruh UI dan export.

## 7. Rencana batch dan deliverable
Satu batch selesai dengan checkpoint sebelum berikutnya. Tidak memberi estimasi waktu absolut tanpa baseline test.

### Batch A — stabilisasi source dan tampilan (prioritas sekarang)
A1. Preserve original ZIP; ekstrak snapshot kumulatif; compare actual branch Batch02 dan snapshot. Buat file diff/report, gunakan branch baru hanya setelah izin push.
A2. npm ci (lockfile), npm run typecheck, lint, test, build, build:edge; syntax check Edge bundling. Jika registry tidak dapat diakses laporkan untested; jangan klaim lulus. Bandingkan build Edge yang relevan dengan server. Review dependencies dan CSP/auth privacy.
A3. QA kandidat locally dan authenticated isolated session (Owner/Manager memilih masuk sendiri); data count, filter, history, raw archive, pagination, error, desktop/mobile; no real write. Simpan screenshot QA tanpa data privat pada public output. QA role denial dan actual server permission.
A4. Netlify: konfirmasi site existing yang tidak terlihat dari konektor. Tidak create site baru, publish, atau push saat scope sekarang. Preview/publish hanya melalui gate terpisah dengan persetujuan.
Deliverable: HANDOFF_STATUS, baseline QA results aktual, source diff, candidate source ZIP hanya jika telah diubah dan diuji.

### Batch B1 — sales, customer, piutang dan payment
Pilih sales native canonical source; review 171 sales records dan 8 receivable references, cocokkan runtime dan cash/weekly; provision stable ID/source row. Dry-run first, proposed/held/duplicate/rejected report, source reconciliation qty/unit/money per periode. Posting proposal tidak dilakukan live.
### Batch B2 — pembelian, reimburse, inventory dan kas
Review 179 pembelian, 104 inventory snapshots, 468 finance historical (posted 80 jangan reimport). Resolve supplier/request versions/receipt/pay proof; idempotent cross-module transaction. Opening saldo/stock Owner verify. Track personal vs company funds. Prepare guarded SQL/data handoff separate source.
### Batch B3 — produksi & pelatihan
Review 64 harvest, 33 nursery, 13 training history plus formulas in reference sheets; preserve incomplete cycle/event relationships, avoid fake IDs. Compare monitoring posted vs held, no double publish. Implement actual/estimate, training basis and source provenance.
### Batch C — UX/PWA, master, CRUD, kinerja
Refine usability per mobile/desktop, field optional draft vs posting strict, sheet-like tables, attachment and media, permission tests, task/calendar/notification, dynamic master configuration.
### Batch D — reporting, imports/exports dan governance
Dashboard drill-under, all-date reports, cost calculations, row mapping round-trip, role-scoped exports, verified archive, data retention, offline conflict handling.
### Batch E — CMS dan website alignment
Design private draft + published projections, validate five core tables and public accessibility based on actual OS structure; public whitelist fields, no direct access to runtime. Review existing website migration policies with actual role helpers, enforce grants/RLS and per-row permissions. Store media metadata, asset versions, caption/link/placement. SEO publish build hooks only when later authorized and cost/quota understood.

## 8. Gate QA dan keamanan
- Build local: typecheck/lint/tests/production build/Edge syntax. Handover reported 106 tests/21 suites pass, local inventory now finds 21 test files, not re-run yet. Count and report independently.
- Regression: numeric limits, invalid/null values, timezone WIB/date inclusivity, source duplicate retry, partial/return/correction, concurrent edit, role/scoped data, attachment size/type, mobile safe area and keyboard.
- Raw archive source check: SHA match, per-sheet count, classification and before/after aggregates. Never append all staged rows. Each native write dry-run with stable key and idempotency guard, expected version, backup, atomic transaction, abort on conflict; only apply approved isolated batch in later authorized task.
- Security: service role only server; RLS on exposed tables and private defense-in-depth, no global execute privileges for privileged function, explicit auth/role checks in Edge, no private attachments/public raw data. Test anon vs authenticated vs privileged. No secrets or real Excel in source ZIP.
- Production gates: actual current Netlify site confirmed, actual current Git ref and Supabase schema/edge version checked, backup and verified candidate, authenticated QA and physical mobile testing recorded, explicit release permission. If gate fails, stop release not development.

## 9. Keputusan yang memerlukan Owner (tidak menghambat planning)
1. Konfirmasi Netlify site/team existing; konektor yang aktif tidak melihat site handover.
2. Confirm denah/table capacity yang ambigu dan kode label final via gambar asli, bukan data tebakan.
3. Validasi opening cash/bank/stock, price/cost basis, dana pribadi vs perusahaan, payment/receipt evidence dan transfer/reimburse; tidak jadikan sumber ambigu transaksi final.
4. Define grade sellability selain A, unit pack conversion and target weights per variety, training profit-sharing basis & rates.
5. Explicit delegated permissions for historical archive, finance, payroll, restore, and publish; no assumptions.
6. Decide which product/program/production fields are safe for public CMS. Operational stock and internal pricing must remain private unless explicit published value.

## 10. Delivery akhir setelah implementasi dan verifikasi
- PagiFarm_OS_V3_Gemini_Implementation.zip (clean source, dependencies lock, tests/docs)
- PagiFarm_Real_Data_Migration_Handoff.zip (privat; original provenance, normalized proposed/held data and reconciliation)
- SQL_HANDOFF.zip (preflight read-only plus guarded migration proposals, abort/backup and idempotency)
- HANDOFF_STATUS.md, QA_REPORT.md, CHANGELOG.md (actual, not fabricated)
Nama V3 adalah format handoff historis, bukan alasan downgrade atau overwrite V4/Module History. Final files hanya dibuat saat implementasi nyata/QA dan disertai batasan. Tahap ini menghasilkan Master Plan serta checkpoint planning.

## Lampiran A — hasil inventaris semua worksheet (metadata, tanpa isi sel)

### Laporan Keuangan Overall.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Beban per bulan | visible | 9 | 1 | 1 |
| Input | visible | 96 | 1 | 1 |
| Laporan | visible | 16 | 39 | 39 |

### Laporan PenjualanPagi Farm 2026.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Summary | visible | 24 | 43 | 43 |
| catatan pejualan retail | visible | 52 | 63 | 63 |
| Penjualan Sayur | visible | 1018 | 1307 | 425 |
| Penjualan Pelatihan | visible | 1001 | 1012 | 25 |
| Produk hidroponik | visible | 992 | 1972 | 1011 |
| Salinan dari DB Harga & Kebutuh | visible | 35 | 209 | 209 |

### Pagi Farm Bisdev Pelatihan.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| gross profit | hidden | 13 | 497 | 497 |
| Marketing Budget | hidden | 10 | 19 | 19 |
| MASTER | visible | 99 | 243 | 243 |
| Sheet32 | visible | 8 | 5 | 5 |
| Pagi Farm Pelatihan  | visible | 103 | 274 | 274 |
| Pelatihan 3 hari + bisnis | visible | 30 | 27 | 27 |
| 11112026 Pelatihan+ bisnis | visible | 23 | 25 | 25 |
| 211126 Pelatihan+ bisnis | visible | 24 | 29 | 29 |
| MARKETING | visible | 8 | 0 | 0 |
| TEMAN PF | visible | 19 | 20 | 20 |
| Copy of Pagi Farm Pelatihan  | visible | 45 | 136 | 136 |
| SD CAHAYA QURAN | visible | 20 | 20 | 20 |
| RnD Lean Farming | visible | 28 | 0 | 0 |
| Silabus Pelatihan | visible | 39 | 0 | 0 |
| Copy of Silabus Pelatihan | visible | 39 | 0 | 0 |
| Hidroponik + Tempe | visible | 30 | 17 | 17 |
| hydro tempe Talika | visible | 32 | 30 | 30 |
| 101226 MPP INDOCEMENT | visible | 27 | 27 | 27 |
| Team Pelatihan | visible | 21 | 6 | 6 |
| Hidroponik + BNSP | visible | 21 | 25 | 25 |

### Pagifarm Inventory Management.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Summary | visible | 21 | 20 | 20 |
| AB MIX & Pestisida | visible | 51 | 60 | 60 |
| Sheet5 | visible | 30 | 4 | 4 |
| Farm Necessities | hidden | 19 | 4 | 4 |
| Salinan dari Farm Necessities | hidden | 25 | 72 | 65 |
| DATA MENTAH | visible | 20 | 71 | 71 |
| History belanja Vegetable for U | visible | 925 | 950 | 950 |
| Benih | visible | 7 | 12 | 4 |
| Rockwool | visible | 19 | 16 | 16 |
| Sanitasi | visible | 17 | 32 | 20 |
| Aset Kantor | visible | 14 | 13 | 3 |
| Sarana Kebun | visible | 11 | 0 | 0 |
| Listrik | visible | 9 | 0 | 0 |

### Pengajuan kebutuhan kebun 20_08_2026.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Inventaris & kebun | visible | 14 | 20 | 20 |
| 061026 | visible | 11 | 8 | 8 |
| 9082026 | visible | 23 | 26 | 26 |
| PENGAJUAN FAREL 231026 | visible | 14 | 27 | 27 |
| pengajuan farel 12112026 | visible | 14 | 31 | 31 |
| 70826 | visible | 7 | 6 | 6 |
| 110926 | visible | 9 | 8 | 8 |
| 220926 | visible | 8 | 6 | 6 |
| 19102026 | visible | 8 | 5 | 5 |
| pelatihan 21102026 | visible | 7 | 6 | 6 |
| Pelatihan 18112026 | visible | 7 | 1 | 1 |
| kebun 21102026 | visible | 8 | 4 | 4 |
| 231026 | visible | 14 | 17 | 17 |
| 181126 asli | visible | 23 | 22 | 22 |
| 181126 | visible | 16 | 13 | 13 |
| 27 nov 2026 | visible | 19 | 11 | 11 |
| 08 Des 2026 | visible | 26 | 19 | 19 |
| 12 des 2026 | visible | 7 | 4 | 4 |
| 091026 | visible | 9 | 7 | 7 |
| 15 DES 2026 | visible | 14 | 11 | 11 |

### Rekap Monitoring Kebun HARIAN.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Executive Summary | visible | 21 | 56 | 56 |
| SEPTEMBER | visible | 1517 | 1445 | 105 |
| OKTOBER  | visible | 215 | 197 | 48 |
| AGUSTUS | visible | 2075 | 2039 | 194 |
| Semai & Panen | visible | 100 | 199 | 132 |
| SUMMARY | visible | 88 | 417 | 407 |
| REKAP IPM | visible | 12 | 0 | 0 |

### TOTALAN.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| GAJI | visible | 19 | 22 | 22 |
| SAYUR | visible | 36 | 48 | 48 |
| Instalasi 12 A Frame | visible | 30 | 29 | 29 |

### Weekly financial report.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Expense report sept | visible | 139 | 19 | 19 |
| Expense report okt | visible | 139 | 19 | 19 |
| Expense report nov | visible | 112 | 19 | 19 |
| Copy of Expense dec | visible | 111 | 21 | 21 |
| Piutang | visible | 10 | 9 | 9 |
| Sheet4 | visible | 5 | 1 | 1 |

### Worksheet Monitoring Kebun Pagi Farm V2.xlsx

| Worksheet | Status | Baris nonkosong | Formula | Cached nonkosong |
|---|---|---:|---:|---:|
| Worksheet Monitoring Kebun Pagi | visible | 37 | 0 | 0 |
