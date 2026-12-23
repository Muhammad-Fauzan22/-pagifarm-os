# PagiFarm OS • Rencana operasional dan QA
21 Desember 2026 · 13 lampiran, termasuk dua tampilan panen yang sama. Basis produksi v2.2.0, commit 46ce282. Pekerjaan website Batch 26 tetap di cabang terpisah dan ditunda.

## 27 · Persemaian → Penanaman
- Tanggal semai wajib dipilih. Edit tanggal, komoditas, meja, baki, lot, PIC dan catatan. Kode tetap sebagai identitas. Estimasi pindah dihitung ulang jika tersedia parameter terverifikasi.
- Pilih asal semai sebelum komoditas. Tampilkan kode, komoditas, meja, tanggal dan ketersediaan. Catatan B7 berisi 24 baki belum memberi tahu jumlah bibit. Jangan mengonversi baki ke populasi. Untuk batch tertaut, gunakan jumlah aktual yang dipindah. Penghitungan kumulatif opsional dipindah ke Penanaman.
- Edit asal, komoditas dan tanggal sesuai batch, meja, lubang, tanggal pindah, populasi, PIC dan catatan. Lepas tautan untuk memilih komoditas dan tanggal secara manual. Kolom Aksi di kanan berisi Edit dan ikon hapus, dengan alasan dan konfirmasi. Batasi menurut hak akses. Lindungi batch terpakai, siklus lanjutan dan perubahan bersamaan.
- Uji penerimaan di perangkat dengan catatan yang memang akan digunakan. Buka Tambah Semai, pastikan tanggal kosong. Pilih asal di Tambah Penanaman, cocokkan komoditas dan tanggal. Periksa jumlah dan kapasitas setelah memuat ulang. Jangan menghapus catatan nyata untuk pengujian.

## 28 · Panen dan buku arus kas
Gunakan kg hingga tiga desimal pada input, stok tujuan dan laporan. Simpan konversi tepat sekali pada batas persediaan sesuai satuan barang. Uji contoh gambar 20 kg A + 1 kg B + 1 kg rompesan menghasilkan 22 kg bruto dan 21 kg layak jual. Sediakan edit detail dan pembatalan dari Aksi. Untuk posting stok, hitung selisih, simpan koreksi dengan alasan dan tolak saldo negatif. Hilangkan tautan RAB 12 A Frame dari buku arus kas tanpa menghapus dokumen.

## 29 · Pelanggan dan pesanan
Pindahkan Edit dan Hapus ke ujung tabel. Simpan satuan pack/kg, gram per pack dan harga per satuan per pelanggan, dengan pengecualian per komoditas. Saat pelanggan berubah, bersihkan nilai pelanggan sebelumnya dan isi ulang setiap baris. Konfirmasi sebelum menimpa harga manual. Harga pesanan terdahulu tetap utuh. Edit pesanan dan batalkan lewat koreksi bila sudah terkirim. Arsipkan pelanggan yang masih dirujuk. Uji 83 pack × 250 g = 20,75 kg. Jangan mengambil tarif master dari tangkapan layar.

## 30 · Invoice dan piutang
Pilih satu atau beberapa kode pesanan pelanggan yang sama, pratinjau, beri nomor unik, cetak PDF dan hubungkan ke satu tagihan. Cegah penagihan ganda termasuk pesanan dengan invoice otomatis lama. Di Piutang → Catat Pembayaran, hilangkan pilihan Akun Kas Tujuan setelah tersedia pemetaan metode ke akun aktif. Jika belum diatur, arahkan ke Pengaturan agar uang tidak masuk akun sembarang. Uji pembayaran sebagian Rp300.000 atas Rp373.500 menyisakan Rp73.500, termasuk kirim ulang.

