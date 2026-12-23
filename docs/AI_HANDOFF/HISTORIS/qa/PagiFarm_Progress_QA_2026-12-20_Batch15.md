# PagiFarm OS & Living Experience — Batch 15
**20 Desember 2026 WIB | Rilis produksi 2.1.3 berhasil | belum seluruh fitur master plan sign-off.**

## 1. Target dan bukti penerbitan
- OS: https://pagifarm-os.netlify.app/ (domain yang sama; Netlify deploy 6b27cf6115066e26cc3afcdc, status ready, 19:51:59 WIB).
- Supabase asli: ref fecttvtxbvdzgwmdwrbk. Runtime Edge pagifarm-api v10 active. Rilis v2.1.3 minimum version 2.1.3, revision 7f4ea99b8667f74fd1e1. Produksi menggunakan target asli; CMS eksplisit disabled.
- Website: https://pagifarm-living-experience.netlify.app/ (deploy 6b27c75c4ac0ed188d8e915f, shell publik; noindex sampai audit konten). Tidak ada publikasi data palsu.
- Sumber build OS: commit 188ff12. Checkpoint OS bca68653f77779967ed6728d4723887c29344ce3 (perubahan dokumentasi setelah deploy, kode identik). Website commit 7447ca81201c3a154bbe72ad98f25d63dcbd938f.
- ZIP build produksi SHA256 fdaf46640a187c22bda6ea8f9448643045950539ac4068bbeab6cc243135ac01.

## 2. Reset data atas instruksi pengguna
Runtime v51 → v52, satu transaksi terjaga CAS. Pemeriksaan setelah commit: 2 akun Auth dan kedua profil staff tetap utuh, 2 role (OWNER dan MANAGER), 1 konfigurasi sistem; seluruh koleksi operasional/master kosong: areas, crops, tasks, counters, invoices, payments, auditLogs, customers, incidents, purchases, suppliers, salesOrders, agendaEvents, notifications, harvestRecords, inventoryItems, monitoringLogs, nurseryBatches, packingBatches, plantingCycles, trainingEvents, incidentHistory, cashTransactions, financialAccounts, inventoryMovements. Tabel operasional ternormalisasi juga kosong. Jangan rerun SQL reset 0011. Tidak ada pengisian ulang atau data percobaan pada produksi. Arsip workbook sumber historis tetap privat sebagai referensi lama, tidak ditampilkan di UI dan tidak dikembalikan oleh API arsip operasional lama. Sebelum instruksi terakhir tidak melakukan backup, checkpoint internal rollback telah dibuat di skema privat; tidak ada penyalinan payload/backup data tambahan atau data akun dalam paket ini.

## 3. Perubahan rilis
- Application shell tidak ikut remount saat lazy route berubah; grup Analisis/Pengaturan dan scroll sidebar disimpan per sesi pengguna. Menu aktif otomatis terbuka. Mobile drawer dan aria-expanded diperbaiki.
- UI kosong pada modul transaksi: komponen proyeksi historis workbook dihapus dari tampilan operasional. API lama memberi daftar kosong agar klien lama tidak menghidupkan arsip.
- Tombol Edit/Detail tampak pada baris operasional dan master. Komponen InlineEditableCell: double-click sel desktop, ikon pensil atau tap pada ponsel, Enter/centang simpan, Escape batal, validasi segera, penolakan nilai stale, server permission dan audit. Terpasang pada pelanggan, pemasok, persediaan (metadata), area, komoditas, nama akun kas, dan tujuh worktable. Belum semua kolom dan transaksi dapat diedit inline.
- Koreksi draft penjualan/pembelian dengan sinkronisasi invoice dan CAS, tanpa menulis ulang transaksi telah diposting. Monitoring dan baris produksi memakai editor koreksi dengan alasan, histori dan guard. Sensus semai, penerimaan, dispatch, pembayaran/reimburse punya alur khusus untuk menjaga stok dan ledger. Fitur kompensasi masih perlu diperluas untuk semua jenis data terkait.
- Worktable tersinkronisasi: beban tetap, payroll mingguan, RAB, inventaris kantor/maintenance, fasilitas kebun, listrik, margin hidroponik. Izin per kelompok, pakai runtime CAS, audit/archive; bukan otomatis jurnal keuangan. Kartu pada layar kecil, tabel desktop. Kosong tanpa data rekaan.
- Buat/ubah akun kas, saldo awal terjaga setelah posting. Penambahan menu sortasi/pengemasan dan footer versi.
- PWA soft/hard update dengan notifikasi dan minimum version; aset lazy dari rilis sebelumnya dipertahankan untuk kompatibilitas perangkat.

