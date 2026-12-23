# PagiFarm OS • Batch 16 • 21 Desember 2026 WIB

Milestone 1 masih terbuka. Tinjau https://pagifarm-os.netlify.app/ dengan akun yang sudah ada. Jangan mulai Milestone 2. Website dan planning hanya disalin dari Batch 15. Tidak ada backup database dalam paket ini.

## Bukti
- Baseline 2.1.3 dari Batch 15, Netlify 6b27cf6115066e26cc3afcdc. Versi 2.1.4, commit 541a47c, deploy 6b280fe8d6238fb82004c776. Browser produksi menerima pembaruan wajib dari 2.1.3 dan mempertahankan sesi Manajer.
- Supabase produksi fecttvtxbvdzgwmdwrbk pagifarm-api v11, staging zmojqmdkifpajdkwkvts v4. Hash Edge identik 79e1ecb35481ba795596f2f63cd0d71f41c2de0b5c4d716e73aaca5740e36e80. Auth diperiksa handler. POST snapshot anonim produksi ditolak 401.
- Pemulihan selektif sudah dijalankan satu kali pada versi data 52 menjadi 53. Jangan jalankan ulang 0013. Baca ulang menunjukkan 2 Auth, 2 staf, 1 pengaturan, 54 meja (39.724 lubang), 8 komoditas, 13 pelanggan, 58 item, 12 dokumentasi pelatihan, 1 audit. Tidak ada transaksi aktif lama. Enam posisi C3–C8 perlu konfirmasi. Stok harus dihitung fisik, termasuk bila benar-benar nol. Tidak memulihkan pemasok atau harga yang belum terverifikasi.
- qa/ berisi hasil pemeriksaan. Lulus berarti hanya cakupan pada baris tersebut. Pemeriksaan baca produksi tidak membuktikan simpan. Tes browser lokal dan API dengan adaptor tiruan tidak membuktikan login atau hak akses Supabase nyata.

| Modul | Status dan bukti |
|---|---|
| Dashboard dan peta | Lulus baca produksi Manajer. Panel Excel hilang. 54 meja tampak tanpa siklus. Lokasi fisik belum diaudit. |
| Persemaian, tanam, estimasi, panen, sortasi | Lulus buka halaman. Belum diuji siklus tulis per peran di Supabase. Pertahankan bruto terpisah dari neto. |
| Monitoring | Lulus koreksi dan muat ulang lokal, ekspor XLSX/PDF/ZIP, lima lebar layar. PPM dan EC tetap terpisah. Temuan dan tugas baru diuji buka di produksi. |
| Persediaan, pemasok, pelanggan | Lulus baca persediaan dan pelanggan produksi serta edit lokal. Koreksi stok hanya satu pergerakan dalam tes. |
| Pembelian, penjualan | Lulus lokal untuk koreksi, pembayaran balik, pengiriman dan penerimaan parsial. Piutang baru baca produksi. |
| Kas | Lulus edit akun lokal, uji izin terisolasi. Pemasukan, pengeluaran dan analisis terbuka. Belum ada bukti transaksi kas melalui login nyata saat ini. |
| Impor | CSV UTF-8 dan XLSX satu lembar, maksimal 100 baris dan 2 MB. Kolom sesuai templat, urutan bebas. Pelanggan, area, barang dan kas. Gunakan tanggal teks. Pratinjau bisa diedit. Uji UI pelanggan dan backend tiruan barang, duplikat, izin kas. Belum semua jenis melalui server nyata. |
| PWA | Dua konteks Chromium, opsional, wajib, draf dan cache lulus. Perangkat fisik pengguna belum diuji. |
| Pelatihan | 12 dokumentasi di database, bukan agenda dan transaksi. Belum diuji UI pemilik. |
| Website Manager | Gagal syarat aktivasi. Migrasi 0012 ditahan, CMS produksi belum diaktifkan. Draf konten belum dimasukkan. |

## Rilis terbaru
2.1.5 commit 73cacc8, Netlify 6b281152b3e88ae72082510f, revision 6af18fdd14c2efed1978, minimum 2.1.4. Pengaturan Sistem menampilkan update opsional 4 jam, terpasang di sesi Manajer, status Terhubung. Impor, Peta dan Persediaan dibuka kembali. 194 tes, lint, build lulus. Uji PWA memakai build demo sebelum perbaikan atribut tabel impor. Uji final browser terisolasi menggunakan build produksi dengan Auth dan database tiruan, termasuk sel terbuka, 503 dan coba ulang. Audit TSV berurutan berkas, jumlah tabel, pemakaian editor langsung, pemanggilan selectableRow. Bukan hitungan cakupan kolom.

## Prioritas berikut sesuai arahan terakhir
1. Website Manager di OS dahulu. Pemeriksaan produksi hanya baca menunjukkan nol tabel dan fungsi pf_cms_*, belum ada bucket pf-website-media. Jangan jalankan 0012 tanpa persetujuan. Uji regresi SQL staging dan tinjau kebijakan media privat untuk draf sebelum meminta persetujuan. Jangan mengubah peran akun. MANAGER memerlukan cms.manage, OWNER memegang publikasi.
2. Terapkan draf, pratinjau privat, publikasi dan penarikan per item, audit dan konfirmasi. Uji satu produk dari daftar hingga detail di isolasi, termasuk gambar dan cache. Periksa foto kebun, produk, varian, hak video, logo, program, harga per satuan, ketersediaan, kontak dan FAQ masing-masing sebelum tayang. Lengkapi kontrol menu, dropdown, teks, halaman, artikel dan galeri.
3. QA akun staging OWNER dan MANAGER dengan autentikasi resmi. Kredensial uji tidak ada dalam paket. Uji simpan, reload, konflik dan koreksi seluruh modul. Perluas editor langsung terutama tabel input operasional. Pertahankan koreksi transaksi dan audit baca-saja. Lengkapi draf lokal, kartu HP, pencarian, filter dan ekspor. Audit fisik dan katalog setelah fitur. Jangan impor workbook historis.
