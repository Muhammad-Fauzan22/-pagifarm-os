# PagiFarm OS — checkpoint Batch11, 20 Desember 2026 (WIB)
**Aplikasi diprioritaskan; kandidat lokal/isolasi lulus QA, belum siap produksi.**
Meneruskan checkpoint Batch10, bukan membuat ulang. OS basis ee38c25 → **ca4ead12f21564eff58f630e5c69e50a77ecd7ab** (commit lokal). Website tetap **bcba379**, tidak dikembangkan dalam batch ini sesuai arahan terbaru. Riwayat perencanaan dan QA sebelumnya dipertahankan. Tidak ada push Git, modifikasi Supabase staging/produksi, deploy Netlify, atau impor ulang workbook dalam Batch11.

## Selesai — backlog ERP
- Penerimaan barang aktual bertahap: pesanan multi-item, kuantitas sisa per item, tanggal aktual WIB, riwayat kuantitas dan tanggal, status belum/sebagian/lengkap. Mutasi stok satu kali per request id per item, transaksi atomik. Penerimaan tidak membukukan kas/pembayaran. Item/quantity/unit/date divalidasi.
- Pengiriman aktual bertahap: kg/gram dan pack utuh, sisa per baris, status disiapkan/dikirim lengkap, riwayat setiap pengiriman, stok berkurang hanya yang benar dikirim. Tidak mengubah invoice atau kas. Pemetaan stok yang telah ditentukan tidak dapat diganti diam-diam; **belum ada pemetaan otomatis crop → SKU**, Owner perlu mengonfirmasi master yang benar.
- Pembalikan pembayaran pemasok: bila pencatatan kas salah, buat entri pembalik dengan nominal positif bertanda reversal dan referensi transaksi original, bukan menghapus catatan. Pembayaran uang pribadi yang belum diganti dapat dibalik tanpa kas. Saldo tagihan kembali sesuai ledger; pembayaran baru perlu requestId baru. Penggantian dana yang sudah dilakukan sengaja diblokir sampai rekonsiliasi reimbursement tersendiri dibuat. Tidak menganggap pembayaran benar sebagai kesalahan.
- Semua operasi baru tersambung ke local store dan candidate Edge command; role purchasing/sales + inventory/finance dipakai sebagaimana tindakan. Unauthorized command menghasilkan 403. Payload memakai integer gram/thousandths dan IDR. Rekaman V2 lama yang sudah diterima/dikirim tidak diposting ulang; rekaman historis pra-V2 tetap perlu verifikasi.
- UI Indonesia menampilkan sisa dan historis transaksi, pesan bahwa tanggal terima pada pembuatan baru hanya untuk penerimaan seluruh barang, hint gram yang benar pada pack.
- Tambahkan 7 unit test (total 169), browser smoke dan compiled Edge harness dengan adapter Supabase in-memory yang menguji auth role dan compare-and-swap. Adapter bukan Auth/DB Supabase nyata; jangan mengklaim real staging E2E.
- Runner app-first: `pagifarm-os/scripts/qa/run-os-local.sh`; hanya build demo lokal dan handler mock, tidak deploy. Browser opsional via PF_RUN_BROWSER=1 dan PF_PLAYWRIGHT_MODULE/PF_CHROMIUM_EXECUTABLE jika Playwright terpisah. Instal dependency dari lockfile sebelum menjalankan. Mode lokal/demo bukan tempat menyimpan operasional bisnis nyata bersama tim.

## QA yang benar-benar dieksekusi
| Gate | Hasil | Log (qa/batch11/) |
|---|---|---|
| Targeted commerce | PASS 15/15 | commerce_targeted.log |
| Full tsc/lint/Vitest/build + bundle Edge final | PASS 169/169, 31 suite; build berhasil | os_final_gates.log |
| Compiled Edge dengan test adapter | PASS auth salah 401, operator 403, stale/CAS 409, stock/payment idempotence, invoice tidak berubah, role filter snapshot | commerce_edge_isolated.log |
| Actual browser demo, mobile | PASS 1+2 pack penerimaan dan penjualan; saldo stok dicek setelah langkah; koreksi kas/tagihan, reload, lebar 360/390/768/1280, 0 page errors | commerce_browser.log |
| Actual browser monitoring | PASS form pH/PPM before/after, reload, 5 viewport, map quick save, ekspor XLSX/PDF/ZIP, 0 page/CSP errors | monitoring_browser.log |
| Actual browser PWA | PASS 31 rute × 2 viewport, offline cache/recovery, finance multi-sheet export, overflow none | pwa_browser.log |

