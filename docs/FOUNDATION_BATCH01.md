# Checkpoint Foundation & Stabilization — Batch 01
Tanggal 19 Desember 2026, WIB. **Kandidat lokal; jangan deploy ke produksi.**

## Baseline dan keputusan
- Sumber kumulatif `PagiFarm_OS_01_Source_dan_Handover.zip`, modul History, bukan source Excel Archive yang lebih lama, bukan donor Gemini wholesale.
- Source lokal disalin ke workspace terpisah dan riwayat Git lokal dimulai dari salinan baseline. Tidak push remote, tidak ubah Supabase/Netlify, tidak ubah sembilan workbook asli, tidak impor ulang data historis.
- Cakupan batch: monitoring baru end-to-end (UI, domain, repository, command server, read models, report), perbaikan lockfile dan patch PDF. Modul lain tetap baseline.
- 925 catatan monitoring saat audit sebelumnya adalah data produksi yang dipertahankan; tidak menjalankan query tulis atau membuat salinan data privat produksi dalam ZIP ini. Jumlah ini adalah checkpoint historis, bukan hasil query baru.
- Kode lama `ph`/`ppm` tidak diisi ulang. Header Excel asli Rekap Monitoring Kebun HARIAN adalah PPM, pH, AB Mix (ml), PPM Setelah, pH Setelah; dua yang pertama tidak diberi fase eksplisit. Riwayat lama ditampilkan sebagai fase tidak tercatat, dengan nilai sesudah dan AB Mix eksplisit dari historicalSource. Tidak mengubah source rows.
- Parameter PPM tidak dibatasi pada 5000 (batas lama), karena pembacaan di luar skala umum masih data aktual; batas teknis angka aman finite/nonnegatif, bukan anjuran dosis. Tambahkan parameter skala alat per master area/crop kemudian. pH 0..14, mL positif atau nol; kosong = null, nol terukur = 0. Simulasi edukasi website tidak mengubah monitoring aktual.
- Jam pencatatan diperoleh dari WIB runtime/server untuk hari ini; untuk backdate jam kosong daripada menciptakan jam inspeksi. Shift dipilih pengguna. Seluruh field kondisi yang tidak diperiksa tidak dianggap sehat/lancar/cukup. Paling sedikit satu observasi faktual diperlukan, bukan semua kolom wajib.
- `measurementVersion:2`, tujuh kolom disimpan karena pH Up dan Down dipisahkan. Form satu grup opsional sesuai enam parameter owner. `ph`, `ppm`, `ec`, `waterTempC`, `ambientTempC`, `humidityPct`, `waterLevel` null pada V2 jika tidak diukur.
- Tombol lampiran baseline hanya menyimpan nama file di state, bukan upload/persist. Dihilangkan dari monitoring sampai Storage privat dan izin teruji (pesan jelas ditampilkan). Tidak klaim lampiran tersimpan.
- Form baru memakai satu command terpisah `createMonitoringLogV2Tx` yang tidak dikenal API lama; UI tidak boleh diam-diam fallback ke command lama. Edge baru tetap menerima command lama untuk UI lama; fitur V2 perlu deploy backend dahulu pada staging, verifikasi, lalu frontend. Tidak ada ALTER TABLE runtime JSONB; properti additive, indeks Dexie tetap kompatibel. Tidak deploy SQL tabel lama yang tidak dipakai. Tidak gunakan endpoint publik untuk runtime state.

## File inti
- `src/domain/monitoringMeasurements.ts`: parser desimal, schema strict, fase/provenance, delta, agregasi, ekspor.
- `src/types/entities.ts`: field additive pada entity.
- `src/features/monitoring/MonitoringMeasurementFields.tsx`, `MonitoringMeasurementSummary.tsx`, `WaterQualityTrend.tsx`: komponen reusable.
- `MonitoringPage.tsx`, `FarmMapPage.tsx`, `DashboardAnalytics.tsx`, `ReportingPage.tsx`: UI + XLSX/PDF/CSV ZIP; area/period filtering tetap.
- `src/repositories/local/engine.ts`: validasi, transaksi atomik duplicate area/day/shift + audit, timestamp.
- `src/repositories/local/store.ts`, `server/api.mjs`, `supabase/functions/pagifarm-api/index.js`: command baru (server role monitoring.record, aktor tidak diambil dari input user, validasi area dan schema).
- `tests/unit/monitoring_measurements.test.ts`, `monitoring_v2_transaction.test.ts`: 18 tests baru. Existing 106 tidak diubah. Perbaikan package-lock dari npm install, patch jsPDF 4.2.0 → 4.2.1.
- `docs/QA_FOUNDATION_BATCH01.md`: hasil aktual, batasan, audit dependensi.