## 31 · Pelatihan & Bisdev
Di Pengaturan tambahkan Master Pelatihan untuk paket, harga, satuan tarif, fasilitas dan status aktif. Simpan rincian harga pada pemesanan. Bagian Mendatang mencatat instansi, tanggal booking, tanggal kegiatan, peserta, pendamping, nilai, DP wajib, DP diterima dan tenggat. Daftar centang mencakup dasar hidroponik, bisnis hidroponik, praktik langsung, snack, makan siang, minum, sayur, kit hidroponik dan angkot/odong-odong. Masukkan pilihan ke invoice. Satu booking terhubung ke Agenda internal dan Penagihan, termasuk penjadwalan ulang dan pembatalan. Bagian Terlaksana mempertahankan biaya, fee, pemasaran, laba, bagi hasil dan dokumentasi lama. Hindari menghitung DP atau riwayat sebagai pendapatan kedua.

## 32 · Sayur saat pelatihan
Pilih meja dan siklus aktif, isi jumlah pack 250 g serta harga per pack. Kurangi sisa estimasi neto dan tambah pemasukan pelatihan hari itu satu kali. Pertahankan estimasi awal. Hindari pengurangan ulang saat panen akhir. Edit dan batal harus membalik kedua sisi. Uji empat pack mengurangi 1 kg, termasuk jika estimasi belum tersedia.

## 33 · Monitoring kebun dan laporan cetak
Filter meja, rentang tanggal dan siklus. Pisahkan siklus pada meja yang sama. Tandai catatan tanpa siklus jelas. Jumlahkan nutrisi, pH Up, pH Down masing-masing dalam mL dan laporkan data yang kosong. Tampilkan grafik pH dan PPM awal/akhir terpisah. Hitung perubahan selama tindakan dan perubahan dari akhir pengamatan sebelumnya ke awal berikutnya per jam bila cap waktu sah. Jangan mengira jam dari shift atau menyamakan EC dan PPM. Tampilkan indikasi hujan/pengenceran, penguapan, penyerapan, perubahan air, pompa dan faktor lingkungan sebagai hipotesis dengan catatan pendukung. PDF dan ekspor mengikuti filter dan satuan layar.

## 34 · Seluruh tabel input
Gunakan pola Aksi kanan yang sama untuk tabel lain. Pertahankan klik ganda, Enter, Escape dan kontrol sentuh. Bedakan hapus draf, arsip master dan pembalikan transaksi. Lindungi nilai hitung dan log. Uji Owner, Manajer, Operator dan tanpa login, layar HP/tablet, keyboard, koneksi terputus, dua perangkat dan PWA.

## Bukti eksekusi Batch 27

- Commit 4617dc6 cabang os27. Versi 2.2.1, minimum 2.1.4, pembaruan opsional. Revisi cache PWA a009ab72ca37f120b98f.
- Lulus pemeriksaan TypeScript, ESLint, build Edge dan build produksi. Peringatan Rollup tentang anotasi pustaka Zod dicatat di log.
- 200 tes pada 41 berkas lulus. Satu tes tambahan antarmuka lulus terpisah di lingkungan simulasi. Cakupan baru meliputi tanggal kosong, penggantian tanggal dan komoditas, akses tidak aktif, konflik versi, pemilihan tanpa sensus, pengiriman ulang, perpindahan antar meja, kegagalan kapasitas tanpa perubahan sebagian, perlindungan parameter estimasi, pelepasan bibit dan penghapusan.
- Supabase pagifarm-api v14 ACTIVE. Berkas yang dibaca kembali sama persis dengan hasil build. Tetap memakai validasi sesi di fungsi. Tidak ada migrasi atau input produksi untuk QA.
- Batas pengujian meliputi login per peran pada perangkat nyata, perubahan dan muat ulang data produksi serta pemasangan pembaruan di dua perangkat. Semuanya belum diuji langsung. Data lama sebelum format V2 tetap memakai editor terbatas. Koreksi penuh hanya untuk siklus awal yang belum diproses lanjut. Jumlah belum diukur tidak dianggap nol.
- Tahap selanjutnya adalah Batch 28. Gunakan kode OS ini sebagai basis. Pisahkan perubahan website yang ditahan. Sertakan revisi OS ini sebelum melanjutkan cabang website lama.
- Netlify produksi pagifarm-os berstatus ready dan terbit 21 Desember 2026 pukul 14.03 WIB. ID deploy 6b28cf17a852db1a03fb1549.
