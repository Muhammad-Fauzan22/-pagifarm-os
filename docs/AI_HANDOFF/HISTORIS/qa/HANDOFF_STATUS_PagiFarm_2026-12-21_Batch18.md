# PagiFarm • 21 Desember 2026 • Batch 18

## Titik lanjut

Mulai dari dua folder kode di arsip ini. Batch 18 merupakan kandidat lokal. Jangan unggah dist QA yang memakai kunci sintetis. Jangan jalankan ulang skrip penyiapan data produksi. Pertahankan akun dan transaksi. Tidak ada impor workbook historis. Periksa ulang revisi sebelum bertindak karena Owner dapat mengubahnya setelah laporan ini.

| Lingkungan | Bukti | Status |
|---|---|---|
| [OS produksi](https://pagifarm-os.netlify.app/website) | v2.1.6 • 8ed5fef • Netlify 6b2814fc85da7312c5fe8ef2 • PWA 370abd779a0d52821693 • minimum 2.1.4 | Website Manager dapat dibuka oleh Manajer. Buka ulang PWA bila versi lama masih aktif. Dua perangkat belum diuji bersama. |
| [Website produksi](https://pagifarm-living-experience.netlify.app/belanja) | 69db5b8 • Netlify 6b28159e84f919a1333afb78 | Belum ada publikasi CMS. Pratinjau JPG memakai hasil uji lokal. |
| Supabase fecttvtxbvdzgwmdwrbk | Edge v12 • 0014–0018 sudah diterapkan • revisi 56 | 1 objek privat, 1 referensi Pakcoy cocok, 0 baris publikasi. |
| Isi CMS | 9 produk, 3 program pelatihan, 22 teks | Draf. Harga WhatsApp Business berlaku sampai diubah. Stok fisik belum dipastikan. Jangan menyimpulkan ketersediaan dari harga. |

## Bukti uji

- **Lulus di produksi** — Manajer mengunggah foto asli Pakcoy sekitar 799 KB, menyimpan draf, memuat ulang dan melihat pratinjau dengan lebar asli 1080 piksel. Permintaan anonim ke rute media draf menghasilkan HTTP 404. Tabel produk privat menghasilkan 401 dan publikasi 200 dengan daftar kosong. Lihat batch18_qa/public-image dan batch17_qa/anonymous. Foto sumber yang sudah tersedia sebagai aset statis terpisah tidak ikut menjadi privat.
- **Temuan produksi** — persiapan unggahan sempat terlihat seperti penyimpanan selesai. Batch 18 membedakan proses unggah dari simpan draf, mengunci editor selama transfer, mencegah unggah bersamaan dan memberi petunjuk simpan setelah unggah. Perlu uji ulang dengan jaringan lambat setelah rilis. Periksa juga pratinjau sebelum simpan dan kedaluwarsa tautan sementara setelah 900 detik.
- **Lulus lokal** — OS v2.1.7, 196 tes dalam 40 berkas, lint dan pemeriksaan tipe. Website 22 tes lulus, 1 uji staging dilewati. Lihat batch18_qa/tests-final, lint-final, types, webtests, osbuild dan webbuild. Peringatan ukuran bundel website perlu ditinjau.
- **Lulus terisolasi** — SQL PGlite memeriksa larangan publikasi oleh Manajer, konflik revisi, harga, penyaringan kolom privat serta penarikan produk. Respons publikasi lokal disajikan melalui intersepsi rute REST. Uji 390 dan 1280 piksel membuka daftar dan detail Pakcoy Rp10.000 per 250 g, menarik produk, memicu fokus kembali, memeriksa detail tidak ditemukan dan tautan hilang. Tautan 9 produk juga diperiksa di daftar. Lihat batch18_qa/webflow dan batch17_qa/price3.
- **Perubahan website lokal** — harga dan satuan lebih menonjol, kartu tiga kolom di desktop, tombol lebih besar, filter kosong disembunyikan, pilihan kategori bisa direset dan gambar pertama dimuat lebih awal. Belum ada pengukuran performa lapangan.
- **Belum diuji menyeluruh** — publikasi nyata oleh Owner sampai penarikan di produksi, keranjang setelah penarikan, semua kombinasi peran per modul ERP, impor XLSX/CSV baru hingga simpan, koreksi transaksi, konflik dua perangkat, sinkronisasi draf offline serta pembaruan PWA kandidat. Status rilis hosting tidak membuktikan kesiapan seluruh OS.

## Urutan berikutnya dari kebutuhan pengunjung ke kontrol OS

| Batch | Kebutuhan | Kontrol di Website Manager | Bukti lulus |
|---|---|---|---|
| 19 | Pengunjung hanya melihat pilihan yang disetujui | Tampilkan selisih draf dan publikasi termasuk teks dan pengaturan, hak foto, harga, satuan, stok, revisi dan URL. Owner memeriksa seluruh isi sebelum konfirmasi. Manajer hanya mengedit draf. | Uji pilot Pakcoy setelah disetujui Owner. Catat revisi publik, periksa daftar, detail dan keranjang tanpa login. Sembunyikan, periksa ulang setelah fokus dan sesudah 15 detik. Pastikan pesanan lama tidak dapat dikirim dengan data usang. |
| 20 | Foto cepat dan benar | Pustaka media dengan hak pakai, teks alternatif, urutan, ganti gambar, progres, coba ulang dan daftar pemakai sebelum hapus | Uji unggahan putus, URL kedaluwarsa dan foto yang masih dirujuk. Audit salinan statis. Ukur LCP di HP. |
| 21 | Pembeli mengetahui jumlah dan biaya | Hubungkan SKU, varian, berat neto, satuan, harga berlaku dan status ketersediaan terpisah. Sediakan pratinjau pesan WhatsApp. | Blokir pemesanan saat data wajib tidak valid. Hitung ulang isi keranjang saat harga atau ketersediaan berubah. Jangan tampilkan stok internal. |
| 22 | Peserta tahu jadwal yang bisa dipilih | Paket, kapasitas, tanggal tutup, hari libur, harga per peserta dan tombol tanya jadwal | Jadwal lampau atau penuh tidak dapat dipilih. Harga paket tidak disamakan dengan harga per orang. |
| 23 | Navigasi, media dan panduan mudah ditemukan | Atur menu, dropdown, hero, galeri, artikel, FAQ, video dan metadata per halaman. Pratinjau privat, urutkan dan tarik per bagian. | Uji tautan langsung, izin sematan, jeda, reduced motion dan metadata produk terbit saja. |
| 24 | Staf tetap melihat konteks saat menggulir | Bekukan judul ringkas, tab dan kepala kolom. Di HP gunakan satu baris tab yang dapat digeser. Pertahankan pilihan, filter, posisi menu dan fokus. | Uji Website Manager dan Persemaian pada 320–1280 piksel, zoom, keyboard virtual, Enter dan Escape. Sel aktif dan tombol tambah harus tetap terlihat. |
| 25 | Tim dapat memakai alur harian | Audit lintas modul dan peran, uji simpan lalu muat ulang, pembaruan lunak dan wajib di dua perangkat | Catat hasil per peran untuk semai, panen bruto, estimasi, monitoring PPM dan EC terpisah, temuan, gudang, pembelian, penjualan neto dan keuangan. Gunakan data sintetis hanya di isolasi. |

## Acuan dan cara mengulang

- [W3C F110](https://www.w3.org/WAI/WCAG22/Techniques/failures/F110) menjadi acuan tes fokus agar tab atau header yang terkunci tidak menutupi kontrol.
- [web.dev LCP](https://web.dev/articles/optimize-lcp/) mendasari pemuatan awal gambar utama. [Google Search untuk produk](https://developers.google.com/search/docs/appearance/structured-data/product?hl=id) menjadi acuan metadata katalog. Gunakan hanya harga dan status publik yang sudah diverifikasi.
- [Supabase Storage](https://supabase.com/docs/guides/storage/serving/downloads) menjelaskan tautan sementara untuk pratinjau privat. Jangan salin tautan bertanda tangan ke metadata atau arsip publik.
- Verifikasi dengan `sha256sum -c SHA256SUMS.txt --quiet` dari akar hasil ekstraksi. Pasang dependensi terkunci dengan npm ci di kedua proyek dan pagifarm-os/scripts/qa/isolated-postgres. Gunakan Chromium lokal dan jalankan `bash scripts/qa/batch18.sh` dari pagifarm-os di salinan terisolasi. Jangan menjalankan dua salinan bersamaan karena berkas uji sementara memakai nama yang sama. Tes dijalankan per bagian saat penyusunan checkpoint ini.

Build OS dan website lulus. Commit lokal OS 87fae43 dan website 282c749. Hasil pengujian SQL dan media lokal tersimpan di batch18_qa/sql-local.
