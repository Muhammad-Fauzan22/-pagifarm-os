Saya cek dulu fakta terbaru, terutama lisensi library dan batas paket gratis Supabase/Netlify, karena itu yang paling sering berubah.

# Hasil olahan: PagiFarm OS, dari ide awal ke arsitektur yang lebih kokoh

Arah dari diskusi sebelumnya sudah benar: tampilan ala Excel untuk input massal, Supabase sebagai data pusat, Netlify sebagai hosting. Tetapi riset ulang menemukan **tiga klaim penting yang keliru atau menyesatkan**, dan **satu risiko besar yang belum dibahas sama sekali**, yaitu keamanan data. Keempatnya mengubah rekomendasi.

## 1. Koreksi atas diskusi sebelumnya

| Klaim di diskusi | Hasil riset | Dampak |
|---|---|---|
| AG Grid Community bisa copy-paste massal dari Excel | Range selection, clipboard, dan Excel export hanya ada di AG Grid Enterprise, bukan Community. Enterprise juga memakai lisensi berbayar dengan watermark saat dicoba tanpa key. | AG Grid Community **tidak cocok** untuk target "terasa seperti Excel". Fitur inti yang Anda minta justru yang berbayar. |
| Handsontable Community Edition itu gratis | Versi terakhir Handsontable yang berlisensi MIT adalah 6.2.2 (Desember 2018). Sesudahnya lisensinya komersial. Alat internal perusahaan dan aplikasi back-office termasuk pemakaian komersial yang butuh lisensi berbayar. | **Jangan dipakai.** PagiFarm OS adalah alat internal bisnis. |
| Univer gratis dan sempurna | Inti Univer berlisensi Apache-2.0, tetapi impor/ekspor XLSX, grafik, pivot, dan kolaborasi real-time adalah fitur Pro. | Boleh dipakai sebagai inti, tetapi fitur yang Anda butuhkan untuk impor/ekspor Excel ada di tier berbayar. |
| Jspreadsheet CE cocok untuk semua kolom hitung | CE berlisensi MIT. Namun formula CE hanya yang dasar seperti SUM, AVERAGE, dan aritmetika. Formula lanjutan dan lintas-sheet ada di Pro. Sebagian besar commit CE datang dari satu maintainer. | Aman untuk rumus sederhana seperti Utilisasi. Tetapi ada risiko ketergantungan pada satu orang. |
| "Gratis seumur hidup" untuk seluruh stack | Library grid memang bisa gratis, tetapi **hosting dan database punya batas** (lihat bagian 2). | Premis "gratis selamanya" perlu diganti menjadi "gratis selama batas ini tidak terlampaui". |
| Pasang SheetJS (xlsx) dari npm | Paket xlsx di npm terkunci di versi 0.18.5. Versi itu punya dua celah keamanan berat (prototype pollution dan ReDoS) yang baru diperbaiki di versi 0.19.3 dan 0.20.2, yang hanya tersedia dari cdn.sheetjs.com. | Minta AI memasang dari tarball resmi SheetJS, atau pakai **ExcelJS** (MIT). |

## 2. Batas "gratis" Supabase dan Netlify

**Supabase Free**
- Kapasitas database 500 MB. Proyek yang tidak aktif selama 1 minggu otomatis di-pause, dan maksimal 2 proyek aktif.
- Backup otomatis tidak termasuk di paket gratis. Paket Pro $25/bulan menyimpan backup harian selama 7 hari.
- Data PagiFarm mencakup piutang, pemasukan, dan stok. Kehilangannya tanpa backup jauh lebih mahal daripada $25/bulan.

**Netlify Free**
- Batas 300 kredit per bulan. Ini batas keras tanpa overage, dan pemakaian komersial di paket gratis diperbolehkan. Vercel Hobby tidak mengizinkan pemakaian komersial, jadi Netlify tetap pilihan yang tepat.
- Setiap deploy produksi memakai 15 kredit, sedangkan deploy preview gratis. Dari hitungan saya, 300 kredit setara sekitar 20 deploy produksi per bulan jika tidak ada pemakaian lain. Kalau Anda sering meminta AI memperbaiki lalu deploy ulang, kredit bisa cepat habis. **Biasakan menguji di deploy preview, lalu rilis ke produksi seperlunya.**

