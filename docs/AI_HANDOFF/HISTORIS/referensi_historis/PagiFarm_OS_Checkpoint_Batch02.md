# PagiFarm OS — Checkpoint Batch 02
**Tanggal:** 18 Desember 2026, WIB  
**Tujuan:** rekonsiliasi monitoring historis Excel asli, kesiapan antarmuka, staging privat, tanpa menimpa produksi.

## Lokasi dan versi
- Repo: Muhammad-Fauzan22/-pagifarm-os (privat).
- Branch terbaru: `feature/v3-monitoring-import-batch02`; commit `624ac89a43909207a51ea2b1ecbf529eede70e75`.
- Parent Batch 01: `fec74c361edbd376bfe83af3fe22d01dbb19568e`. Kode lokal: `v3-work/pagifarm-os`.
- Commit berisi 10 file; tiga hash blob sampel dibandingkan dan cocok dengan lokal. Tidak berisi Excel atau data riil.
- Supabase project PagiFarm: `fecttvtxbvdzgwmdwrbk`. Staging sebelumnya: 9 workbook, 79 tab, 9.974 baris, 2 backup checkpoint.
- Runtime `public.pf_runtime_state`, id=1, version=31. Monitoring produksi=1, panen=0. Tidak ada write runtime pada Batch 02.
- Site: https://pagifarm-os.netlify.app ; published deploy masih `6b2401b4eeacbeca12670241` (ready). Batch 02 **belum dipublikasikan**.

## Excel asli monitoring — hasil nyata di DB
Sumber `Rekap Monitoring Kebun HARIAN.xlsx`, SHA256 `af157e5c629443fa9a1c8dede55ae45b9d47622086bfc704e627e7049c7abfa5`, 4.028 baris raw staged dari semua tab. Analisis batch hanya AGUSTUS, SEPTEMBER, OKTOBER (spasi akhir nama sheet). Data per 18 Desember, bukan dummy.
Tabel baru: `pagifarm_import.monitoring_review`. PRIMARY KEY (file_sha,sheet_name,source_row), FK ke source_rows, RLS aktif, anon/authenticated tidak memiliki select dan schema usage. Server telah memverifikasi:
| Disposisi | Jumlah |
|---|---:|
| Kandidat siap publikasi | 924 |
| Duplikat identik | 128 |
| Tanpa observasi substantif | 209 |
| Nilai numerik tidak valid | 99 |
| Konflik observasi pada tanggal & meja sama | 78 |
| Kode area di luar denah terdaftar | 9 |
| Total baris bertanggal | 1.447 |

- Kandidat: tanggal 14 Agustus–9 Oktober 2026, 54 meja terdaftar, 924 ID unik, 924 pasangan tanggal/meja unik, 0 area tak cocok, 0 benturan tanggal/meja dengan monitoring live.
- Nilai pH tersedia 770 (sum 6061,57), PPM 707 (sum 335039). Jumlah hasil SQL cocok dengan perhitungan terpisah di Python. Angka penjumlahan dipakai semata-mata sebagai checksum rekonsiliasi, bukan indikator agronomi.
- Tidak mengarang shift, jam, PIC, kondisi pompa atau sanitasi. Kondisi selain label SEHAT dipertahankan sebagai teks asli, status terstruktur tidak ditebak. AB Mix, pH setelah, PPM setelah, provenance nama sheet/baris tersedia pada JSON candidate.
- Risiko: 99 anomali numeric termasuk nilai yang tidak sesuai kolom atau batas validasi; telaah data sumber, jangan betulkan tanpa konfirmasi. 78 konflik mungkin revisi atau pengukuran berulang; jangan pilih secara sembarang. Kode B13–B16/F1-7 tidak ada pada master denah yang disahkan; tahan. Raw data tetap dipertahankan.
- Belum ada publikasi 924 kandidat ke payload operasional. Tidak mengklaim riwayat tampil di situs lama. UI lama memiliki label shift ambigu dan grafik tidak mendukung kasus ini.

## Perubahan aplikasi yang sudah dikodekan
- Monitoring: filter tanggal awal/akhir + meja, tombol seluruh riwayat, paginasi, kartu responsive mobile, tabel desktop dan detail Excel; pH 0–14, rata-rata harian menggunakan seluruh catatan dalam filter (bukan 84 record teratas), tidak mengonversi null ke 0.
- Reporting: agregasi harian, kolom meja, label tidak tercatat, nilai setelah koreksi & AB Mix untuk Excel, hilangkan EC/suhu dari laporan monitoring baru. Farm map menampilkan tanggal measurement terakhir dan asal riwayat.
- Domain: historicalSource opsional, unknown statuses eksplisit, fungsi filter/agregasi teruji.
- Script data: `scripts/import/prepare_monitoring.py`, `stage_monitoring_review.py`, `private_monitoring_review.sql`, `publish_monitoring_review.sql` (guard sengaja gagal sampai diverifikasi dan parameter diisi). SQL review telah dijalankan; publish belum. Jangan ulang migration atau staging tanpa pengecekan.
- QA: npm run typecheck PASS, lint PASS, 72/72 unit tests PASS (12 file), build PASS. Warning chunk >500 kB; optimasi splitting kemudian. Browser fisik iOS/Android dan deploy preview belum ditest; jangan menyatakan kompatibilitas terverifikasi sempurna.

## Urutan Batch 03 (terukur)
1. Baca checkpoint ini, verifikasi branch/HEAD serta status Netlify/Supabase. Pastikan sumber lokal masih ada; jika tidak, checkout private repo melalui konektor resmi. Jangan ulang 9 workbook.
2. Preview release dari branch Batch 02 menggunakan jalur deploy gratis yang tersedia; cek free credits tanpa memulai Agent Runner berbayar. Uji login authorized tanpa membocorkan sandi, responsif di 320/375/390/768 px, simpan monitoring dengan jam otomatis, periode dan grafik, tampilan missing fields (gunakan contoh QA sintetis lokal saja, bukan database live), akses role, PWA/cache update. Netlify prod tetap existing hingga preview lulus.
3. Setelah production frontend baru benar-benar live, validasi kembali runtime version, area/date collision dan candidate count. Gunakan SQL publish dengan expected_version baru, source SHA, expected_count=924. SQL mengambil checkpoint penuh payload di dalam transaksi terkunci sebelum append; tidak menimpa yang ada, tidak menghapus data, abort bila conflict/checkpoint sudah ada. Pastikan kolom terkait runtime sesuai versi. Jangan run SQL tanpa QA live dan verifikasi.
4. Baca kembali runtime: monitoring lama+924, id unik, provenance, pH/PPM checksum, area total; cek langsung melalui aplikasi, pilih 2026-08-14 sampai 2026-10-09. Catat deploy ID dan hasil actual runtime.
5. Batch berikutnya: reconciliation panen/persemaian dari sheet Semai & Panen (jangan rekap summary dihitung dua kali); sales dan credit notes, biaya langsung dan reimburse (hindari invoice/cash ganda), training, dynamic master options dan role governance, CRUD/reversal, attachment, ZIP export dan import mapping, panduan, calendar, QA. Sesuaikan formula dengan workbook asli, hold setiap konflik.

## Privasi, kuota
Jangan memindahkan workbook/JSON candidate ke GitHub, Netlify, AI pihak ketiga atau link publik. Hanya data schema privat Supabase yang berisi material asli. Tidak ada layanan berbayar baru yang dibuat/dijalankan. Meter persentase kuota ChatGPT tidak tersedia; batasi satu batch per turn. Tidak ada penjadwalan tambahan pada batch ini.
