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

## 23 Desember 2026 | batch 1-4 (commit 6517741)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo, build:edge | LULUS |
| Unit/regresi | LULUS, 250 tes |
| Bundle Edge | BERUBAH di batch 4, belum di-deploy |
| Demo lokal, Owner, desktop gelap: tabel, rekap monitoring, form rekening, menu WhatsApp | LULUS (tampilan; form rekening belum disimpan dan tautan WhatsApp belum dibuka lewat layar) |
| Build produksi batch 2-4, mode cloud, peran selain Owner, tema terang, HP fisik, cetak kertas | BELUM DIUJI |
| Isian rupiah 30.000 dan Esc di pop-up (demo lokal, diketik langsung) | LULUS |
| 2.2.7 di produksi: versi, rute, rekening, database tujuan | LULUS (tanpa login) |

## 23 Desember 2026 | semua tabel seperti Excel dan pesan hapus
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo, unit/regresi | LULUS, 278 tes |
| Klik dua kali setiap kolom di 18 halaman (`all_tables.test.tsx`) | LULUS |
| Chrome 1366 px dan 390 px, 26 halaman: tombol keluar layar, geser samping, menu tabel terpotong | LULUS; bukti skrip menangkap kerusakan juga diuji |
| Chrome 1366 px, Pelanggan: seret blok, edit di sel, Enter turun, klik kanan, lebar kolom | LULUS |
| Panjang halaman di HP (Beranda, Monitoring) | LULUS setelah diperbaiki |
| Panjang Beranda di laptop | SEDIKIT di atas batas 5 layar |
| iPhone fisik, mode cloud setelah login, peran selain Owner | BELUM DIUJI |

## 24 Desember 2026 | langkah 1.1 cadangan
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo, unit/regresi | LULUS, 281 tes |
| SQL di Postgres sementara: salin, rusak lalu pulihkan utuh, tolak salinan rusak, masa simpan, hak akses | LULUS (data sintetis) |
| pg_cron, database asli, kartu dalam mode cloud sungguhan | BELUM DIUJI, menunggu izin |

## 24 Desember 2026 | cadangan aktif dan pilihan tanggal
| Pemeriksaan | Hasil |
|---|---|
| Cadangan produksi: salinan pertama, jadwal, hak akses | LULUS (dibaca langsung dari database) |
| Produksi 2.2.11: versi, database tujuan, halaman masuk | LULUS (tanpa login) |
| typecheck, lint, build | LULUS |
| Unit/regresi | LULUS, 305 tes |
| Skrip kenyamanan 26 halaman, laptop dan HP | LULUS; Dashboard laptop 5,2 layar (batas skrip 5) |
| Jadwal cadangan berjalan sendiri pukul 02.00 WIB | BELUM TERBUKTI, periksa 25 Des |
| Aplikasi asli setelah login, HP fisik, peran selain Pemilik | BELUM DIUJI |

## 25 Desember 2026 | Beranda, pencarian, grafik, kalender (cabang claude/project-thread-ftginq)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo | LULUS |
| Unit/regresi | LULUS, 411 tes. Satu tes tabel Monitoring melewati batas 5 detik saat tiga kelompok tes dijalankan bersamaan, lulus saat diulang sendiri |
| Kenyamanan 26 halaman, laptop dan HP (demo) | LULUS |
| Browser demo, Owner: klik dua kali agenda, ubah batas aman, pencarian 16 jenis hasil sampai halaman tujuannya | LULUS |
| Hasil pencarian dan daftar pekerjaan untuk 5 peran hanya menuju halaman yang boleh dibuka | LULUS (unit) |
| Ubah agenda di mode server: urutan simpan lalu batal, dan saat jaringan putus | LULUS (tiruan server) |
| Produksi, server asli, HP fisik | BELUM DIUJI |

## 25 Desember 2026 | Semua pelajaran riset (cabang claude/project-thread-ftginq)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo | LULUS |
| Unit/regresi | LULUS, 420 tes |
| Kenyamanan 26 halaman, laptop dan HP (demo) | LULUS. Aturan untuk meja di denah diganti: tidak saling menutupi dan minimal 20 px, karena aturan 44 px membuat meja bertumpuk di HP |
| Browser mode server dengan server tiruan: masuk, sinyal mati, buka halaman kebun, catat monitoring tertunda | LULUS |
| Produksi, server asli, HP fisik | BELUM DIUJI |

