# PagiFarm — Living Experience: Rancangan website & pemulihan master data
20 Desember 2026 WIB — Draf untuk peninjauan pemilik, sebelum coding dan perubahan produksi.

## 1. Koreksi dari release 2.1.3
Kode PagiFarm OS pada FarmMapPage menggambar meja dari master area aktif (db.areas); reset v52 mengosongkan master itu, walaupun denah referensi tetap ada. Fasilitas statis masih muncul karena dirender dari BOGOR_FACILITIES. Referensi farmLayout.ts dan tes farm_layout.test.ts merekam 54 meja (52 produksi, B7/B8 semai), 11 fasilitas, kapasitas legenda 39.724 lubang; C3–C8 memerlukan verifikasi penomoran fisik, bukan pengisian asumsi. Jangan mengubah tata letak yang disepakati. Pertahankan konfigurasi fisik terpisah dari data siklus/aktivitas. Peta harus tampil dengan status "belum ada data operasional" sekalipun belum ada transaksi.
DashboardPage masih memiliki kartu Riwayat data Excel yang kondisional untuk Owner; hapus dari dashboard/menu harian. Arsip sumber privat bukan data operasional. Website Manager memiliki UI dasar enam tab tetapi mode CMS produksi belum diaktifkan. Semua tindakan ini belum diterapkan dalam draf perencanaan.

## 2. Matriks pemulihan data
- Pertahankan kedua akun, profil/role dan konfigurasi dasar; tidak perlu reset lagi.
- Master kebun: pulihkan kode, koordinat, kapasitas, fungsi meja, fasilitas dan denah dari sumber yang telah diverifikasi. Jangan seed status tanaman, kegiatan, alarm atau contoh demo.
- Master tanaman/katalog: pulihkan varietas dan produk yang berasal dari referensi pemilik; detail, satuan, foto, spesifikasi. Harga jual hanya setelah dikonfirmasi masih berlaku; harga tak diketahui tampil "Hubungi kami", bukan Rp0.
- Persediaan dan Gudang: master SKU, kategori, satuan, lokasi rak/gudang, pemasok, peralatan. Jumlah lama, jika dapat ditelusuri, adalah snapshot historis bertanggal; saldo awal aktif memerlukan hitung stok aktual/pengesahan; tidak membuat mutasi fiktif.
- Riwayat pelatihan: program, tanggal, institusi, jumlah peserta, deskripsi, dokumentasi, fasilitas, materi. Pisahkan riwayat selesai dari jadwal mendatang. Publikasikan hanya data/foto/nama institusi yang disetujui; tidak membuat testimoni atau sertifikasi palsu.
- Penjualan: master produk, kategori, satuan, foto, daftar harga terverifikasi, profil kemitraan/portofolio yang disetujui; penjualan historis dapat dipulihkan sebagai referensi terpisah dengan tanggal asal jika diperlukan, bukan transaksi aktif, piutang, invoice, kas, atau stok. Website tidak membutuhkan daftar transaksi individual atau identitas pelanggan; untuk portofolio gunakan ringkasan publik yang disetujui saja.
- Operasional harian kosong: semai/planting/panen aktual, monitoring, insiden, tugas, packing, mutasi aktivitas. Keuangan kosong: kas, biaya, piutang, pembayaran, pengajuan, jurnal, saldo lama. Tidak impor ulang sembilan workbook penuh. Seleksi baris sesuai kategori dan sumber; tidak menyentuh Auth.
- Data baru yang sudah diinput setelah reset tidak boleh ditimpa. Restore selektif, deduplikasi, validasi, dan uji isolasi dahulu; jangan membuat salinan data produksi tambahan atas instruksi pemilik.

## 3. Sitemap website publik
Pertahankan URL lama; gunakan subroute/anchor yang kompatibel dan drop-down yang tidak reload. Navigasi utama: Beranda | Belanja | Pelatihan & Eduwisata | Kebun Kami | Panduan | Tentang Kami. Header: cari produk/konten, keranjang, Hubungi Kami. CTA personalisasi hanya bila data ada.

