# PagiFarm • 21 Desember 2026 • Batch 19–25

## Rilis produksi

| Komponen | Versi dan bukti |
|---|---|
| [OS](https://pagifarm-os.netlify.app/website) | v2.2.0, commit 46ce282, PWA 0ea42fb33575a479a852, minimum 2.1.4, deploy 6b286650caaac50038d8e467 |
| [Website](https://pagifarm-living-experience.netlify.app/belanja) | commit 148d17a, deploy 6b2866409d23f28a3c825141 |
| Supabase fecttvtxbvdzgwmdwrbk | pagifarm-api v13 ACTIVE, autentikasi internal tetap sama. Tidak ada migrasi tabel, perubahan akun atau impor data. |
| CMS | Pembacaan sebelum rilis menunjukkan revisi 56 dan nol publikasi. Tidak ada tindakan terbit atas nama Owner. Foto katalog pada JPG berasal dari simulasi publikasi lokal. |

## Cakupan dan batas

| Batch | Kode yang diunggah | Batas yang perlu diketahui |
|---|---|---|
| 19 | Ringkasan tambah, ubah, tarik terhadap revisi publik. Konfirmasi Owner. Keranjang mengikuti perubahan unit, produk habis dan penarikan. | Perbandingan adalah proyeksi di aplikasi. Siklus publikasi dan penarikan produksi belum diuji. Penarikan konten CMS memerlukan penerbitan ulang. |
| 20 | Tab Media merangkum pemakaian gambar di draf, pilih ulang foto katalog, teks alternatif, urutan, ganti gambar, kunci selama unggah dan coba kembali. | Belum ada pengelolaan berkas tanpa referensi, hapus fisik atau indikator persentase. Muat ulang untuk memperbarui tautan privat. Foto statis lama tetap terpisah. LCP belum diukur. |
| 21 | Satu kemasan per item. Kode kelompok menautkan varian. Harga dan ketersediaan punya masa berlaku terpisah. Keranjang menghitung estimasi dan mengecek revisi sebelum menyalin. | Status stok merupakan konfirmasi manual, jumlah gudang tidak dibuka. Pemesanan menggunakan pesan yang disalin ke WhatsApp dan dikonfirmasi tim. |
| 22 | Satuan biaya, tanggal, tenggat, sisa kursi, penutupan jadwal, batas peserta dan estimasi. | Pertanyaan jadwal tidak mengunci kursi atau memproses pembayaran. |
| 23 | Pengaturan menu utama dan submenu, artikel, galeri, FAQ, penempatan per halaman, metadata produk. Video dan hero mengikuti pengaturan sebelumnya. | Menu kustom mengganti menu utama bawaan. Tautan bawah dan footer terpisah. Blok tampil setelah isi halaman. Penarikan per blok melalui pengeluaran dari draf pengaturan. Belum ada arsip independen per blok. SEO masih noindex sesuai konfigurasi lama. |
| 24 | Header halaman, tab satu baris, kepala tabel dalam wadah gulir, fokus keyboard dan penyesuaian layar pendek. | Belum ada audit visual manual, zoom atau pengujian seluruh tabel di perangkat pengguna. |
| 25 | Build kedua proyek, lint OS, tes unit, uji SQL terisolasi, rilis, pratinjau lokal, checkpoint. | Audit penerimaan lengkap dilewati sesuai arahan. ERP lintas peran, impor, offline, konflik antargawai, PWA lunak dan wajib di dua perangkat serta siklus terbit produksi belum dibuktikan. |

## Bukti dan langkah berikutnya

Lihat batch25_qa untuk log build, 198 tes OS lulus, 25 tes website lulus dan 1 tes staging dilewati. SQL lokal menguji konflik revisi, larangan Manajer menerbitkan, harga, akses anonim dan penarikan. Penyimpanan media diuji dengan simulasi. Peringatan build mencakup ukuran bundel Three.js dan anotasi Rollup. Status Netlify ada di deploy.json. Tidak ada klaim kelulusan audit penerimaan.

1. Buka ulang OS di kedua perangkat. Pastikan versi 2.2.0 aktif dan akun lama bisa digunakan. Lihat Website Manager → Katalog, Media, Pengaturan dan Pratinjau.
2. Cek hak gambar, SKU, satuan, harga dan batas ketersediaan. Periksa seluruh teks dan pengaturan yang akan ikut tampil. Owner dapat menerbitkan setelah memeriksa ringkasan.
3. Bandingkan daftar, detail dan keranjang tanpa login. Uji penarikan di isolasi dahulu. Jika produk ditarik, pastikan tautan langsung, keranjang dan pratinjau pesan ikut berubah.

Gunakan kedua folder kode di sini sebagai titik lanjut. Jangan jalankan ulang skrip seed atau migrasi lama. Dokumen planning bersifat historis. Jalankan sha256sum -c SHA256SUMS.txt --quiet dari akar ekstraksi untuk memeriksa isi.
