# Panduan Pengguna — PagiFarm OS

Selamat datang di **PagiFarm OS**, aplikasi manajemen operasional kebun hidroponik terintegrasi.

## 1. Mode Demo & Pergantian Peran
Saat dijalankan tanpa koneksi database produksi, bagian atas layar menampilkan bilah **"Mode Demo — Data Simulasi"**. Anda dapat mengganti tampilan peran (Pemilik, Manajer, Operator, Keuangan, Pemasaran) dari menu tersebut untuk mencoba batasan hak akses.

## 2. Melihat Peta Kebun
Buka menu **Peta Kebun** untuk melihat status seluruh meja tanam (Zona A sampai F). Klik meja untuk melihat kapasitas, siklus tanam aktif, hasil monitoring terakhir, dan tombol aksi cepat. Gunakan tombol **Daftar** jika lebih nyaman melihat format tabel di ponsel.

## 3. Mencatat Penanaman
1. Buka **Produksi → Penanaman** lalu tekan **Tambah Penanaman**.
2. Pilih komoditas, area tanam, tanggal semai/pindah tanam, jumlah lubang terisi, dan penanggung jawab.
3. Sistem memvalidasi sisa kapasitas lubang dan langsung menghitung tanggal serta bobot estimasi panen secara otomatis.

## 4. Monitoring Harian (Shift Pagi & Sore)
1. Buka **Operasional → Monitoring Kebun** (atau tekan tombol **+** di navigasi bawah ponsel).
2. Isi pH, PPM, EC, suhu air, kondisi pompa, dan kondisi tanaman.
3. Sistem mencegah duplikasi catatan utama untuk area, tanggal, dan shift yang sama.

## 5. Mencatat Realisasi Panen
1. Buka **Produksi → Realisasi Panen → Catat Panen**.
2. Masukkan berat bruto, layak jual, reject, dan susut dalam satuan gram. Pastikan `Bruto = Layak Jual + Reject + Susut`.
3. Centang *Tutup siklus tanam ini* hanya bila panen sudah selesai seluruhnya.

## 6. Melaporkan Temuan & Masalah
Buka **Operasional → Temuan & Masalah → Laporkan Temuan**. Setiap perubahan status tercatat permanen pada riwayat temuan.

## 7. Penjualan, Piutang & Keuangan
- Buat pesanan di **Komersial → Penjualan**. Faktur piutang otomatis diterbitkan, namun kas **belum bertambah** sebelum pembayaran dicatat.
- Catat pembayaran sebagian atau lunas di **Komersial → Piutang**.
- Pembatalan transaksi kas yang sudah disetujui dilakukan melalui tombol **Pembalikan (Reversal)** di **Keuangan → Arus Kas**.

## 8. Mengunduh Laporan
Buka **Analisis → Laporan** untuk mengunduh laporan Panen, Monitoring, Persediaan, dan Arus Kas dalam format **Excel (.xlsx)**, **PDF (A4)**, atau **CSV**.

## 9. Memasang Aplikasi di HP (PWA)
- **Android Chrome**: Menu `⋮` → *Instal aplikasi* / *Tambahkan ke layar utama*.
- **iPhone Safari**: Ikon *Bagikan (Share)* → *Tambahkan ke Layar Utama*.
