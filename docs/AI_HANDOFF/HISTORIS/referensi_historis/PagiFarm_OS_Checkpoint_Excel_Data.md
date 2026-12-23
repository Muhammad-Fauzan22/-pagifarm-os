# Checkpoint PagiFarm OS — data Excel asli
Tanggal: 18 Desember 2026 WIB. Rilis produksi Netlify: 6b24d9056f3813a71ded7243, Published 13:56 WIB. URL https://pagifarm-os.netlify.app .
Supabase project fecttvtxbvdzgwmdwrbk; pagifarm-api edge version 4 ACTIVE. Repo Muhammad-Fauzan22/-pagifarm-os; source rilis ini belum dipush ke GitHub. Source lokal latest-gemini/pagifarm-os.

## Impor operasional (berhasil, jangan ulang)
public.pf_runtime_state id=1 version 47 → 48, 1 → 925 monitoring (924 baru, 1 existing tetap). Source Rekap Monitoring Kebun HARIAN.xlsx SHA256 af157e5c629443fa9a1c8dede55ae45b9d47622086bfc704e627e7049c7abfa5. Batch monitoring_history_b02_20261218; snapshot lengkap sebelum append tersimpan di pagifarm_import.runtime_checkpoint, count 1 untuk batch tersebut. Transaksi berproteksi expected version, source SHA, uniqueness, collision dan payload size. Readback 924 ID unik, 770 nilai pH sum 6061.57, 707 nilai PPM sum 335039, rentang 2026-08-14–2026-10-09. Tidak mengarang nilai kosong, tidak menghapus/menimpa existing.
Hold 523 baris bertanggal: 128 duplikat identik, 209 tanpa observasi, 99 nilai invalid, 78 konflik tanggal/meja, 9 kode area di luar master. Jangan paksa masuk.
Sebelumnya sudah ada 22 pelanggan, 26 item persediaan, 55 area, 2 siklus nursery/planting, 1 penjualan/faktur/payment/cash, 2 pembelian, 5 inventory movements (data existing, bukan baru dipublikasikan dalam batch ini). 

## Kesembilan workbook (arsip privat, BUKAN semuanya posting operasional)
| Workbook | Tab | Baris sumber |
|---|---:|---:|
| Laporan PenjualanPagi Farm 2026.xlsx | 6 | 3122 |
| Pagifarm Inventory Management.xlsx | 13 | 1168 |
| Rekap Monitoring Kebun HARIAN.xlsx | 7 | 4028 |
| Pagi Farm Bisdev Pelatihan.xlsx | 20 | 639 |
| Pengajuan kebutuhan kebun 20_08_2026.xlsx | 20 | 258 |
| Laporan Keuangan Overall.xlsx | 3 | 121 |
| Weekly financial report.xlsx | 6 | 516 |
| TOTALAN.xlsx | 3 | 85 |
| Worksheet Monitoring Kebun Pagi Farm V2.xlsx | 1 | 37 |
| TOTAL | 79 | 9974 |

Raw rows include summary, template, formula, repeated headers; jangan diperlakukan sebagai 9974 transaksi. Owner-only Arsip Excel Asli di menu Laporan menampilkan workbook, tab, halaman 25 baris, kolom asli, nilai dan formula sebagai teks; arsip melalui RPC khusus service_role, bukan public table. Dashboard Riwayat data Excel mengarahkan periode historis dan menu Monitoring/Laporan. SQL 0006_excel_archive_read.sql sudah applied; edge action excelArchiveCatalog/excelArchiveRows hanya Owner terautentikasi; anon/auth direct RPC denied, service_role catalog=9 dan page_rows=25 verified. Rilis prioritas agar data asli dapat dilihat tanpa berisiko mencatat angka salah.

## QA
Typecheck/lint, 20 suite 102 tests, node syntax, edge bundle, build production dan ZIP validation lulus. Netlify Published dan halaman login publik muncul; belum uji klik arsip/monitoring setelah login Owner di browser fisik. Tidak ada layanan baru berbayar atau data pribadi yang dipindahkan melalui zip source/hosting. Tidak mengklaim semua transaksi Excel telah dinormalisasi.

## Lanjutan wajib
1. Owner login, refresh; Dashboard > Riwayat data Excel > periode historis; Monitoring > Seluruh riwayat. Laporan > Arsip Excel Asli > pilih workbook dan tab. Laporkan jika catatan belum terlihat.
2. Gemini olah Excel asli lokal/remote hanya sesuai izin user; buat mapping, review, report reconciliation, data publication plan dan source code. Jangan masukkan data asli/secrets ke repo atau bundle frontend. Jangan run SQL produksi.
3. Prioritas sumber penjualan, inventory, pembelian/pemasok, keuangan, pelatihan dan persemaian/panen. Cross-reference antarworkbook, kategorikan baris transaksi vs summary, opening balance vs movement, payment vs invoice, biaya pembelian vs reimburse. Hanya posting yang dapat diverifikasi. Pastikan batch staging idempotent, collision check ke runtime current, preview, backup, expected version, rollback, readback. Konflik yang tidak dapat diputuskan dikarantina untuk Owner.
4. Review kode dan SQL Gemini oleh ChatGPT; deploy sekali setelah QA. Jangan jalankan ulang batch 924 monitoring, migration 0006, atau sembilan staging workbook.