## 3. Risiko terbesar: keamanan Supabase pada aplikasi buatan AI

Ini belum dibahas di diskusi sebelumnya, padahal paling penting.

- Kunci `anon` Supabase memang publik. Satu-satunya hal yang melindungi data adalah Row Level Security (RLS).
- Seorang peneliti memindai 1.645 aplikasi Lovable dan menemukan 170 aplikasi dengan tabel yang bisa dibaca hanya dengan kunci publik, termasuk email dan alamat. Pada pemindaian lain, hampir 1 dari 4 aplikasi buatan AI malah menaruh kunci `service_role` (akses penuh database) di browser.
- Masalah lain yang sering muncul: kebijakan RLS yang mengizinkan pengguna mengubah kolom apa pun di barisnya, termasuk kolom peran atau status.

Aplikasi Anda berisi data keuangan dan pelanggan, jadi RLS wajib diperiksa sebelum fitur baru ditambahkan. Cara cek cepat: tanpa login, coba akses `https://PROJECT.supabase.co/rest/v1/NAMA_TABEL?select=*` dengan kunci anon. Kalau data keluar, tabel itu terbuka. Mengaktifkan RLS cukup satu baris SQL per tabel, tetapi penulisan data butuh policy tersendiri.

## 4. Premis yang disempurnakan

Premis lama: *"Ganti semua tabel menjadi grid Excel."*

Premis baru: **Gunakan dua mode input, dengan satu sumber kebenaran di database.** Ini rekomendasi saya berdasarkan temuan di atas, bukan fakta dari sumber.

1. **Mode Admin (laptop):** grid ala Excel untuk input dan rekap massal, seperti Data Kebun, Master Komoditas, Penjualan, Pembelian, Pemasukan, dan Pengeluaran.
2. **Mode Lapangan (HP):** form singkat atau kartu dengan tombol besar, bukan grid. Grid spreadsheet sulit dipakai dengan jari di layar kecil. Untuk panen, monitoring pH/PPM, dan sortasi, pekerja cukup memilih meja lalu mengisi 2–3 angka.
3. **Logika hitung di database, bukan di grid.** Utilisasi, subtotal, dan sisa piutang sebaiknya dibuat sebagai generated column atau view di Postgres. Hasilnya konsisten di semua halaman dan tidak bergantung pada formula library.
4. **Simpan massal, bukan per sel.** Saat paste 100 baris dari Excel, kirim satu `upsert` batch, jangan 100 request terpisah. Tambahkan validasi dan indikator "tersimpan".
5. **Peran dan jejak audit.** Pisahkan peran admin, staf kebun, dan keuangan lewat RLS. Catat siapa mengubah apa, terutama di Keuangan dan Persediaan.

## 5. Pilihan resource yang direvisi

| Kebutuhan | Pilih | Hindari / catatan |
|---|---|---|
| Grid ala Excel (admin) | **RevoGrid** (MIT). Mendukung copy/paste dari Excel dan Google Sheets, serta formula dengan sintaks Excel. **Jspreadsheet CE** (MIT) sebagai alternatif untuk rumus sederhana. | AG Grid Community (tanpa clipboard dan range), Handsontable, Jspreadsheet Pro, AG Grid Enterprise |
| Form HP (lapangan) | Komponen form biasa, atau TanStack Table jika perlu tabel ringan | Memaksakan grid di layar kecil |
| Impor/ekspor `.xlsx` | **ExcelJS** (MIT), atau SheetJS dari tarball resmi | `npm install xlsx` biasa |
| Nota/PDF | jsPDF + autotable atau pdfmake | Belum saya verifikasi lisensi terbarunya |
| Grafik | Recharts atau Chart.js | Belum saya verifikasi |
| Backup | Jadwal `pg_dump` mingguan via GitHub Actions, atau upgrade Supabase Pro | Mengandalkan paket gratis tanpa backup |
| Uji keamanan | Cek anon-key manual, atau alat pemindai seperti vibeward dan rlsgate | Alat-alat itu dibuat komunitas kecil, jadi periksa dulu sebelum dipakai |

