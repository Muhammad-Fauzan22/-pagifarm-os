# PagiFarm OS — Struktur Menu, Submenu & Fitur
**Inventaris versi 2.2.5 / Batch 35 · 21 Desember 2026 WIB**

[Akses aplikasi](https://pagifarm-os.netlify.app/) · [Laporan QA Batch 35](https://chatgpt.com/library?file_id=libfile_fde3_f-9de90476bfcc8191b572564e18064003_73b67a0568288191822e8a0656c7d93f&account_id=personal)

Dokumen ini memetakan navigasi aktual dari kode rilis, bukan rancangan navigasi baru. Terdapat **7 kelompok utama dan 29 menu pada sidebar**. Isi per menu berikut merupakan tab, fungsi, filter, tindakan, atau halaman yang ada di dalamnya; tidak semuanya merupakan submenu navigasi tersendiri. Akses bergantung pada izin pengguna.

## 1. RINGKASAN (2 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Dashboard | KPI area, kapasitas, tanaman aktif, estimasi dan realisasi panen, monitoring, temuan dan tugas; grafik panen, okupansi, grade; agenda internal, ringkasan kas/piutang untuk pengguna berizin, aktivitas dan peringatan terbaru. |
| Peta Kebun | Denah interaktif blok A–F dan fasilitas; mode Status, Kapasitas, Denah Asli, Daftar; pencarian dan filter, detail meja/siklus/panen, simulasi panen, tindakan cepat monitoring, tugas dan penanaman; pengelolaan/verifikasi master meja sesuai izin. |

## 2. PRODUKSI (5 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Persemaian | Tambah batch; tanggal semai manual, komoditas, meja semai, baki, lot benih, PIC, catatan; edit atau hapus dengan pemeriksaan alokasi bibit. |
| Penanaman | Pindah tanam dari batch semai atau tanpa batch, isi otomatis komoditas/tanggal, hitung bibit opsional, jumlah aktual, lokasi dan kapasitas meja, siklus aktif, edit/hapus dengan pemeriksaan keterkaitan. |
| Estimasi Panen | Prediksi berdasarkan kapasitas, komoditas dan parameter tanam; estimasi awal dan sisa target; filter hari ini, 7/30 hari, terlambat, data belum lengkap. |
| Realisasi Panen | Catat hasil per grade dalam kg, berat bruto dan layak jual; pilihan stok tujuan; edit/koreksi selisih stok dan pembatalan dengan pemeriksaan saldo, siklus dan pengemasan. |
| Sortasi & Pengemasan | Batch pascapanen, sumber hasil panen, tanggal, ukuran dan jumlah kemasan, susut dan ketertelusuran; koreksi/hapus batch sesuai ketergantungan. |

## 3. OPERASIONAL (5 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Monitoring Kebun | Catatan pagi/sore, pH dan PPM awal/akhir, volume nutrisi/pH Up/pH Down, kondisi air, pompa, tanaman dan lingkungan; filter meja/periode/siklus; grafik dan rekap terpisah; perubahan & laju per jam jika waktu sah; edit/hapus sesuai izin. |
| Temuan & Masalah | Catat lokasi, kategori, risiko, tanaman terdampak, dugaan penyebab, tindakan korektif, PIC, tenggat dan status; histori, edit, tutup, hapus bila tidak terhubung. |
| Tugas Tim | Tugas, PIC, jadwal/tenggat, prioritas, status, pembaruan, pembatalan dan pengingat terjadwal. |
| Persediaan | **Tab:** Persediaan (AB Mix / Benih), Aset Kantor, Sarana Kebun, Listrik (kWh). Master barang, SKU, kategori, satuan, lokasi, stok minimum, hitung fisik, mutasi masuk/keluar, koreksi, arsip dengan pemeriksaan stok dan relasi; tabel aset/fasilitas/listrik. |
| Pembelian | Daftar pemasok, pesanan pembelian, penerimaan sebagian/penuh, stok masuk, pembayaran, sumber dana kas/pribadi, reimbursement, koreksi dan pembatalan draf; master pemasok dengan edit/arsip. |

## 4. KOMERSIAL (4 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Penjualan | **Tab:** Penjualan Sayur; Produk Hidroponik & Margin. Pesanan per kg/pack, tarif otomatis dari pelanggan, multi-item, diskon, pengiriman, faktur otomatis, koreksi draf dan pembatalan sesuai status; tabel margin produk hidroponik. |
| Pelanggan | Master pelanggan/instansi, kontak, kategori, termin; tarif default atau per komoditas, satuan kg/pack, gram/pack, harga; edit dan arsip/aktifkan tanpa menghapus riwayat. |
| Piutang | Faktur dan pengaturan pembayaran; gabung/pisah faktur dari pesanan pelanggan yang sama jika memenuhi syarat; PDF dasar, jatuh tempo, pembayaran sebagian/lunas, sisa tagihan, pembalikan dan pemetaan metode bayar ke akun kas. |
| Pelatihan | **Tab:** Mendatang / Booking; Terlaksana & Bisdev. Master paket dan checklist fasilitas, instansi, jadwal internal, peserta/pendamping, tarif, DP, pelunasan, booking dan penjadwalan ulang; agenda & piutang otomatis; riwayat kegiatan, pendapatan kontrak, biaya, fee, pemasaran, bagi hasil; penjualan sayur latihan (pack 250 g), integrasi kas dan sisa estimasi panen. |

## 5. KEUANGAN (4 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Arus Kas | **Tab:** Transaksi Kas, Beban Tetap / Bulan, Gaji Mingguan. Master akun kas, saldo pembuka/akhir, pemasukan/pengeluaran, transfer internal, filter periode/akun, pembalikan tercatat. |
| Pemasukan | Pemasukan operasional, setoran modal dan transaksi masuk berdasarkan akun, metode, kategori, tanggal; memakai komponen keuangan yang sama. |
| Pengeluaran | Biaya operasional, penarikan pemilik dan transaksi keluar berdasarkan akun, metode, kategori, tanggal; pembalikan transaksi. |
| Analisis Keuangan | Ringkasan dan distribusi pengeluaran per kategori, arus kas dan konsolidasi akun. Arus kas bersih bukan laba akuntansi. |

Catatan: empat submenu berbagi komponen Finance, termasuk tab Transaksi Kas/Beban Tetap/Gaji Mingguan. RAB 12 A-Frame telah dihapus dari navigasi arus kas, bukan dari dokumen sumber.

## 6. ANALISIS (3 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Laporan | Estimasi panen, realisasi panen, monitoring kebun, persediaan gudang, arus kas (sesuai izin); grafik panen, distribusi temuan, pengeluaran; ekspor PDF dan data tabel (XLSX/CSV sesuai laporan). |
| Impor Data | Impor pelanggan, area tanam, barang gudang, kas masuk/keluar; XLSX satu lembar/CSV UTF-8, maksimum 100 baris dan 2 MB, templat CSV, validasi/cegah duplikat, edit pratinjau, simpan ke Supabase setelah baris valid. Bukan impor universal semua modul. |
| Riwayat Aktivitas | Audit aktivitas dan perubahan; catatan koreksi, pembatalan dan penghapusan sesuai izin; log tidak bisa dihapus langsung. |

## 7. PENGATURAN (6 menu)
| Submenu | Bagian / fitur yang tersedia |
|---|---|
| Data Kebun | Master area/meja, kode, zona, tipe instalasi, kapasitas, verifikasi posisi dan status; edit/arsip dengan perlindungan referensi. |
| Master Komoditas | Nama/varietas, kategori, umur tanam/panen, target berat, survival/loss, tanaman per lubang, rentang pH/EC/PPM/suhu, status verifikasi dan aktif/arsip. |
| Manajemen Pengguna | Akun, peran, hak akses, pengelolaan pengguna aktif/nonaktif; perubahan akses terbatas pada pengguna berwenang. |
| Content / Website Manager | **8 tab:** Katalog (produk & program), Pratinjau, Media, Konten (video & caption), Teks, Pengaturan (visual/identitas/navigasi, artikel, galeri, FAQ), Penempatan (lokasi konten dan visibilitas galeri), Riwayat (Owner). Draf, foto yang dapat diganti, varian, harga, ketersediaan, perbandingan dan publikasi. Owner & Manajer Operasional bisa mengedit draf; hanya Owner menerbitkan, termasuk penarikan konten. |
| Pengaturan Sistem | Profil, akses & versi, status Supabase, opsi dropdown dinamis, pengaturan grade panen, master paket pelatihan, pengaturan pembaruan aplikasi dan instalasi. |
| Instal Aplikasi | Instal PWA ke layar utama HP/desktop, panduan pemasangan tanpa toko aplikasi. |

## Fungsi global di luar sidebar
- Login, keamanan akun/ubah kata sandi dan keluar akun.
- Pemberitahuan: Masuk, Belum Dibaca, Terkirim, Terjadwal; pengiriman arahan/pengingat sesuai izin.
- Tambah cepat: Catat Monitoring, Tambah Penanaman, Catat Panen, Laporkan Temuan, Catat Pengeluaran.
- Agenda di Dashboard; navigasi kalender lama diarahkan ke bagian Agenda. Agenda internal bukan jadwal publik.
- Tema, navigasi responsif, indikator koneksi/sinkronisasi, versi dan pembaruan PWA.
- Hak akses per modul: peran yang didefinisikan di kode meliputi Pemilik, Manajer Operasional, Operator Kebun, Keuangan, Pemasaran. Konfigurasi dan jumlah akun aktif dapat berbeda.

## Hubungan lintas modul
1. Persemaian → Penanaman → Estimasi → Realisasi → Sortasi & Pengemasan → Persediaan.
2. Pemasok & Pembelian → Persediaan; pembayaran aktual → Arus Kas.
3. Pelanggan & Tarif → Penjualan → Faktur/Piutang → Pembayaran → Arus Kas.
4. Paket Pelatihan → Booking → Agenda internal + Faktur/Piutang → Pembayaran; kegiatan terlaksana → rekap Bisdev. Penjualan sayur latihan memengaruhi estimasi dan kas melalui alur tercatat.
5. Monitoring & Temuan → Tugas Tim, peta, dashboard dan laporan.
6. Website Manager → Draf Supabase → Pratinjau → Publikasi oleh Owner → Living Experience. Tidak membuka kas, akun atau agenda internal.

## Status penting
- Netlify: deployment Batch 35 berstatus current/ready pada saat pemeriksaan; laporan rilis menyatakan Supabase Edge v18 aktif, 217/217 tes otomatis lulus, TypeScript/lint/build lulus. Saya tidak melakukan ulang transaksi atau audit UI dengan akun produksi.
- Penghapusan bukan satu jenis: catatan bebas dapat dihapus bila aman; master dapat diarsipkan; pesanan/tugas bisa dibatalkan; transaksi yang sudah dibukukan harus dibalik; data hasil hitung dan audit tetap terlindungi.
- Edit sel dan aksi per baris sudah hadir di banyak modul, tetapi pemerataan setiap kolom serta semua uji perangkat belum terbukti.
- **Belum selesai:** Invoice Builder fleksibel berdasarkan template internal (baris/kolom fleksibel dan merge, PDF A4 adaptif, ekspor DOCX), meski faktur dan PDF dasar tersedia; pengembangan website publik sedang ditahan. Jangan menganggap publikasi konten aktual dan kalender promosi telah lolos uji hanya dari status deploy.

**Sumber:** checkpoint kode v2.2.5 Batch 35 (AppLayout, AppRouter dan komponen fitur), laporan QA Batch 27–35, handoff CMS Batch 25. Tidak ada perubahan kode aplikasi atau database saat penyusunan inventaris.

