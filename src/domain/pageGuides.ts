import type {PageGuideEntry} from './dynamicOptions';

/** Kunci lama dipertahankan karena panduan yang sudah diubah Owner tersimpan dengan nama itu. */
const KEYS:Record<string,string>={'/':'dashboard','/persemaian':'nursery','/penanaman':'planting','/realisasi-panen':'harvest','/monitoring':'monitoring','/persediaan':'inventory','/arus-kas':'finance','/pemasukan':'finance','/pengeluaran':'finance','/analisis-keuangan':'finance','/pengaturan':'settings','/pengaturan/instalasi':'instalasi'};
export function guideKeyFor(path:string):string{
 const clean=path.replace(/\/+$/,'')||'/';
 return KEYS[clean]??(clean.split('/')[1]||'dashboard');
}
const guide=(pageKey:string,title:string,summary:string,...fieldTips:string[]):[string,PageGuideEntry]=>[pageKey,{pageKey,title:'Panduan '+title,summary,fieldTips}];
const TABLE='Klik dua kali pada sel untuk mengubah isinya. Klik kanan pada baris, atau ketuk titik tiga di HP, untuk pilihan lain.';
export const DEFAULT_PAGE_GUIDES:Record<string,PageGuideEntry>=Object.fromEntries([
 guide('dashboard','Beranda','Mulai dari “Kerjakan sekarang”. Isinya pekerjaan hari ini, yang paling mendesak di atas.','Ketuk satu baris untuk langsung menuju tempat mengerjakannya.','Di Kalender Agenda, klik dua kali pada kotak tanggal untuk menulis agenda, misalnya “08.00 cek filter”.','Tekan Ctrl K, atau ketuk kaca pembesar, untuk mencari meja, pelanggan, pesanan, dan data lain.'),
 guide('nursery','Persemaian','Catat benih yang disemai dengan jumlah baki.','Isi jumlah bibit setelah dihitung, supaya bibit yang siap pindah tanam terlihat.',TABLE),
 guide('planting','Penanaman','Catat tanaman yang dipindah ke meja. Perkiraan tanggal panen dihitung dari umur panen sayurannya.','Data yang belum diketahui boleh dikosongkan, lalu dilengkapi nanti.',TABLE),
 guide('harvest','Realisasi Panen','Isi berat panen tiap grade dalam kilogram. Berat bruto dihitung otomatis.','Bruto adalah jumlah Grade A, Grade B, Off Grade, dan Rompesan.','Grade A: daun hijau, tidak kerdil, tidak bolting, bentuk normal, sekitar 80 g. Grade B: layak makan, bentuk agak abnormal atau daun agak kuning.','Rompesan adalah daun tua dan akar yang dipotong. Itu bukan barang rusak dan bukan kerugian.','Grade mana yang dihitung layak jual diatur di Pengaturan.'),
 guide('monitoring','Monitoring','Catat pH dan PPM tiap meja, pagi dan sore. Angka terakhir dan batas amannya tampil di formulir.','Tekan “Simpan, lanjut” untuk pindah ke meja berikutnya tanpa menutup formulir.','Kosongkan yang tidak diukur. Isi 0 hanya bila memang nol.','Contoh mengisi tandon 200 L dari kosong: dengan takaran umum 5 ml A dan 5 ml B per liter, pakai 1 liter A dan 1 liter B. Bila label pupuknya berbeda, ikuti label. Setelah diaduk, ukur PPM.','Di “Grafik per meja”, pita hijau adalah batas aman. Batasnya bisa diubah oleh pengelola komoditas.'),
 guide('inventory','Persediaan','Lihat stok barang, catat pemakaian, dan ajukan belanja.','Barang yang stoknya sama dengan atau di bawah batas minimum muncul di Beranda.',TABLE),
 guide('finance','Keuangan','Catatan uang masuk dan uang keluar.','Pembelian yang dibayar otomatis tercatat sebagai pengeluaran, jadi jangan dicatat dua kali.','Transaksi yang salah dibatalkan, bukan dihapus, supaya riwayatnya tetap ada.'),
 guide('settings','Pengaturan','Atur akun, cadangan data, dan pilihan yang muncul di formulir.','Perubahan pilihan langsung berlaku di halaman yang memakainya.'),
 guide('peta-kebun','Peta Kebun','Ketuk satu meja untuk melihat tanaman, monitoring, dan tugasnya.','Monitoring cepat bisa dicatat langsung dari meja yang dibuka.'),
 guide('meja','Meja','Halaman satu meja, sama dengan yang terbuka saat label QR dipindai.','Dari sini monitoring, panen, dan temuan bisa langsung dicatat untuk meja ini.'),
 guide('estimasi-panen','Estimasi Panen','Perkiraan berat dan tanggal panen dari tanaman yang sedang tumbuh.','Bila angkanya belum muncul, lengkapi data tanamannya di Penanaman.'),
 guide('pengemasan','Sortasi & Pengemasan','Kemas hasil panen atau kiriman pemasok menjadi pak siap kirim.','Sayur dari pemasok dicatat dulu lewat “Terima dari Pemasok”, lalu dikemas seperti biasa. Beratnya tidak dihitung sebagai hasil panen meja.','Sisa tiap panen dan kiriman dihitung otomatis dari yang sudah dikemas.',TABLE),
 guide('temuan','Temuan & Masalah','Catat masalah di kebun, siapa yang menangani, dan sampai mana penanganannya.','Pilih risiko Tinggi bila perlu ditangani segera. Temuan itu akan muncul paling atas di Beranda.'),
 guide('tugas','Tugas Tim','Daftar pekerjaan harian dan siapa yang mengerjakannya.','Centang bila sudah selesai. Tugas berulang membuat jadwal berikutnya sendiri.'),
 guide('pembelian','Pembelian','Catat belanja, barang yang diterima, pembayaran, dan pemasok.','Stok bertambah saat barang dicatat diterima, bukan saat pembelian dibuat.',TABLE),
 guide('penjualan','Penjualan','Catat pesanan pelanggan. Invoice dibuat bersama pesanannya.','Klik kanan pada pesanan, atau ketuk titik tiga di HP, untuk invoice dan surat jalan.','Stok baru berkurang saat pengiriman dicatat.'),
 guide('pelanggan','Pelanggan','Data pembeli, tempo pembayaran, dan harga khususnya.',TABLE),
 guide('piutang','Piutang','Tagihan yang belum lunas dan pembayaran yang sudah diterima.','Klik kanan pada tagihan, atau ketuk titik tiga di HP, untuk mencatat pembayaran atau mengirim invoice.'),
 guide('pelatihan','Pelatihan','Booking yang akan datang, invoicenya, dan pelatihan yang sudah terlaksana.','Booking yang dicatat otomatis muncul di Kalender Agenda.'),
 guide('laporan','Laporan','Ringkasan, grafik, dan laporan yang bisa diunduh.','Tiap grafik punya tanggal sendiri. Klik tanggalnya untuk mengganti periode.'),
 guide('impor','Impor Data','Masukkan banyak data sekaligus dari Excel atau CSV.','Periksa pratinjaunya dulu. Data baru tersimpan setelah Anda menyetujuinya.'),
 guide('riwayat-aktivitas','Riwayat Aktivitas','Siapa mengubah apa, dan kapan.','Pilih tanggal dulu bila daftarnya terlalu panjang.'),
 guide('area-tanam','Data Kebun','Daftar meja, kapasitas lubang, dan jenis instalasinya.','Klik kanan pada meja, atau ketuk titik tiga di HP, untuk mencetak label QR.',TABLE),
 guide('komoditas','Komoditas','Daftar sayuran, umur panen, bobot, serta batas aman pH dan PPM.','Batas aman dipakai di formulir monitoring, grafik, dan peringatan di Beranda.',TABLE),
 guide('pengguna','Pengguna','Akun tim, perannya, dan apa saja yang boleh dibuka.','Nonaktifkan akun orang yang sudah tidak bekerja, jangan dipakai bersama.'),
 guide('website','Website','Ubah isi website PagiFarm. Perubahan baru terlihat pengunjung setelah diterbitkan.'),
 guide('notifikasi','Pemberitahuan','Arahan dan pengingat untuk Anda.','Ketuk satu pemberitahuan untuk membuka halamannya.','Bagian “Perlu diperbarui” berisi data yang masih kosong, sementara, atau sudah lama tidak dicek.'),
 guide('catatan','Catatan','Tulis hal yang perlu diingat. Catatan hanya terlihat oleh Anda, kecuali dibagikan ke tim.','Daftar centang bisa langsung dicentang dari kartunya.','Di bagian Hari kerja, total tiap pekerja dihitung sendiri sesuai tanggal yang dipilih.'),
 guide('harga','Daftar Harga','Harga dicatat bersama tanggal mulai berlakunya, jadi harga lama tetap bisa dilihat.','Ganti “Harga pada tanggal” untuk melihat harga pada hari itu.','Harga paket pelatihan dan tarif pelanggan masuk riwayat sendiri saat diubah.'),
 guide('instalasi','Instal Aplikasi','Pasang PagiFarm OS di layar utama HP atau laptop supaya terbuka seperti aplikasi biasa.'),
]);