| Menu | Dropdown | Konten |
|---|---|---|
| Beranda / | Tanpa dropdown | Hero brand, CTA utama, profil ringkas, produk/penawaran terpilih, program pelatihan, perjalanan seed-to-table, cerita/video, teaser denah & simulasi, kemitraan yang disahkan, CTA kontak. |
| Belanja /belanja | Semua Produk; Sayuran Segar; Nutrisi & Media Tanam; Benih; Alat Ukur & Monitoring; Pompa & Perlengkapan; Sistem Wick & Instalasi | Kartu foto, unit, harga terkonfirmasi, availability aman; pencarian/filter kategori/harga; detail produk, varian/berat, spesifikasi, pemakaian, rekomendasi, pemesanan/keranjang. Jangan menganggap kit contoh sebagai SKU resmi. |
| Pelatihan & Eduwisata /program | Semua Program; Outing Class; Workshop; Private Class; Korporasi & Institusi/MPP; Sertifikasi BNSP; Riwayat Pelatihan; Jadwal/Konsultasi | Paket sesuai program lama (Pagi Farm Tour, Sprout & Sensory Explorer, Green Hydro-Adventure, Workshop Hidroponik & Tempe, Private Class 101 dan intensif 3 hari, MPP/MPP Plus, program custom, jalur BNSP bila terverifikasi). Per detail: tujuan, materi, durasi, rundown, sasaran, fasilitas, kapasitas, biaya jika sah, jadwal, dokumentasi dan pendaftaran inquiry/WhatsApp. Riwayat tanggal dan foto terpisah dari booking aktif. |
| Kebun Kami /kebun-kami | Profil Kebun; Denah & Fasilitas; Perjalanan Tanaman; Harvest Atlas; Simulasi Pertumbuhan; Desain Instalasi; Tur & Galeri | Denah fisik akurat, informasi fungsi area tanpa data operasi privat, alur semai–tanam–panen–sortasi/distribusi, ensiklopedia komoditas dan simulasi edukasi yang dibedakan dari monitoring aktual. Garden Builder dan Kit Builder memakai kapasitas/BOM yang terkonfirmasi; 3D lanjutan ditunda. |
| Panduan /panduan | Dasar Hidroponik; Nutrisi, pH & PPM; Sistem Wick/NFT/DFT; Perawatan & Hama; Alat & Kalibrasi; Panen & Penyimpanan; FAQ | Artikel, filter, media, daftar langkah, sumber, tanggal pembaruan, pencarian, rekomendasi produk/program yang relevan. |
| Tentang Kami /tentang | Profil & Visi Misi; Perjalanan PagiFarm; Mitra & Kolaborasi; Dokumentasi/Media; Kontak & Lokasi | Brand, profil, pencapaian dan mitra yang terbukti, galeri foto/video resmi, peta lokasi/jam/kontak dan sosial yang terverifikasi. |

Halaman pendukung: /produk/:slug, /program/:slug, /panduan/:slug, /keranjang, /kontak, kebijakan privasi, ketentuan pemesanan, 404. Tahap awal keranjang → ringkasan pemesanan → kontak/WhatsApp bila nomor resmi tersedia; belum payment gateway atau checkout otomatis. 

## 4. Susunan Home — arah desain
1. Hero kuat dengan foto/video nyata kebun dan 2 CTA (Belanja Sayuran; Lihat Program).
2. Tentang kebun dan manfaat yang dapat dibuktikan (tanpa angka marketing palsu).
3. Produk pilihan: segar dan hidroponik, harga/unit hanya terverifikasi.
4. Pelatihan & Eduwisata: paket, pengalaman, CTA jadwal.
5. Seed-to-table dan denah: ringkas, klik untuk eksplorasi.
6. Cerita PagiFarm: video, dokumentasi pelatihan, kolaborasi yang sah.
7. Edukasi dan simulasi: kartu/teaser menuju halaman khusus; interaksi berat tidak menahan Home.
8. Kontak/kunjungan dan footer.

