# Ruang kerja PagiFarm OS

Buka **Catatan → Ruang kerja**. Menu Catatan tetap membuka papan lama. Di komputer tekan Ctrl + K atau ⌘ + K lalu ketik “Ruang kerja”, “Tampilan pekerjaan”, “Formulir kebun” atau “Rencana pekan ini”.

## Coba satu pekerjaan dari awal sampai selesai

1. Di Kotak masuk, tulis “Cek aliran air A1 /besok”. Periksa tenggat dan pilih Simpan. Catatan baru bersifat pribadi. Berbagi ke tim perlu dipilih sendiri.
2. Di Tampilan, buka Kalender lalu pilih tanggal besok. Pilih kartu untuk melihat rincian dan pilih Edit kartu. Tambahkan daftar centang atau tautan. Di Blok tulisan dan aturan, pilih penandaan selesai untuk penyimpanan kali ini bila diperlukan.
3. Di Rencana, lihat pekerjaan dengan tenggat pekan berjalan. Catatan tanpa tenggat ada di Kotak masuk. Jika besok sudah masuk pekan berikutnya, kartu belum masuk hitungan pekan ini.
4. Untuk pekerjaan yang harus ditugaskan dan diverifikasi, gunakan Tugas Tim. Hindari memasukkan pekerjaan yang sama dua kali karena catatan dan tugas dihitung terpisah.

## Konfigurasi menu dan sumber data

Berikut pemetaan yang dipakai untuk pemeliharaan. Implementasi ada di src/domain/workspace.ts dan src/features/notes. Konfigurasi ini mendokumentasikan modul, tanpa mengubah skema server.

```json
{
  "path": "/catatan?bagian=ruang",
  "permission": "dashboard.view",
  "timezone": "Asia/Jakarta",
  "sections": [
    {"title": "Pintasan", "sources": ["NAV_GROUPS"], "local": ["stars"]},
    {"title": "Kotak masuk", "sources": ["notes", "tasks", "notifications", "agendaEvents"], "commands": ["/hari-ini", "/besok", "/minggu-depan"]},
    {"title": "Tampilan", "menu": "lihat", "views": ["Papan", "Daftar", "Tabel", "Kalender", "Linimasa", "Ringkasan"]},
    {"title": "Detail", "editors": ["NotesPage", "TasksPage"]},
    {"title": "Formulir", "menu": "form", "fields": ["text", "number", "date"], "writes": ["notes"]},
    {"title": "Rencana", "menu": "rencana", "weekStart": "monday", "local": ["weeklyGoal"]}
  ]
}
```

| Sumber | Batas baca | Perubahan |
|---|---|---|
| settings.worktables.notes | Belum diarsipkan, pribadi milik pengguna atau dibagikan | saveWorkrow memeriksa revisi dan izin. Lampiran serta tenggat mengikuti format kartu sebelumnya. |
| tasks | Perlu tasks.view. Hanya yang ditugaskan ke akun atau yang boleh dikelola. Tugas dibatalkan dikecualikan. | Buka detail asli lewat ID. Menunggu verifikasi masuk kelompok Dikerjakan. |
| notifications | Hanya yang sudah terbit, dapat diterima akun dan belum dibaca | Buka Notifikasi untuk tindakan. |
| agendaEvents | Agenda manual yang aktif dan bukan agenda pribadi orang lain | Tautan ke tanggal agenda asli. |
| staff | Nama sesuai data akun yang tersedia | Tidak mengubah akun. |
| Preferensi perangkat | Nama menu favorit, bentuk tampilan terakhir, dan angka target per akun dan pekan | Tidak disinkronkan. Membersihkan penyimpanan situs dapat menghapus pilihan. |

## Aturan dan batas

