# PagiFarm OS • Keputusan teknis 01 • 17 Desember 2026
Status: spesifikasi dan eksperimen lokal. Root pilot/ berdiri sendiri tanpa koneksi database. Buka pilot/index.html. Data bertanggal tetap agar perbandingan bisa diulang. Model produksi akan memakai adapter terpisah, React/TypeScript dan Supabase, lalu PWA di Netlify. Referensi schema awal tersimpan di docs/schema-initial.sql. Jangan jalankan ulang terhadap basis data aktif.

## Alur kerja dan relasi
```mermaid
erDiagram
  staff_profiles ||--o{ planting_cycles : mencatat
  growing_areas ||--o{ planting_cycles : menampung
  crop_varieties ||--o{ planting_cycles : parameter
  planting_cycles ||--o{ harvest_records : dipanen
  growing_areas ||--o{ monitoring_logs : diperiksa
  growing_areas ||--o{ incidents : lokasi
  incidents ||--o{ incident_history : riwayat
  staff_profiles ||--o{ cash_transactions : membukukan
```
1. Owner mengaktifkan pegawai. Manajer memverifikasi kode meja, kapasitas dan parameter varietas. Arsipkan data lama tanpa menghapus referensi.
2. Operator mencatat semai, bibit dan pindah tanam. Validasi benih ≥ bibit ≥ pindah ≥ 0, urutan tanggal, kapasitas dan keunikan batch. Kunci baris area saat memperbarui okupansi agar input serentak tidak melebihi kapasitas. Verifikasi jumlah tanaman per lubang sebelum menganggap populasi sama dengan okupansi.
3. Simpan parameter varietas di siklus saat dibuat. Target = tanggal acuan semai atau pindah + umur hari kalender. Gram bersih = bulatkan sekali (populasi pindah × survival_pct / 100 × gram per tanaman × (1 − loss_pct / 100)). Contoh uji 100 × 0,92 × 80 × 0,95 = 6992 g. Null berarti belum lengkap. Simpan revisi beserta alasan. Perubahan master hanya memengaruhi siklus baru.
4. Pagi dan sore per area, catat pH, PPM, EC, suhu air, kebersihan, kondisi tanaman dan pompa. Jangan konversi PPM menjadi EC tanpa faktor alat. Ambang per varietas dan fase perlu persetujuan. Temuan menyimpan risiko, PIC, tenggat, tindakan dan perubahan status. Foto hanya dalam penyimpanan privat dengan pemeriksaan akses.
5. Panen bertahap menggunakan ID siklus. Gross = layak jual + reject + susut. Batasi jumlah kumulatif tanaman dipanen terhadap populasi untuk tanaman sekali panen. Pisahkan kasus panen potong berulang. Sisa aktif harus memperhitungkan kematian terkonfirmasi. Jangan memakai survival prediksi sebagai jumlah fisik. Kunci siklus saat transaksi. Pencapaian = layak jual kumulatif / estimasi awal, reject = reject / gross. Penyebut nol ditampilkan sebagai tidak tersedia.
6. Laporan hari, Senin–Minggu, bulan dan 30 hari memakai WIB. Filter area, komoditas dan tanggal. Tren tanggal peristiwa berbeda dari evaluasi kohor siklus. Jangan bandingkan bulan berjalan dengan bulan penuh tanpa label. Ekspor hanya kolom yang diizinkan.

## Sumber yang perlu dikonfirmasi sebelum impor
- Legenda denah 53 kode A1–8, B1–11, C1–9, D1–9, E1–8, F1–8. Tampilan juga memuat B13–16, D5 dua kali, D8 tidak jelas dan B7/B8 sebagai semai. Cocokkan dengan angka 54 pada referensi. Jangan memberi ID otomatis berdasarkan gambar. Kapasitas belum pasti.
- Monitoring 36 entri tanpa tanggal kalender. Rekonsiliasi 135 kg sebagai angka kontrol sumber, jangan gandakan sebagai panen. Tahan impor sampai minggu dan pemetaan lokasi diketahui.
- Keuangan 94 baris Agustus dan rekap mingguan berpotensi tumpang tindih. Cocokkan tanggal, nilai, bukti dan pihak. Delapan baris piutang perlu verifikasi pelunasan. Gunakan tabel penampung dengan hash file, lembar dan nomor baris, tandai duplikat silang untuk review. Piutang belum menjadi kas.
- Durasi, berat, survival dan susut video hanya kandidat. Validasi basis umur, fase semai serta varietas sebelum digunakan.

## Kontrak akses yang dituju
| Peran | Baca | Perubahan |
|---|---|---|
|Owner|Seluruh data kebun|Akun, peran, master, koreksi dan pembatalan kas|
|Manajer|Operasional dan daftar petugas|Master, koreksi operasional, penugasan|
|Operator|Operasional|Input tanam, panen, inspeksi dan temuan|
|Marketing|Ringkasan ketersediaan|Pesanan pada fase berikutnya|
|Keuangan|Kas dan ringkasan penjualan|Input kas, rekonsiliasi kemudian|
Akun pertama dibuat melalui jalur admin terverifikasi. Matikan registrasi umum. Penambahan staf hanya server dengan verifikasi owner aktif, tanpa kunci layanan di browser. Matriks ini target, belum seluruhnya diterapkan. Uji akses langsung API sebagai anonim, pegawai nonaktif dan setiap peran. Tolak eskalasi mandiri. Catat perubahan data sensitif. Tambahkan peran delegasi hanya jika owner menyetujui.

## Antarmuka dan efisiensi
Dashboard → area → siklus → detail estimasi dan panen. Inspeksi → temuan → tindak lanjut. Laporan dan pengaturan terpisah. Navigasi samping di desktop, ringkas di ponsel. Latar #F7F9F6, teks #164B35, aksen #3D9B65, angka rata kanan pada tabel. Status berteks dan berwarna. Target sentuh 44 px. Batas mendekati panen sementara H−3, perlu konfirmasi.
Rencanakan satu RPC ringkasan agregat per filter dan tanggal, dijalankan dengan hak pemanggil dan RLS. Detail saat dibuka, paginasi, cache master per akun, invalidasi setelah tulis, bersihkan saat logout. Simpan draf lokal terpisah per akun, tandai belum sinkron. Kirim ulang dengan ID idempoten. Konflik versi meminta review. Jangan cache respons uang atau otorisasi di service worker. Tanpa polling tetap atau AI untuk hitungan.

## Tahapan berikut
02 UI produksi dan kontrak data. 03 Auth, RLS dan kontrol transaksi. 04 Peta dan siklus. 05 Inspeksi dan panen. 06 Kas, stok dan penjualan. 07 Uji duplikasi, konflik, zona waktu, akses, pemulihan cadangan dan perangkat. 08 Preview, uji owner dan rilis. Belum ada migrasi lanjutan atau deployment pada batch ini.
