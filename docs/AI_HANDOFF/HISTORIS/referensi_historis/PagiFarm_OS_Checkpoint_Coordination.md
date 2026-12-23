# PagiFarm OS — Rilis Koordinasi (18 Desember 2026)
- Sumber: ZIP Gemini V3 (3) + revisi koordinasi ChatGPT. Source GitHub belum di-push.
- Netlify produksi: https://pagifarm-os.netlify.app ; deploy 6b24d4f9ca6c7996840bbea0, Published 13:39 WIB.
- Supabase edge pagifarm-api versi 3 ACTIVE; sumber edge versi 2 terbukti identik dengan bundle baseline Batch01 sebelum penggantian.
- Tidak ada migrasi SQL, pengubahan hak akun langsung, impor ulang, data demo atau penghapusan data. Runtime version 47 sebelum/sesudah; 2 akun, 22 pelanggan, 26 persediaan, 1 monitoring. Kandidat impor review sebelumnya tetap tidak dipublikasikan.
## Perubahan
- Notifikasi bersama dengan grant terpisah untuk membaca/mengirim (Owner delegasikan), target orang/peran/semua, hierarki Owner > Manager > Operator/Finance/Marketing sejajar, kotak masuk/terkirim/terjadwal, batal dan ubah jadwal, pencatatan baca per akun.
- Kalender dashboard (bukan menu mandiri), agenda, catatan pribadi, ringkasan pelatihan, panen estimasi terkait data sah, pengiriman sesuai hak, tugas. Pengingat default Owner dalam menit/jam/hari; opsi waktu per agenda/tugas. Tugas ber-tenggat tanggal dan jam WIB, penerima memperoleh notifikasi penugasan.
- Kalender/pelatihan/panduan disimpan bersama melalui state backend; tidak lagi hanya lokal browser. Catatan pribadi terbatas pemilik catatan. Akses pelatihan (termasuk rincian finansial) default Owner, delegasi view/manage bila diperlukan.
- Dashboard mencakup grafik produksi, monitoring, risiko, keuangan dengan link modul dan akses data sesuai role.
- Form penanaman dan panduan responsif, hints kolom umum; tanggal pindah tanam tidak dibuat-buat, estimasi yang membutuhkan parameter tersebut mungkin tetap belum terisi.
## QA
Typecheck, ESLint, 19 suite / 99 tests lulus; build edge, node syntax check, build produksi dan validasi ZIP lulus. Login publik berhasil tampil dengan tombol instal PWA. Belum uji login Owner/Manager end-to-end dan iPhone/Android fisik. Jadwal tampil saat sinkron aplikasi (poll sekitar 2 menit ketika aktif), bukan push OS/email saat tertutup. Tidak migrasi otomatis entri agenda/pelatihan/panduan legacy localStorage. Generasi permission telah memisahkan notifikasi; modul lama lain belum semuanya dipisah view/write. Jangan reset runtime dan jangan jalankan ulang staging/import SQL lama. 
## Lanjutan
1. QA dua akun: Owner delegasikan lihat/kirim; kirim notifikasi tes terkendali; cek penerima dan hierarki; jadwalkan & batalkan; cek kalender dan tugas. Jangan menggunakan data produksi untuk simulasi tanpa persetujuan.
2. Uji mobile lebar 320–430 px, keyboard, tanggal, fokus, chart drill-through; periksa filter tanggal pada modul asal.
3. Sinkronisasi source ini ke branch repo untuk audit (jangan overwrite commit paralel); pertahankan penyimpanan dan policy.
4. Audit modul finansial/pelatihan dan impor Excel sesuai checkpoint lama.