## 4. QA nyata
| Pengujian | Hasil |
|---|---|
| Vitest | 37 suite, 192 tes lulus |
| Typecheck/lint | Lulus |
| Build produksi | Lulus |
| Edge terkompilasi terisolasi | Lulus: RBAC, stale CAS, idempotensi, penerimaan/dispatch, koreksi monitoring/draft, supplier, worktable, akun kas, gate versi |
| Postgres isolasi | Reset transaksi, gagal tanpa checkpoint prasyarat, akun tetap identik, repeat/CAS ditolak |
| Chromium lokal | Navigasi sidebar/reload, double-click worktable simpan/reload, validasi negatif, cancel Escape, akun kas, pelanggan, mobile card tanpa overflow |
| Browser produksi | Sesi MANAGER lama dari 2.1.1 menerima update 2.1.3 dan tetap login; footer benar; dashboard kosong, Analisis/Pengaturan tetap terbuka setelah klik menu, pembelian kosong |
| Endpoint produksi | Anonymous API 401; OPTIONS 204; Netlify ready; 2 akun Auth tetap |
| CMS isolasi sebelumnya | 7 skenario SQL nyata lulus; hanya publication dapat dibaca anon; RPC CMS anon ditolak |

Tidak ada transaksi uji produksi; perangkat fisik milik pengguna belum dapat diuji langsung. Bukti QA dipaketkan tanpa kredensial, data akun atau payload finansial produksi.

## 5. Prioritas batch berikutnya
1. Gate CMS: migrasi additive 0012 telah dipersiapkan, tetapi belum dipasang di produksi; persetujuan spesifik atas perubahan tabel/fungsi, publikasi terbatas untuk konten terbit dan bucket gambar publik diperlukan sebelum apply. Jangan bypass penolakan. Akun sesi saat ini MANAGER default tidak memiliki cms.manage. OWNER dapat menetapkan akses sesuai kebijakan; jangan ubah role diam-diam. Setelah persetujuan: cek RLS/grant, kosongkan publication awal, uji editor/owner dan publikasi tanpa data palsu, enable flag serta rilis OS, website staging/isolasi dahulu. Website hanya dapat memuat konten yang sudah diotorisasi.
2. Wajib: perluas double-click tepat sel untuk seluruh kolom input yang dapat diubah, bukan hanya beberapa master/worktable; spreadsheet keyboard dan touch. Gunakan koreksi terjaga untuk stok/kas/posted, kalkulasi turunan dan audit read-only, jelaskan alasannya. Tambahkan mobile cards pada tabel lebar yang belum memilikinya.
3. Upload baru Excel/XLSX dan CSV: ImportPage saat ini hanya pratinjau CSV 50 baris; belum transaksi impor. Bangun parser aman, mapping header, preview penuh, validasi, atomic commit dan audit/deduplikasi. Tidak ada impor sembilan workbook historis.
4. Draf lokal dan sinkronisasi aman/indikator (belum merata), multi-step form, filter/pencarian/export konsisten, inline validation dan empty states. QA role dan mobile lintas modul, accessibility, concurrency serta user acceptance.
5. Website: setelah CMS, isi konten berdasarkan sumber yang disahkan, mapping katalog/satuan/harga/stok yang tepat; jangan gunakan asumsi. Status draf/terbit, preview, confirm, audit. Simulasi fisika/3D ditunda atas instruksi user.
6. Final QA, audit keamanan, release notes dan pengujian hard/soft update pada kedua perangkat. Jangan menandai seluruh aplikasi selesai sebelum checklist ini terpenuhi.

Master plan lama tetap referensi arsitektur, dengan keputusan terbaru dalam pagifarm-os/docs/MASTER_PLAN_ADDENDUM_2026-12-20.md sebagai pengganti arahan pengisian historis.
