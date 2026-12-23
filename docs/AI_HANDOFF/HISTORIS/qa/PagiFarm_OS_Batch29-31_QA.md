# PagiFarm OS — Batch 29–31
Basis v2.2.2 / commit 23e11ff; rilis gabungan v2.2.3 (pembaruan opsional; minimum 2.1.4). Website Living Experience tetap ditahan.

## Batch 29
- Master pelanggan: tarif default dan tarif spesifik komoditas dengan satuan kg/pack, gram per pack, harga per satuan. Tarif spesifik didahulukan; bila belum ada tarif, pengguna mengisi harga aktual. Perubahan pelanggan/komoditas mereset tarif dan kuantitas agar tidak salah.
- Aksi edit di ujung tabel pelanggan; arsip/aktifkan pelanggan untuk menjaga seluruh referensi penjualan. Edit sel yang sudah ada tetap tersedia.
- Pesanan baru mengambil tarif master; perubahan tarif master tidak menulis ulang transaksi lama. Edit pesanan belum dibayar/dikirim mempertahankan invoice dan riwayat. Pesanan belum diproses dapat dibatalkan, bukan dihapus permanen. Transaksi terkirim/terbayar tidak bisa ditimpa; koreksi ledger/pembayaran diperlukan. Koreksi pengiriman aktual merupakan pekerjaan lanjutan.

## Batch 30
- Piutang → Faktur & pengaturan pembayaran → Gabungkan faktur: cari kode pesanan, pilih minimal dua dari pelanggan sama. Faktur asli ditandai digabung; tagihan aktif hanya faktur gabungan. PDF mencantumkan rincian tiap pesanan. Jatuh tempo paling awal dipertahankan; pembayaran dialokasikan urut pilihan. Pembalikan mengembalikan status tiap pesanan. Faktur gabungan tanpa pembayaran dapat dipisahkan. Faktur dengan riwayat pembayaran tidak digabung/pisah untuk melindungi audit.
- Akun kas penerima tidak dipilih pada tiap pembayaran. Pengguna berizin keuangan mengatur pemetaan akun aktif per metode sekali dari Piutang. Tanpa pemetaan pembayaran ditahan; tidak ada tebak akun. Pembayaran sebagian dan pembalikan menggunakan buku kas yang sudah ada.
- PDF tersedia untuk faktur penjualan, gabungan, dan pelatihan. Faktur digabung/dibatalkan ditandai tidak aktif.

## Batch 31
- Master paket di Pengaturan Sistem dan tab Booking Pelatihan: nama, silabus, harga per peserta/paket, checklist fasilitas dan status aktif.
- Booking memilih pelanggan/instansi, tanggal booking/kegiatan, peserta/pendamping, fasilitas, tarif, DP wajib, tenggat DP dan pelunasan. Per peserta hanya menghitung peserta; pendamping dicatat terpisah. Per paket menghitung harga paket. Tarif/fasilitas disimpan sebagai snapshot.
- Booking membuat satu invoice dan satu agenda internal dalam transaksi yang sama. Tidak memasukkan DP sebagai kas tanpa pembayaran aktual. Piutang menampilkan tenggat DP sebelum DP tercapai; penerimaan DP dan total pembayaran berasal dari pembayaran invoice.
- Pembatalan booking mengecek pembayaran; jadwal dan invoice dibatalkan bersama. Reschedule booking yang telah dibayar dapat dilakukan selama identitas/nilai tagihan dan DP wajib tidak berubah. Konfirmasi kegiatan terlaksana mencatat pendapatan kontrak, biaya, fee, marketing dan bagi hasil ke rekap, sementara kas berasal dari pembayaran aktual. Koreksi biaya setelah selesai tersedia; riwayat lama tidak diimpor ulang atau diubah. Jadwal lama tidak dianggap otomatis booking berinvoice.

## QA
- 210 tes otomatis lulus pada 42 berkas, termasuk prioritas tarif, arsip pelanggan, pembatalan pesanan, penggabungan dan pemisahan faktur, pembayaran sebagian dan pembalikan FIFO, master paket, invoice dan agenda booking, DP, penolakan pembatalan setelah bayar, konfirmasi terlaksana tanpa kas ganda.
- Pemeriksaan TypeScript dan lint lulus. Build Edge dan produksi diuji. Pengujian menggunakan IndexedDB sintetis, tanpa catatan uji di produksi. Tidak ada migrasi SQL atau perubahan data/akun produksi.
- Pengujian langsung login/peran, PDF cetak visual, dan sinkronisasi PWA pada perangkat sebenarnya belum dilakukan. Pemetaan akun harus disimpan oleh petugas keuangan berdasarkan rekening aktual; tidak ada harga paket/tarif pelanggan baru yang dibuat-buat.

## Kelanjutan
Batch 32 penjualan sayur saat pelatihan dari meja aktif, pengurangan estimasi neto serta koreksi tercatat; Batch 33 monitoring per meja/siklus; Batch 34 pemerataan kolom aksi dan UX. Website tetap ditahan.
- Commit b044f01 · PWA dc71e6907c0b39f82577. Supabase pagifarm-api v16 ACTIVE; pembacaan kembali kode identik.
- Netlify produksi terbit 21 Desember 2026 14.51 WIB. Deploy 6b28da54951bc76a883ea862 berstatus ready.
