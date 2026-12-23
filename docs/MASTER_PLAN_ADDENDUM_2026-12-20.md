# Addendum arahan pengguna 20 Desember 2026 (prioritas tertinggi)
Berlaku untuk master plan PagiFarm OS dan website Living Experience; menggantikan instruksi P0D pengisian data historis.
- Excel historis hanya referensi struktur fitur, kolom, hubungan data, dan validasi. Jangan mengimpor ulang sembilan workbook, mengarang data, melakukan prefill historis ataupun mempublikasikan harga/stok yang tidak dikonfirmasi.
- Aplikasi mulai dengan formulir, tabel, keadaan kosong yang berfungsi, serta master konfigurasi kebun yang diperlukan. User mengisi data aktual manual atau mengunggah file baru. Pertahankan akun dan perubahan aktual pengguna. Pemisahan/reset data produksi lama hanya setelah klasifikasi asal, backup terverifikasi, konfirmasi cakupan, dan tanpa memutus kaitan ledger/stock.
- Seluruh tabel input: klik baris serta tombol Edit terlihat, isi ulang nilai saat ini, validasi dan simpan cloud dengan izin dan audit. Data terposting perlu koreksi/reversal kompensasi agar ledger dan stok tetap konsisten. Laporan turunan dan jejak audit merupakan hasil perhitungan/bukti, bukan nilai yang ditimpa.
- Navigasi Analisis/Pengaturan harus mempertahankan expanded state dan scroll sidebar lintas lazy route; menu aktif terlihat dan tidak membuat seluruh application shell dimuat ulang.
- Content / Website Manager harus terlihat sesuai hak akses dan menyimpan draf serta publish ke website melalui Supabase. Website publik sudah tersedia untuk review paralel. CMS produksi harus diverifikasi sebelum ditandai siap; jangan seed harga/stok/konten palsu.
- Prioritas: fitur OS, QA penggunaan nyata; upload terbaru, laporan, planning, monitoring dan CMS. Lanjut data konten website setelah fitur. Simulasi 3D ditunda.
- Soft/hard PWA update tetap lewat domain yang sama; lindungi pekerjaan terbuka dan login pengguna. Tidak ada deployment domain ganda.

## Arahan final reset dan UX (19.42 WIB)
- Owner secara eksplisit meminta semua data transaksi lama dan baru serta seluruh master data dihapus; pertahankan akun Auth, profil dan hak akses. Reset v52 telah dilakukan dan terbukti kosong. Jangan melakukan seed atau input data pengganti; konfigurasi sistem minimal dipertahankan. Tidak ada backup tambahan atas instruksi terbaru.
- Standar UX baru: double-click sel pada desktop (ikon pensil/ketuk pada sentuh), Enter/simpan, Escape/batal, validasi seketika, status penyimpanan yang jujur. Untuk nilai turunan, ledger terposting, bukti audit, gunakan koreksi terkontrol agar data stok/kas tidak rusak.
- Visual: hierarki informasi, komponen konsisten, sederhana, aksesibel, responsif, gestur sesuai OS. Kartu mobile, filter/search/export, status CMS dan role-based nav. Offline draft aman dan sinkronisasi perlu implementasi teruji (jangan mengaku offline sync sudah tersedia jika belum).

### Klarifikasi setelah reset
- Instruksi pengguna terbaru: tidak perlu backup data tambahan; checkpoint hanya source code, konfigurasi contoh, dan bukti QA yang tidak memuat data produksi. Sebelum instruksi ini diterima, satu checkpoint internal rollback telah dibuat pada skema privat dan transaksi reset telah selesai. Jangan menjalankan ulang reset v52 atau menyalin payload tersebut.
- Website Manager belum aktif pada produksi: kandidat migrasi 0012 telah lulus audit terisolasi, tetapi persetujuan spesifik atas tabel/fungsi, publikasi terbatas konten terbit, dan bucket publik masih diperlukan. Manager secara default tidak memiliki izin CMS. Jangan mempublikasikan, mengubah role, atau menjalankan migrasi melalui jalur pengganti tanpa persetujuan.
