# PagiFarm OS — Batch 28
Basis Batch 27 v2.2.1 / 4617dc6. Rilis v2.2.2 / 23e11ff. Revisi PWA b963d6d5010961afeca1; pembaruan opsional (minimum 2.1.4).

## Perubahan
- Realisasi panen: semua nilai berat tampil dalam kg dengan presisi sampai tiga desimal; pilihan stok tujuan menampilkan nama dan saldo dalam kg, konversi otomatis ke unit gudang.
- Edit di kolom Aksi paling kanan membuka data grade A/B/Off Grade/Rompesan, tanggal, catatan, PIC (Owner/Manager dapat mengganti). Neraca massa dihitung ulang dari aturan grade yang tersimpan pada panen asal. Siklus/komoditas dan tujuan stok terkait dipertahankan. Edit berat bisa dilakukan walaupun siklus sudah selesai.
- Koreksi selisih berat layak jual dicatat sebagai STOCK_ADJUSTMENT dengan referensi panen, alasan, cap waktu dan aktor. Penerimaan asli tidak ditimpa. Koreksi nilai negatif yang menyebabkan stok negatif ditolak secara atomik. Revisi kedaluwarsa ditolak; transaksi terulang tidak menambah stok lagi. Catatan pengemasan melindungi perubahan berat layak jual/tanggal.
- Hapus memerlukan alasan. Untuk panen yang menutup siklus, perlu konfirmasi eksplisit bahwa siklus perlu dibuka sebagai Siap Panen. Pembatalan mengembalikan okupansi jika meja dan siklus masih konsisten serta membalik stok. Tolak jika ada siklus lanjutan, pengemasan, atau saldo tidak cukup. Audit menyimpan data lama, kode tidak digunakan ulang.
- RAB 12 A-Frame dihapus dari navigasi Buku Arus Kas. Data/dokumen sumber tidak dihapus.
- Format historis tanpa snapshot grade hanya tersedia editor metadata. Tidak ada konversi data historis atau perubahan unit SKU aktual. Koreksi tujuan stok yang sudah diposting dan rekonsiliasi pengemasan memerlukan alur terpisah.

## QA
- 205 tes pada 42 berkas lulus. Uji antarmuka khusus (2 tes, termasuk Batch 27) juga lulus.
- Fixture 22 kg bruto, 21 kg neto, 1 kg rompesan; koreksi A 20 kg menjadi 19,5 kg menghasilkan 20,5 kg neto dan penyesuaian OUT 0,5 kg atau 500 gram. Uji memakai database terisolasi.
- Uji penolakan akses akun tidak aktif, revisi basi, pembatalan stok negatif, percobaan ulang, penolakan pengemasan terkait, penolakan okupansi lanjutan, rollback siklus dan saldo serta pembukaan siklus eksplisit.
- Uji UI: pilihan stok kg (meski unit gudang gram), edit grade siklus tertutup, alasan wajib dan checkbox pembukaan siklus.
- TypeScript, lint, build Edge, build Netlify PWA lulus. Peringatan anotasi Rollup dari Zod tercatat di log.
- Supabase pagifarm-api v15 ACTIVE, pembacaan kembali file identik dengan build. Autentikasi getUser dipertahankan. Tidak ada SQL migrasi, perubahan akun atau CRUD catatan produksi untuk QA.
- Login dan sinkronisasi melalui perangkat asli belum diuji langsung. Status deploy tidak membuktikan alur data produksi sudah diuji.

## Kelanjutan
Batch 29 — pelanggan dan pesanan: tarif master per pelanggan dan komoditas (pack/kg, gram per pack, harga per satuan), prefill dan reset yang konsisten, tindakan edit/hapus pelanggan, edit pesanan sesuai status, proteksi transaksi historis. Batch 30 invoice gabungan dan piutang. Batch 31 pelatihan/agenda. Batch 32 penjualan saat pelatihan. Batch 33 monitoring. Batch 34 konsistensi tindakan tabel. Website tetap ditahan.
- Netlify produksi terbit 21 Desember 2026 pukul 14.14 WIB. Deploy 6b28d1c7ff57c1b9c13af402, status ready.