Desktop: dropdown bertingkat maksimal 2, header ringan, navigasi keyboard. Mobile: bottom nav Beranda/Belanja/Program/Kebun/Menu, keranjang dan pencarian terjangkau, accordion dan tap; tanpa horizontal page overflow. Visual asli PagiFarm, hijau, krem/putih, foto kebun/produk asli, layout profesional. Animasi ringan dan reduced-motion; video satu aktif, autoplay tanpa suara hanya saat terlihat, kontrol pause, embed sesuai izin platform. Tidak ada konten palsu. Bagian kosong disembunyikan atau diberi empty state yang jujur.

## 5. Website Manager di OS — target struktur editorial
1. Ringkasan: status Live/Draf/Offline/Error, versi publication, terakhir sinkron, peran, shortcut preview, perubahan menunggu terbit.
2. Halaman & Navigasi: pilih halaman/section, edit judul/deskripsi/CTA/link/foto, tampil/sembunyikan, urutkan, header/dropdown, footer, tema dalam preset aman. Semua teks yang dapat diatur punya field key; bukan arbitrary HTML.
3. Produk & Katalog: kategori, relasi master SKU, deskripsi, foto/varian, unit/harga jual, aturan ketersediaan, featured; stok publik dari pemetaan terkonfirmasi, bukan saldo historis atau angka rekaan.
4. Program & Pelatihan: kategori, paket, jadwal, materi, durasi, kapasitas, biaya publik terverifikasi, registrasi/inquiry, riwayat acara, foto, testimonial yang disahkan.
5. Profil Kebun: denah statis dari master area + profil fasilitas, tur/galeri; tidak membuka monitoring/stok operasional sensitif.
6. Media & Panduan: unggah gambar aset publik atau tautan video resmi, thumbnail/caption/alt, kategori, penempatan, jadwal, artikel/FAQ. Preview klik langsung dengan editor yang aksesibel.
7. Identitas & SEO: logo, brand, kontak resmi, sosial/Maps, title/meta/OG, sitemap dan index controls, banner/kampanye.
8. Publikasi & Audit: draft → preview → review → publish/rollback, status dan catatan perubahan, konfirmasi aksi berisiko, role-based; editor hanya draf, publisher sesuai kebijakan. UI menampilkan error nyata bila gagal sinkron.

Single source of truth: Master OS (data terpilih) → draft Website Manager → validasi izin, status dan tanggal → snapshot publik Supabase → website. Publik hanya membaca snapshot terbit dan media publik; RLS menjaga data akun/kas/stok internal/draf/riwayat privat. Perubahan katalog tidak otomatis membuka data ERP. Sistem hanya menggunakan domain OS dan website yang ada; tidak membuat domain ganda.

## 6. Urutan implementasi setelah rancangan dikonfirmasi
P0: Perbaiki peta master/empty state dan hilangkan UI riwayat Excel. QA: jumlah meja, kapasitas, posisi C provisional, fasilitas, akun, operasional/keuangan kosong; cek master existing dan deduplikasi.
P1: Pulihkan selektif data statis/sumber sah (master katalog & gudang, pelatihan, referensi penjualan). QA: tak ada data palsu/duplikasi/efek ledger, status/price/stock jelas dan provenance.
P2: Audit dan izin spesifik terhadap migrasi CMS produksi 0012 (tabel/fungsi, baca publik hanya publication, bucket gambar publik), QA isolasi, aktifkan Website Manager pada existing domain, tes owner/master/manager sesuai hak. Tidak bypass approval; tidak terbitkan draft bila gagal.
P3: Terapkan arsitektur menu, halaman, dropdown, konten dan CMS binding, interoperabilitas katalog/program/denah, mobile dan aksesibilitas; simulasi edukasi sederhana dengan parameter; 3D lanjutan tersendiri.
P4: QA autentikasi, peran, CRUD langsung sel, upload baru, PWA notification, mobile/desktop, keranjang/inquiry dan publikasi→website, RLS, safe modal, deep link, performa. Deploy rilis ke domain yang sama hanya setelah QA dan izin yang diperlukan. Uji data aktual kemudian oleh user.
Tidak ada kode produksi atau database yang diubah saat menyusun draf ini.