## 25 Desember 2026 | Salinan data kebun di HP (cabang claude/project-thread-ftginq)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo dan build mode server | LULUS |
| Unit/regresi | LULUS, 424 tes. Satu tes tabel Monitoring melewati batas 5 detik saat semua pemeriksaan berjalan bersamaan, lulus saat berkasnya diulang sendiri |
| Isi salinan tanpa pelanggan, keuangan, invoice; akun lain, lewat 3 hari, ditolak server, keluar | LULUS (unit) |
| Browser mode server dengan server tiruan: buka dari awal tanpa internet dengan sesi kedaluwarsa, halaman meja, catat monitoring, terkirim saat internet kembali, server tak terjangkau, ditolak server | LULUS |
| Kenyamanan 26 halaman, laptop dan HP (demo) | LULUS |
| Produksi, server asli, HP fisik (Android dan iPhone) | BELUM DIUJI |

## 25 Desember 2026 | Lanjutan UI/UX di semua menu (cabang claude/project-thread-ftginq)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo dan build mode server (`VITE_SERVER_READY=21`) | LULUS |
| Unit/regresi | LULUS, 450 tes, 16 di antaranya baru |
| Kenyamanan 26 halaman, laptop dan HP (demo) | LULUS |
| Tangkapan layar 24 menu dan 12 formulir di ukuran HP (demo) | Dilihat, tidak ada yang terpotong |
| Browser mode server dengan server tiruan: masuk, tanpa internet, kirim catatan tertunda, ditolak server | LULUS |
| Produksi, server asli, HP fisik | BELUM DIUJI |

## 25 Desember 2026 | putaran ringkas UI/UX
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo, build mode server | LULUS |
| Unit/regresi | LULUS, 459 tes |
| qa:kenyamanan | LULUS, 26 halaman di laptop dan HP |
| Buka tanpa internet, server tiruan | LULUS |
| Panjang halaman HP (data contoh): Beranda 4304 ke 2681 px, Pengaturan 3923 ke 1025 px | Diukur |
| Server asli dengan akun asli, HP fisik | BELUM DIUJI |

## 25 Desember 2026 | slogan
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, 460 tes unit, build demo dan mode server | LULUS |
| Invoice PDF, invoice Word (dibuka di LibreOffice), surat jalan, halaman masuk lebar HP | Dilihat, rapi |
| Microsoft Word, cetak kertas | BELUM DIUJI |

## 25 Desember 2026 | warna merek
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, 460 tes unit (termasuk kontras WCAG AA terang dan gelap), build demo dan mode server | LULUS |
| qa:kenyamanan, buka tanpa internet (server tiruan) | LULUS |
| Beranda, denah, penjualan, halaman masuk, invoice PDF dan Word, surat jalan | Dilihat |
| HP fisik, server asli dengan akun asli, cetak kertas | BELUM DIUJI |

## 25 Desember 2026 | temuan audit APP-001 sampai APP-025 (cabang claude/project-thread-xfn5k8)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build | LULUS |
| Unit/regresi | LULUS, 475 tes di 80 file (`tests/unit/temuan_audit.test.tsx` baru) |
| Tampilan 1280 x 800, data contoh, Pemilik | Dilihat di Monitoring, Penanaman, Realisasi Panen, Persediaan, Arus Kas, Persemaian, Komoditas. Beberapa tabel lebar (Penanaman, Penjualan) masih bisa digeser untuk kolom terakhir |
| Bundle Edge, database, produksi | Tidak diubah |
| Mode cloud setelah login, HP fisik | BELUM DIUJI |

## 28 Desember 2026 | sayur kiriman pemasok (2.4.0)
| Pemeriksaan | Hasil |
|---|---|
| typecheck, lint, build demo, audit dependensi | LULUS |
| Unit/regresi | LULUS, 483 tes di 81 file |
| Server terisolasi (`commerce-edge-isolated.mjs`) | LULUS, termasuk penolakan akses, kirim ulang, dan batas kemas |
| Demo di browser, laptop dan lebar 390 px: terima dari pemasok sampai dikemas | LULUS |
| Server asli `pagifarm-api` versi 23 | TERPASANG 28 Des 22.26 WIB; menyala, OPTIONS 204, tidak ada galat di log. Data tetap versi 143 |
| Tayangan 2.4.0 (deploy 6b327fedf6976ad9a976176d) | LULUS: rute 200, `release.json` 2.4.0, database asli, tombol Terima dari Pemasok ada |
| Terima dari Pemasok dengan akun asli di server asli | BELUM dicoba; belum ada permintaan data ke versi 23 saat dicatat |