Browser smoke awal gagal karena selector status merujuk baris demo lama, lalu form test belum mengisi tanggal rencana pengiriman (mandatory). Test diperbaiki dengan identifikasi kode pesanan dan input aktual. Attempt logs dipertahankan, final browser lulus; bukan false claim. Warning upstream Zod @__PURE__ dan npm env config tidak memblokir build. Tidak ada API produksi yang dipanggil.

## Gerbang kesiapan aplikasi — urutan lanjutan, dahulukan sebelum website
| Prioritas | Modul / gate | Sisa nyata / acceptance |
|---|---|---|
| P0 | Staging OS dan security | Stage Edge terakhir diketahui v2; kandidat ca4ead1 belum deploy. Untuk test native login gunakan akun QA yang memang diprovisikan (tidak ada kredensial dalam artefak), backup staging runtime, deploy **hanya stage** setelah peninjauan/izin, uji role Owner/Manager/Operator/Finance/custom/force-password-change dan HTTP auth/permission. Verifikasi password leak protection dan role gating. |
| P1 | Pembelian | Request/approval kebutuhan, partial receipt & payment code sekarang ada; retur pemasok, purchase correction/void, rekonsiliasi reimbursement sudah dibayarkan, approval dan UAT per role masih belum lengkap. Jangan menghapus ledger. |
| P1 | Penjualan, piutang | Multi-item, partial dispatch, pack/kg, invoice, partial payment dan customer reversal sudah ada; credit note/retur/refund dan revisi/pembatalan perlu implementasi, verifikasi crop/SKU oleh Owner, uji penjualan nyata terisolasi. |
| P1 | Inventory | Validasi stock opening / physical count dan unit dari data sah; jangan import ulang; cek batas stok, mutasi/rekonsiliasi, pengeluaran nutrisi/pengemasan, histori. |
| P1 | Budidaya dan monitoring | Alur persemaian/penanaman/panen/estimasi/map dan monitoring sudah ada dari checkpoint terdahulu; regression monitoring passed. UAT staf lapangan, parameter agronomi serta kapasitas/posisi meja terverifikasi, attachment temuan privat, task escalation/reminder. |
| P1 | Kas, HPP, payroll, budget | Ledger/reversal diuji; HPP/P&L accrual, payroll authorization, budget dan rekonsiliasi sumber historis belum selesai; perlu konfirmasi nilai/basis asli, tidak mengarang nilai/biaya. |
| P1 | Training dan koordinasi | Uji lengkap task/calendar/notification/training; paket, booking, pembayaran, margin profit allocation basis dan data actual vs target perlu verifikasi/penyempurnaan. |
| P0 | Backup, restore, go-live | Review sumber kebenaran, scope access, dependency/security audit terkini, dry-run restore dan migration, onboarding SOP role, UAT staging frontend app terisolasi, tanda tangan Owner. Deployment/DB produksi **jangan** sebelum izin eksplisit. |
| Deferred | Website/public, visual & 3D | Pertahankan kode Batch10; dilanjutkan setelah aplikasi operasional. Website Manager tetap menjadi modul OS, tetapi prioritas sekarang transaksi dan kesiapan app; tidak ada perubahan publik baru. |

Stage project terakhir diketahui: zmojqmdkifpajdkwkvts, runtime v30, publik CMS rev17 kosong (hasil Batch10; **tidak diverifikasi ulang Batch11**); DB produksi tidak dihubungi. Persetujuan user sebelumnya hanya untuk remediasi SQL staging, bukan produksi. Jangan rerun skrip staging one-time dari nol atau hapus histori; buat fixture QA terisolasi yang dinyatakan, lacak idempotency dan bersihkan lewat proses berizin. Tidak ada password/API key dalam paket. No reimport 9 workbook. Seluruh izin produksi masih diperlukan.

## Lanjutkan dengan efisien
1. Restore dua folder source dari checkpoint, bidang OS saja. Baca catatan terbaru dan changelog. Gunakan git diff pada file berubah, jangan scan ulang workbook/asset.
2. Jalankan satu batch lokal: `cd pagifarm-os && npm ci && bash scripts/qa/run-os-local.sh`. Jika ingin browser, tambahkan env PF_RUN_BROWSER=1, Chromium/Playwright tersedia, jalankan runner. Snapshot QA log terikat commit di atas.
3. Implementasikan retur dengan credit note/source-link dan stock/reimbursement reversal yang append-only serta test atomik dahulu. Lanjutkan prioritas tabel di atas. Jangan klaim app siap sampai staging role-based UAT, data master asli dan backup/restore benar-benar lulus.
