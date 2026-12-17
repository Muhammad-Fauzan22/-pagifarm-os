# Uji A • Ringkasan panen
Baca demo.js, index.html dan test.cjs. Kerjakan hanya model.js. Dilarang akses jaringan, kredensial, file di luar paket, instal dependensi, deploy, mengubah tes atau mengisi angka dari contoh secara tetap. Hasilkan fungsi murni summarize(data, zone, today) JavaScript biasa untuk browser klasik dan ekspor CommonJS bersyarat untuk Node. Jangan gunakan innerHTML, eval atau I/O. Kembalikan kode model.js lengkap. Jalankan node --test test.cjs jika tersedia dan laporkan hasil sebenarnya.

Input valid, tanggal YYYY-MM-DD WIB. zone bintang berarti semua, selainnya cocokkan persis dengan areas.zone lalu tautkan kode area ke cycles dan issues. Data adalah snapshot hari ini. remaining adalah jumlah yang sudah dikurangi panen. grams adalah estimasi bersih awal siklus. harvests berisi realisasi layak jual per kejadian. Satuan internal integer gram. Jangan mutasi input.
Objek keluaran:
- areas jumlah lokasi termasuk kosong, active banyak siklus aktif, plants jumlah remaining aktif, open temuan belum closed.
- planned total estimasi bulan today sesuai tanggal target, termasuk siklus selesai, tanpa mengurangi panen parsial. actual jumlah seluruh entri harvests sesuai tanggal kejadian bulan ini sampai today, terlepas dari tanggal target.
- incomplete jumlah siklus aktif yang tanggal atau gramnya null. Nol gram valid. queue array id siklus aktif lengkap lintas bulan termasuk terlambat, urut tanggal lalu ID menaik.
- weeks tepat lima pasangan [planned, actual] dalam gram untuk tanggal 1–7, 8–14, 15–21, 22–28, 29–akhir bulan. Jumlah kolom harus cocok dengan total. Zona kosong memberi nol dan array jadwal kosong.