## 6. Ide tambahan yang belum disebut

Urut dari dampak terbesar:

1. **Audit RLS dan backup** (wajib, dikerjakan pertama).
2. **Kirim nota lewat WhatsApp** dengan tautan `wa.me` yang berisi teks invoice. Tidak perlu API berbayar, dan cocok dengan kebiasaan pengepul dan reseller.
3. **Format lokal Indonesia:** `Intl.NumberFormat('id-ID')` untuk Rupiah, tanggal berformat Indonesia, dan fungsi terbilang di nota.
4. **Template impor Excel** yang divalidasi baris demi baris, dengan laporan kesalahan sebelum data masuk database. Ini mempermudah migrasi dari spreadsheet lama.
5. **Peringatan otomatis:** stok nutrisi menipis, piutang lewat jatuh tempo, atau panen jauh di bawah estimasi.
6. **QR meja kebun** setelah fondasi stabil.
7. **Mode offline** dengan IndexedDB dan antrean sinkronisasi untuk area yang sinyalnya lemah. Ini paling rumit karena ada risiko konflik data, jadi kerjakan terakhir dan evaluasi dulu pustaka sinkronisasinya (belum saya riset).

## 7. Peta jalan bertahap

- **Fase 0, keamanan dan fondasi:** audit RLS di semua tabel, buat peran pengguna, jadwalkan backup, pastikan tidak ada `service_role` di kode frontend.
- **Fase 1, satu modul percontohan:** pilih Penjualan atau Panen, pasang RevoGrid, jadikan Utilisasi/subtotal generated column, dan uji di deploy preview Netlify.
- **Fase 2:** ekspor/impor Excel, nota PDF, dan kirim lewat WhatsApp.
- **Fase 3:** mode lapangan di HP, grafik dashboard, dan QR.
- **Fase 4:** offline sync, jika benar-benar dibutuhkan.

## 8. Prompt perbaikan untuk AI pembuat aplikasi

```
Konteks: PagiFarm OS memakai Supabase (Postgres) + Netlify. Kerjakan berurutan dan tampilkan hasil tiap langkah.

1. AUDIT KEAMANAN DULU: daftarkan semua tabel; aktifkan RLS di semuanya; buat policy per peran (admin, staf_kebun, keuangan) dengan USING dan WITH CHECK. Pastikan pengguna tidak bisa mengubah kolom peran sendiri. Pastikan service_role key tidak ada di kode frontend atau variabel VITE_/NEXT_PUBLIC_.
2. Jadikan Utilisasi, subtotal, dan sisa piutang sebagai generated column atau view di Postgres.
3. Untuk halaman admin, ganti tabel HTML dengan RevoGrid (lisensi MIT; JANGAN Handsontable, AG Grid Enterprise, atau Jspreadsheet Pro). Wajib: edit langsung di sel, panah/Enter, dropdown, paste dari Excel. Paste banyak baris disimpan lewat satu upsert batch, dengan validasi dan indikator tersimpan.
4. Untuk halaman lapangan (HP), buat form singkat dengan tombol besar, bukan grid.
5. Untuk ekspor/impor .xlsx pakai ExcelJS; jika SheetJS, pasang dari tarball cdn.sheetjs.com, bukan npm.
6. Gunakan deploy preview untuk uji; deploy produksi hanya saat siap.
```

## Catatan batas riset

Lisensi dan batas harga di atas saya verifikasi lewat pencarian per 21 Desember 2026, tetapi harga bisa berubah, jadi cek halaman resmi sebelum memutuskan. Hal yang **belum** saya verifikasi: lisensi terbaru jsPDF, pdfmake, Recharts, dan html5-qrcode, serta pustaka sinkronisasi offline. Alternatif dari diskusi awal (Grist, NocoDB, Baserow) juga belum saya cek ulang, padahal bisa jadi opsi jika Anda lebih suka alat spreadsheet jadi daripada grid buatan sendiri.

Supaya revisi prompt dan komponen bisa lebih tepat, framework apa yang dipakai AI untuk PagiFarm OS (React, Next.js, Vue, atau HTML/JS biasa)?
