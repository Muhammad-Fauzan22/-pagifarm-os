# QA REPORT
## 23 Desember 2026 | feature/invoice-builder
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build, build:edge | LULUS |
| Unit/regresi | LULUS, 228 tes di 45 file |
| Bundle Edge | Sama dengan baseline, tidak perlu deploy Edge |
| PDF 1, 25, 100 item; booking, DP, pelunasan, gabungan | LULUS (render dilihat; data sintetis) |
| Demo lokal, Owner, desktop: tambah pemasok/barang, unduh PDF | LULUS (nama file unduhan dan kas tidak berubah) |
| Demo lokal, Owner, lebar 375 px: tombol booking | LULUS (tampilan saja) |
| Produksi 2.2.6: versi, rute, database tujuan, logo | LULUS (tanpa login) |
| Produksi setelah login, peran selain Owner, HP fisik, staging, cetak kertas | BELUM DIUJI |
| DOCX, editor tabel | BELUM ADA |