## Audit selektif donor Gemini
Donor Productivity Complete bukan baseline rilis (tidak memuat domain/moduleHistory, ModuleHistoryPanel, migrations/0007_module_history dan test moduleHistory). Perlu merge per fitur bukan mengganti source.
| Kandidat | Keputusan batch |
|---|---|
| CommandPalette | Tunda; menu mapping harus berasal routePermissions yang sama, filter records per peran/tugas, fokus/keyboard cleanup, data tidak boleh terkirim ke role tanpa akses. |
| QuickCalculator | Tunda; kalkulator harus menolak input kosong/NaN/negatif, gunakan bilangan bulat IDR dan gram, konversi EC/PPM tidak asumsi faktor universal, tidak menimpa mobile nav. |
| TaskKanbanBoard | Tunda; server command dan otorisasi status, drag/fallback keyboard/mobile, concurrency. |
| GlobalTableContextMenu, MiniRichTextToolbar, TrainingCustomSheet | Tunda; paste preview, reversible edits, sanitasi teks, data schema scoped & audit. |
| ExtensionPreseedImporter + cloudExtensions | Jangan merge: import array penuh dari localStorage berisiko menimpa data, sementara settings visible semua role dan extensions dapat berisi informasi finansial. Desain ulang per jenis data dan server validation/permissions. |
| AnnouncementAuthorityPanel | Review terhadap koordinasi dan role yang sudah ada; hindari menghilangkan fitur baseline. |
Tidak ada fitur donor yang diklaim sudah aktif dalam batch ini. Pengujian baseline 106/21 sebelum perubahan membuktikan checkpoint konsisten.

## CMS/katalog dan pekerjaan berikutnya
Master plan 19 Desember + Catalog CMS Handoff tetap sumber kebutuhan. Katalog 9 SKU/3 program, 20 gambar disimpan terpisah sebagai draf. Jangan hardcode harga di source, duplikasi master, atau publish promo expired, jangan impor ulang workbook. Website Manager berbasis entitas stabil dan data draft/published dalam batch CMS; publik hanya allowlisted fields.
1. **Security & Production Readiness**: audit dan migrasi dependency tersisa dengan tes, staging proyek terpisah atau clone/backup yang diizinkan; uji API command V2 sebagai owner/operator vs role tanpa izin, smoke end-to-end Supabase auth tanpa data produksi; cek performa bundle (ExcelJS), PWA cache, mobile keyboard, export file actual.
2. **Operasional inti**: nursery/baki, penanaman dan panen aktual grade/gram, stok + purchase/sales/payment/reversal, kalender/task, denah, real data reconciliation. Verifikasi per batch, jangan menulis semua sekaligus.
3. **Website Manager & catalog**: mapping ID master, draft media private, pemeriksaan harga/identitas pelanggan, preview/click-to-edit, 5 tabel/kontrak yang disetujui, scoped publication, rollback, sinkronisasi situs. Implementasi terpisah tanpa mengganti OS runtime.
4. **Setelah review**: pilih target Netlify OS yang benar, backup runtime + migration/edge dan deployment sebelumnya; staging edge dahulu, smoke auth / read / write pada data uji terisolasi; staging UI. Produksi hanya setelah release gate/approval. Jika rollback, jangan menghapus row V2: fallback UI lama belum paham fase V2, gunakan read-only/review atau perbaikan forward; jangan restore seluruh payload untuk rollback source tanpa rekonsiliasi transaksi baru.

## Cara menjalankan lokal
```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build:edge
npm run build
npm run preview
```
Untuk QA lokal gunakan mode demo yang jelas terpisah (default tanpa env, atau VITE_DATA_MODE=demo). Buat akun lokal uji sendiri. Build demo **jangan** dipublish ke production Site. Mode Supabase untuk staging membutuhkan URL/key publishable konfigurasi target dan backend yang tepat; jangan menulis service_role ke VITE. Tidak ada kredensial asli atau private Excel di paket source.