- Jam mengikuti WIB. Tenggat dalam kalender memakai tanggal akhir. Linimasa menunjukkan hari dari tanggal pencatatan atau tanggal mulai tugas hingga tenggat. Kartu tanpa tenggat ditampilkan terpisah.
- Templat memudahkan pemeriksaan instalasi, persiapan panen, konsultasi dan serah terima. Kolom formulir disimpan sebagai teks di kartu, bukan kolom basis data yang bisa dijumlahkan. Menyalin templat dari Detail mengatur ulang centang dan tidak membawa lampiran, izin atau tenggat. Bersihkan informasi pribadi sebelum berbagi.
- Aturan formulir mengisi tenggat dan warna atau sematan saat pembuatan. Aturan selesai hanya berjalan bila dicentang saat menyimpan dan semua langkah berisi teks sudah selesai. Tidak ada proses otomatis di latar belakang.
- Target menghitung jumlah item selesai di antara semua item terlihat yang jatuh tempo pekan ini. Angka ini bukan ukuran kinerja individu atau waktu penyelesaian.
- Kolom catat cepat membaca perintah tanggal secara lokal. Tidak ada permintaan ke penyedia AI. Perintah /minggu-depan menambahkan tujuh hari. Formulir belum tersimpan bila pengguna meninggalkan halaman sebelum menekan Simpan.
- Hak akses, pengingat, pengulangan tugas, laporan dan riwayat tetap memakai modul asli. Tidak ada pengiriman pesan atau pencatatan stok, kas dan panen otomatis dari kartu.

## Pekerjaan harian · 29 Desember 2026

Menu lama tetap di tempat semula. Di bagian paling bawah menu komputer atau **Lainnya** pada HP, buka **Ruang kerja** untuk memilih bagian secara langsung. Akses mengikuti izin Catatan. Cara lama **Catatan → Ruang kerja** tetap tersedia.

| Bagian | Uji dengan data contoh | Batas |
|---|---|---|
| Pintasan | Buka Formulir dari bagian Ruang kerja di menu samping. Beri bintang pada menu yang sering dipakai. | Menu mengikuti izin pengguna saat ini. |
| Kotak masuk | Ketik “Cek pompa /jumat” di Catat cepat dan periksa tanggalnya. Nama hari menunjuk kemunculan berikutnya. Bisa juga /lusa. Coba Ctrl atau ⌘ + K dan cari “Pekerjaan besok”, “Pekerjaan terlambat”, “Catatan dengan lampiran”, “Pekerjaan saya pekan ini” atau “Catatan dengan langkah terbuka”. | Pencarian menggunakan perintah lokal, belum terhubung ke model AI. “Milik saya” mencakup catatan yang ditulis sendiri dan tugas yang diterima. |
| Tampilan | Di Tabel buka Filter dan urutan. Pilih Catatan, rentang tenggat, dan kolom Progres. Beri nama, simpan lalu pilih lagi sesudah memuat ulang. Gunakan Ringkasan untuk mengelompokkan hasil. | Maksimal 15 tampilan per akun di perangkat. Kata pencarian tidak ikut tersimpan. Nilai “Pekan ini” dihitung ulang saat dibuka. Filter lampiran dan langkah hanya membaca kartu Catatan. |
| Detail | Pilih beberapa pekerjaan dari Tampilan untuk membuat satu daftar tindak lanjut. Buka editor, perluas Blok tulisan dan aturan, pilih satu baris, naikkan atau turunkan. | Maksimal 20 judul dan tenggat. Draf pribadi harus ditinjau. Tidak ada perubahan pada sumber. Satu baris merupakan satu blok. |
| Formulir | Buat kolom Pilihan dengan opsi “Normal &#124; Perlu dicek”, aktifkan Wajib diisi. Pilih aturan tenggat dan simpan templat pribadi. Buka lagi dan pastikan nilai kosong. | Maksimal 12 templat per akun di perangkat, 12 kolom dan 30 langkah per templat. Jangan mencantumkan informasi rahasia dalam struktur. Nilai kartu disimpan sebagai teks biasa lewat alur Catatan. |
| Rencana | Bandingkan pekan ini dan berikutnya. Isi target masing-masing lalu periksa hasilnya. Di Tampilan → Ringkasan, kelompokkan menurut status, sumber, penulis atau pelaksana, dan tanggal tenggat. | Pengelompokan orang memakai nama tampilan. Nama sama bisa bergabung. Pengaturan akses, riwayat dan laporan tetap di modul asal sesuai izin. |

Penyimpanan lokal hanya untuk preferensi dan templat pribadi. Menghapus data browser dapat menghilangkannya. Template dan filter tidak memindahkan kartu, data stok atau uang. Belum ada aturan otomatis lintas modul atau penjadwalan latar belakang.
