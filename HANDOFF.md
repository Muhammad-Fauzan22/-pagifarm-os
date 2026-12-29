# HANDOFF
## Status sekarang (29 Des 2026)
- Tayang: aplikasi 2.4.0 dengan `pagifarm-api` versi 23. Rincian rilis dan cara kembali ke versi lama ada di "Titik lanjut".
- Cabang terbaru: `claude/project-thread-gd4rhi`. Pekerjaan baru dimulai dari sini. Isinya menunggu digabung ke `feature/invoice-builder` lewat PR 2.
- Batas kerja untuk ChatGPT/Codex ada di `AGENTS.md`. Daftar tugas ada di `docs/AI_HANDOFF/01_MASTER_TODO.md`.
- Push ke GitHub tidak menayangkan aplikasi. Penayangan selalu diunggah terpisah atas izin Muhammad.

## Catatan awal invoice
Tanggal: 23 Desember 2026 | Agen: Claude | Versi: 2.2.6 (Batch36 tahap awal) | Branch: feature/invoice-builder
Baseline: commit "chore: baseline PagiFarm OS v2.2.5 Batch35" di main lokal. Riwayat lama 0124b92 tidak ada dalam paket. Muhammad menyatakan folder ini versi terbaru.

## Perubahan
- Model dokumen tunggal `src/domain/invoiceDocument.ts`; angka hanya dari Invoice/SalesOrder/TrainingBooking.
- PDF A4 vektor `src/services/reporting/invoicePdf.ts`: penjualan, gabungan, pemesanan, DP, pelunasan. `printInvoice.ts` kini menerima satu objek input.
- Invoice booking menampilkan rincian item (sebelumnya kosong). Tombol Invoice / DP / Pelunasan di Booking & agenda.
- Mode demo: tombol Pemasok dan Barang ditampilkan dan disimpan lokal lewat `demoMasterCreateEngine.ts` (terpisah agar bundle Edge tidak berubah).
- Contoh PDF: `scripts/qa/invoice-samples.ts`, fixture sintetis di `tests/fixtures/invoices.ts`.

## Batch 1-4 setelah v2.2.6 (batch 1 tayang sebagai 2.2.7; batch 2-4 belum)
- Batch 1-3 (sampai commit a76fe71, frontend saja): tabel ala Google Sheets (dobel klik, klik kanan, menu, pilih banyak) di modul operasional, Piutang, Pelatihan, Pengguna, Riwayat; invoice di Penjualan dan Pelatihan; rekap monitoring semua meja; rekening Bank Mandiri a.n. Firdaus.
- Batch 4 (commit 6517741, PERLU deploy Edge sebelum frontend): `invoiceProfile` di Pengaturan (khusus Pemilik), nomor `PF-YYMMDD-001` untuk invoice baru, pengingat WhatsApp dari Piutang, panel RAB dihapus. Nomor invoice lama tidak diubah.
- Panel biaya tetap dan gaji di `FinanceExtrasPanel.tsx` belum dipakai, sengaja dipertahankan untuk tahap 4 rencana.
- Salinan peninjauan: `C:\.nduypagifarm\tinjau-aplikasi`, http://localhost:5190, data contoh.

## Sayur kiriman pemasok (28 Des, cabang `claude/project-thread-gd4rhi`, versi 2.4.0, TAYANG 28 Des 2026)
- Dasar: 0c6cdbc (2.3.2 tayang). Permintaan: pakcoy dari Grady dikemas dan dijual kebun, tetapi Sortasi hanya menerima meja yang sudah dipanen.
- Data baru `supplierReceipts` (kode KRM): pemasok, sayuran, tanggal, berat diterima, tidak layak, barang stok. `PackingBatch` berisi `harvestRecordId` atau `supplierReceiptId`, tidak pernah keduanya (`src/repositories/local/packingSource.ts`). Data lama tidak diubah dan tetap panen sendiri.
- Tidak ada SQL. Data berada di `pf_runtime_state`, dan server lama tidak menghapus kunci yang tidak dikenalnya, jadi kembali ke versi 22 aman.
- Stok kg bertambah saat kiriman dicatat; stok ini yang dipotong saat pengiriman. Susut kemas tidak memotong stok kg, sama seperti panen sendiri.
- Saat dicek 28 Des, data asli belum punya barang stok sayur dan belum punya pemasok. Karena itu formulir bisa membuat keduanya (`createStock`, `supplierName`), termasuk oleh petugas kemas. Semuanya tercatat di audit.
- Penerimaan ganda ditolak dua arah: pemasok, barang, dan tanggal yang sama lewat Sortasi dan Pembelian.
- Petugas kemas kini menerima daftar pemasok berisi nama saja, tanpa kontak. Pemasok baru bisa ditulis langsung di formulir.
- Sengaja belum ada: harga beli dan utang (masih lewat Pembelian, tanggal terima dikosongkan). "Stok siap jual" menggabungkan asal untuk sayur dan ukuran yang sama. Aplikasi belum mencetak label kemasan, jadi asal tampil di tabel kemas dan riwayat stok.
- Urutan rilis: pasang `pagifarm-api` (menjadi versi 23), lalu aplikasi dengan VITE_SERVER_READY=23 dan VITE_INCIDENT_PHOTOS=1. Sebelum itu tombolnya tersembunyi. Tes: `tests/unit/kiriman_pemasok.test.tsx` dan `scripts/qa/commerce-edge-isolated.mjs`.

## 2.2.10 (tayang 23 Des dari `release/2.2.10`, deploy 6b2be832f216295c2af40a4a; frontend saja, sebelumnya 6b2bdf8c4d5c60a7b0b4bd2c)
- 2.2.9 tayang dari branch `release/2.2.9`, tanpa kartu rekening invoice karena Edge produksi masih v18. Urutan berikutnya: login Supabase oleh Muhammad, deploy Edge, baru frontend dengan kartu rekening.
- Atas izin Muhammad, data produksi dikosongkan (versi 91 ke 92; akun dan 54 meja dipertahankan) dan arsip Excel lama dihapus. Cadangan ada di luar repo, folder `CADANGAN_PRIVAT_2026-12-23` (berisi data pelanggan, jangan dibagikan).
- Semua tabel memakai `useRowTools`; halaman dengan pemeriksaan awal memakai `SharedTable`. Klik dua kali mengedit di sel atau menjelaskan alasan (`locked`), formulir hanya dari menu.
- `RemoveDialog`: `blocked` boleh berisi penjelasan, tautan, dan `cascade`. Hapus semai bersama catatan tanamnya memakai perintah yang sudah ada, satu per satu; bila yang kedua gagal, yang pertama tetap terhapus dan dialog menyebutkan alasannya.
- `npm run qa:kenyamanan`: 26 halaman, laptop dan HP, sekitar 20 detik, hanya mencetak masalah.

## Pilihan tanggal per grafik dan per tabel (24 Des)
- `DateMenu` dan `Dated` di `src/components/ui/DateMenu.tsx`. `useRowTools` menerima `date` (menyaring sendiri), `period` (diatur halaman), `future` (tanggal mendatang), dan mengembalikan `dated` untuk kartu ringkasan. Filter bersama di atas Dashboard, Monitoring, dan Laporan dihapus.
- `src/domain/positionAt.ts`: posisi pada tanggal akhir. Hasil null berarti riwayat tidak cukup; layar menulis tanda hubung dan alasannya, bukan angka perkiraan. Kapasitas meja, tanaman mati, siklus gagal, dan invoice yang dibatalkan tidak menyimpan tanggalnya.
- Saldo awal satu akun kini memuat transaksi sebelum periode. Kartu Pemasukan dan Pengeluaran mengikuti halamannya. Halaman kas dan Monitoring baru dibagi bila lebih dari 300 baris; di bawah itu cari, urut, filter, dan total memakai semua baris.

## 16 celah pilihan (24 Des)
- Semua butir "Celah antara pilihan dan yang ditampilkan" di rencana dikerjakan. Tautan membawa periode lewat `?dari=&sampai=` (`withRange`, `rangeFromUrl`). Tes: `tests/unit/celah_pilihan.test.tsx`.
- Tugas dibuka pada "Belum Selesai", yang paling lama lewat tenggat di atas. Prakiraan 7 dan 30 hari dipilih lewat menu tanggal tabel.

## Langkah 1.1 rencana: cadangan (AKTIF di produksi sejak 24 Des 08.17 WIB, tayang di 2.2.11, deploy 6b2c7307a769016e1e16ee26)
- `supabase/handoff/0019_daily_backup.sql`: skema `pagifarm_backup`, jadwal pg_cron 02.00 WIB, 14 hari terakhir plus salinan pertama tiap bulan selama 6 bulan, latihan pemulihan tiap kali, fungsi `restore` khusus administrator. Tidak perlu deploy Edge. Diterapkan lewat migrasi `daily_backup`; salinan pertama identik dengan data asli dan lolos latihan pemulihan.
- Kartu Cadangan data di Pengaturan (Pemilik): tanggal terakhir lewat RPC `pf_backup_status`, unduh file, dan periksa file. Tanpa migrasi, kartu menulis "belum diaktifkan".
- Batasan: cadangan harian berada di database yang sama; salinan luar harus diunduh Pemilik. Isi website (CMS) dan akun masuk Supabase Auth tidak ikut.
- `npm run qa:cadangan` menguji SQL di Postgres sementara (PGlite, `PF_PGLITE_MODULE`).

## Temuan audit aplikasi APP-001 sampai APP-025 (25 Des, cabang claude/project-thread-xfn5k8, frontend saja, TAYANG di 2.3.2)
- Jumlah meja memakai satu aturan, `areaNeedsCheck` di `domain/calculations.ts`. Meja semai terverifikasi tanpa kapasitas tidak lagi dihitung belum terverifikasi.
- Pesan isian: `components/ui/fieldMessage.ts`. Komponen bersama menampilkannya di bawah isian; `translateNativeMessages` menerjemahkan balon browser untuk isian lain. Jangan memakai selektor `:invalid` di sana, jsdom memicu event invalid lagi dan berputar tanpa henti.
- Tombol Batal dan Tutup di pop-up memakai `CancelButton`, yang bertanya dulu bila isian belum disimpan. Pop-up yang tetap terbuka setelah simpan memberi `savedKey`.
- Data induk kosong: `MissingData` dan `NoCrops` memberi tautan ke tempat mengisinya. Data asli tidak diisi.
- `useRowTools` menerima `hiddenAtFirst` untuk kolom yang awalnya disembunyikan di layar laptop (dipakai Monitoring).
- Stok awal barang baru disimpan sebagai koreksi stok, dan kategori pemasok baru sebagai perubahan data, karena perintah pembuatannya di server tidak menerima keduanya.
- Perlu perubahan server, belum dikerjakan: harga perkiraan yang diketik di Permintaan belanja (sekarang dihitung dari harga beli terakhir) dan alamat di Pengaturan website (sekarang diubah lewat tab Halaman, bagian Kontak).
- Disengaja: menu tanggal per tabel dan per grafik (APP-017).

## Pemeriksaan tanpa GitHub Actions (27 Des)
- Akun GitHub pemilik terkunci karena tagihan, jadi pemeriksaan di PR gagal tanpa pernah berjalan. Muhammad tidak mau membayar. Jalankan `npm run cek` sebelum push dan sebelum tayang: isinya sama dengan pekerjaan `verify`. Tes hak akses database (`rls-verify`) tidak termasuk dan wajib dijalankan terpisah bila berkas database berubah.

## Belum selesai
- Beranda di laptop masih lebih dari 5 layar (batas skrip); peringatan sengaja tidak dipangkas. Di HP grafik dibuka lewat tombol, dan Monitoring memakai tabel bersama.
- Feedback visual Najwa.
- Tahap 1 rencana: cadangan, batas penyimpanan 6 juta karakter, simpan bersamaan, staging, uji peran dan HP fisik.
- `window.confirm/prompt` masih ada di Kalender, Impor, Notifikasi, Pengaturan, dan beberapa panel.

## Produksi
Terbaru: 2.2.7 tayang 23 Des 2026 atas izin Muhammad, frontend saja. Deploy 6b2bdc66b287c4a44fc7584c dari branch `release/2.2.7` (commit 408692a), isi batch 1 dan rekening Firdaus.
Siap, BELUM tayang: `release/2.2.8`, memperbaiki isian rupiah (30.000 tersimpan sebagai 30 pada 2.2.7 dan sebelumnya) serta Esc/klik luar di pop-up. Frontend saja.

Frontend 2.2.6 tayang di pagifarm-os.netlify.app, 23 Des 2026, atas izin Muhammad. Deploy Netlify 6b2bcdf409f468a2a6762025 dari commit 98e53e5; sebelumnya 6b29096458b96a81001111c9 (2.2.5). Edge API tetap v18, tanpa migrasi atau perubahan database.
- Environment `VITE_*` tidak tersedia pada build Netlify (deploy 6b2bcd445feb207621260034 gagal, tidak tayang). Rilis memakai salinan sementara dengan `.env.production` berisi nilai publik yang sama dengan aplikasi sebelumnya. Sebaiknya atur variabel itu di Netlify.
- Staging Edge v4 belum mengenal booking dan faktur gabungan.

## Slogan Pagi Farm (25 Des, cabang `claude/project-thread-ftginq`, BELUM tayang, frontend saja)
- "Fresh from farm to your table" dari Muhammad, satu sumber di `src/domain/brand.ts`, tanpa simbol ™ atau ®. Tampil di halaman masuk, kaki invoice PDF dan Word, dan surat jalan. Tes: `tests/unit/slogan.test.ts`.
- Warna merek mengikuti logo dan Instagram: hijau #047A2F dan #09622F, kuning matahari #F9DD46 hanya sebagai hiasan (halaman masuk, garis invoice dan surat jalan). Sumbernya `src/design-system/tokens.css` dan `tokens.ts`, keduanya harus sama.
- Status berhasil/lunas/aman digeser ke hijau kebiruan supaya berbeda dari hijau merek. Waspada, bahaya, dan warna denah tidak berubah. Bahasa aplikasi tetap "Anda".
- Isi awal website (`awal.json`, b763f78) digabung dari thread isi website.

## Putaran ringkas UI/UX (25 Des, tayang di 2.2.25, frontend saja)
- Build rilis butuh `VITE_SERVER_READY=21` dan `VITE_INCIDENT_PHOTOS=1`. Tidak ada perubahan Edge atau SQL.
- `Tabs` (`src/components/ui/Tabs.tsx`): satu baris yang bisa digeser di HP. Dipakai Penjualan, Persediaan, Arus Kas, Laporan, Pelatihan, Monitoring, Piutang, Pengaturan.
- `useRowTools` di HP: pencarian dan satu tombol menu (isi menu sama). Kartu mengikuti gulungan halaman, 15 pertama lalu "Tampilkan lebih banyak"; unduh, salin, dan pilih semua tetap memakai semua baris.
- Piutang tiga bagian lewat `?bagian=tagihan|invoice|pembayaran`; `?cari=` membuka Semua invoice; `?bayar=<id invoice>` membuka formulir pembayaran, tidak menyimpan sendiri. Penjualan memakai tautan ini.
- Pembelian: tombol Terima barang dan Catat pembayaran di kartu HP, isian cepat "semua sisa" dan "lunas". Tanggal tetap kosong sampai tombolnya ditekan.
- Grafik per meja: grafik dulu, batas aman dan langkah dilipat (`#langkah` membukanya). Pengaturan empat bagian lewat `?bagian=`. Beranda di HP melipat ringkasan kebun dan aktivitas.
- Tema gelap: latar label status dan warna grafik memakai token (`--pf-chart-*` di `tokens.css`, penimpaan di akhir `index.css`). Tema terang tidak berubah warnanya.
- Tes: `tests/unit/putaran_ringkas.test.tsx`.

## Lanjutan UI/UX di semua menu (25 Des, tayang di 2.2.24, frontend saja)
- Dasar: 2.2.23 (38357a2) ditambah 3ca9293 (isi awal Website Manager, wajib ikut). Tidak ada perubahan server, SQL, atau bundel Edge.
- HP: semua tabel utama punya kartu (`tools.cards`), jadi tidak perlu digeser. "Lihat, Tampilkan sebagai tabel" tetap ada. Tabel baru sebaiknya juga memakai `tools.cards`.
- `RowMenu` (titik tiga) menggantikan tombol Edit dan Hapus di Tugas dan Temuan; `ManagedRemoveButton` dihapus karena tidak dipakai lagi.
- Temuan: ganti status cukup pilih status dan tulis tindakannya. Data lain di "Ubah data temuan". Saat selesai, tindakan korektif yang kosong diisi dari tulisan itu. Laporan baru tidak lagi memilih meja A1 otomatis.
- Peta Kebun: keterangan warna menjadi saringan beserta jumlahnya. Di HP, mengetuk meja memunculkan ringkasan di bawah layar.
- `KpiCard` punya `active` untuk kartu yang menyaring daftar: Estimasi Panen, Piutang, Persediaan, Data Area.
- Formulir: isian jarang masuk "Isian tambahan" dan tombol simpan menempel di bawah pada HP. Tanggal semai dan pindah tanam tetap harus diisi sendiri, dengan tombol "Isi hari ini".

## Salinan data kebun di HP (25 Des, tayang di 2.2.21, frontend saja)
- Muhammad memilih "Data kebun saja" (25 Des): hanya meja, tanaman, dan monitoring 30 hari yang disimpan di HP. Data pelanggan dan keuangan tidak ikut.
- `src/repositories/cloud/fieldCopy.ts`: daftar tabel dan kolom yang boleh ditulis (`COLUMNS`). Kolom baru tidak ikut kecuali ditambahkan di sana. Disimpan di IndexedDB `PagiFarmOS_SalinanKebun`; data lengkap tetap hanya di memori.
- Hanya untuk akun yang boleh mencatat monitoring. Berlaku 3 hari. Dihapus saat keluar, sesi berakhir, ganti akun, atau server menolak (401/403).
- `openFieldCopy` di `client.ts` memuat salinan saat tanpa internet, server terganggu, atau belum menjawab dalam 5 detik. `fieldCopyAt` di AppContext membatasi hak ke `FIELD_PERMISSIONS`; Beranda diarahkan ke putaran Monitoring sampai server menjawab.
- Aplikasi harus pernah dibuka dan masuk dengan internet lebih dulu. Mengedit selain catatan monitoring tetap memerlukan internet.

## Semua "Pelajaran untuk PagiFarm" (25 Des, cabang `claude/project-thread-ftginq`, tayang di 2.2.20)
- Dasar: 2db785b (2.2.19 tayang). Tidak ada perubahan server, SQL, atau bundel Edge. Rilis dengan `VITE_SERVER_READY=19` dan `VITE_INCIDENT_PHOTOS=1`.
- Satu keadaan per meja (`src/domain/areaCondition.ts`): dipakai Peta Kebun, halaman meja (QR), dan Monitoring. Warna denah sekarang mengikuti keadaan ini, bukan `operationalStatus`.
- Langkah saat pH/PPM di luar batas (`src/domain/waterSop.ts`): ditulis Pemilik di Monitoring, Grafik per meja. Disimpan sebagai panduan dengan kunci `langkah-air` lewat perintah `setPageGuide` yang sudah ada. Aplikasi tidak mengarang takaran; bila kosong hanya diminta ukur ulang, ditambah catatan kejadian terakhir di meja itu.
- Alur semai sampai panen (`src/domain/cropFlow.ts`): `/penanaman?tampilan=alur`. `/penanaman?action=new&semai=<id>` mengisi formulir dari batch semai.
- Monitoring: "Putaran hari ini" (bawaan di HP), tombol Lewati, tanggal dan shift dilipat, cuaca dan suhu pindah ke isian opsional, angka di luar batas berwarna merah beserta saringannya di Catatan harian.
- Beranda: temuan risiko tinggi dan air di luar batas ditulis satu per satu dengan waktunya, kartu "Tugas saya", dan peran Keuangan melihat uang lebih dulu.
- Sinyal putus: tujuh halaman kebun diunduh lebih dulu, dan sesi yang gagal diperbarui karena jaringan tidak lagi mengeluarkan akun. Data server tetap hanya di memori; menyimpannya di HP menunggu keputusan Muhammad.

## Riset UI/UX menjadi fitur (25 Des, cabang `claude/project-thread-ftginq`, tayang di 2.2.19)
- Dasar: `feature/invoice-builder` 1bb1b01 (isi 2.2.18 + simpan bersamaan). Tidak ada perubahan server, SQL, atau bundel Edge. Rilis cukup frontend dengan `VITE_SERVER_READY=19` dan `VITE_INCIDENT_PHOTOS=1`.
- Beranda dibuka dengan "Kerjakan sekarang" (`src/domain/todayWork.ts`): peringatan, meja yang belum dicatat pada shift ini, panen, kiriman, tugas, agenda. Kartu "Kesehatan Operasional" dilebur ke sana.
- Pencarian seluruh aplikasi, Ctrl K atau kaca pembesar (`src/features/search`, `src/domain/globalSearch.ts`). Hanya membaca data di perangkat dan mengikuti hak akses. Hasil membuka tabel lewat `?cari=`, tugas dan temuan lewat `?buka=<id>`.
- Kalender Agenda: klik dua kali di kotak tanggal mengisi atau mengubah, "08.00 judul" menjadi jam. Server hanya punya tambah dan batal, jadi ubah = tambah baru lalu batalkan yang lama (`src/repositories/agenda.ts`).
- Grafik per meja memakai pita batas aman dan titik "Sekarang"; batas diubah di tempat (`SafeLimits`, hak `crops.manage`) dan sama dengan batas di Komoditas. Formulir monitoring menampilkan angka terakhir dan batasnya.
- Daftar menu pindah ke `src/app/layouts/navigation.ts`, panduan tiap halaman ke `src/domain/pageGuides.ts` (panduan yang sudah diubah Pemilik tetap dipakai).

## Titik lanjut, 24 Des 2026 sore
- Tayang: 2.4.0, 28 Des 2026, izin Muhammad. Server dulu: `pagifarm-api` versi 23, dipasang dari laptop xoxo dengan Supabase CLI (sumber: `supabase/functions/pagifarm-api/index.js` di commit 76ff20d, SHA-256 07be7da1…9a3441). Lalu aplikasi: deploy Netlify 6b327fedf6976ad9a976176d dari cabang `claude/project-thread-gd4rhi`, VITE_SERVER_READY=23 dan VITE_INCIDENT_PHOTOS=1. Pakai nilai yang sama untuk bangun berikutnya. Rollback aplikasi: 2.3.2 deploy 6b30eb386f6ca1fd1bfedc97. Tidak ada SQL.
- Sebelumnya: 2.3.2, 27 Des 2026, frontend saja, izin Muhammad. Deploy Netlify 6b30eb386f6ca1fd1bfedc97 dari cabang `claude/project-thread-xfn5k8`, VITE_SERVER_READY=22 dan VITE_INCIDENT_PHOTOS=1. Rollback: 2.3.1 deploy 6b2dd15526e6361f3582bad8. Dikirim dari cloud dengan `@netlify/mcp` dan `NODE_USE_ENV_PROXY=1`; hanya URL dan publishable key publik yang dipakai.
- Sebelumnya: 2.3.1 (cabang `release/2.3.1`; deploy Netlify 6b2dd15526e6361f3582bad8) dengan `pagifarm-api` versi 22, 25 Des 2026 WIB: Catatan, Hari kerja, Daftar Harga, Perlu diperbarui beserta daftar tinjau foto website, warna dan slogan merek. Bangun berikutnya dengan VITE_SERVER_READY=22 dan VITE_INCIDENT_PHOTOS=1. Server versi 21: `supabase/functions/pagifarm-api/index.js` di commit d9d0ebe. Server asli `pagifarm-api` versi 21. Setiap rilis dibangun dengan VITE_SERVER_READY=21 dan VITE_INCIDENT_PHOTOS=1. Rollback aplikasi: 2.3.0 deploy 6b2dcd88a060e85b51060726; 2.2.25 deploy 6b2da6324d49c9e92d585964; 2.2.24 deploy 6b2d9893ad7856a686f76150; 2.2.23 deploy 6b2d9521097ba90f5c5b1060; 2.2.22 deploy 6b2d676cd0fae238610b0c92; 2.2.21 deploy 6b2d5ca2959567e27272818c. Rollback server: bundel commit f21cd8d.
- SQL 0023 (ringkasan pagi 07.00-08.59 WIB) terpasang di server asli 25 Des 2026, izin Muhammad 24 Des 21:42 UTC dengan syarat: notifikasi lain harus tetap jalan sepanjang hari (`due_messages` = fungsi lama, utuh). Perintah batal di akhir berkas 0023. Saat dipasang belum ada HP yang terdaftar, jadi pengiriman ke HP sungguhan belum terbukti.
- Data asli tersimpan lewat server 20 pada 24 Des 2026 16:42 UTC (versi data 93), jadi menyimpan ke data asli terbukti jalan.
- SQL 0022 (foto temuan) terpasang di produksi 24 Des 2026. Unggah foto dari HP sungguhan belum dicoba.
- Notifikasi HP lengkap di produksi: SQL 0021, fungsi `pagifarm-push`, jadwal tiap menit. Belum dicoba di iPhone dan HP Android sungguhan.
- Bagian yang butuh `pagifarm-api` versi 19 (batas aman pH/PPM, suhu/air/cuaca, tugas rutin, hak manajer, profil invoice, retur, langganan, permintaan belanja, template invoice, monitoring tanpa internet) tersembunyi sampai `VITE_SERVER_READY=19` (`src/app/serverReady.ts`). Urutan: Muhammad login Supabase di laptop, `npm run build:edge`, pasang `pagifarm-api`, lalu terbitkan dengan variabel itu.
- Cabang rilis sekarang sama dengan `feature/invoice-builder` kecuali nomor versi dan `release-policy.json`.
- Hanya di laptop: `.env.production` (nilai VITE_* publik) dan folder cadangan privat (jangan dipindah).
- Selesai ditulis dan diuji 24 Des: 2.6 (editor teks invoice, gabung baris, Word), 2.7, 4.3, 5.1 (`src/domain/cropCost.ts`), 3.7 (`src/features/monitoring/outbox.ts`), 3.4 (rekap suhu dan air). Sejak salinan data kebun, antrean juga bekerja saat aplikasi dibuka tanpa internet.
- Pemasangan server: `npx -y supabase@latest functions deploy pagifarm-api --project-ref <ref> --no-verify-jwt --use-api --yes` dari repo, setelah `npm run build:edge`; server asli perlu izin Muhammad tiap kali.
- Langkah 1.5 ditulis dan lulus uji Edge terisolasi (`src/domain/concurrentSave.ts`), terpasang di server uji (v6) 24 Des, dan di server asli sejak 24 Des (`pagifarm-api` versi 20, izin Muhammad 13:15 UTC). Kembali ke versi 19: bundel di commit d94f71e (cabang `release/2.2.18`). Tanpa perubahan aplikasi.
- Tersisa: 1.3 aplikasi uji coba, 1.4 (coba di salinan dulu; pemindahan data asli menunggu izin Muhammad), koreksi visual Najwa bila ada.
- Cadangan otomatis 02.00 WIB berhasil 25 Des 2026.

- Ukuran data asli 24 Des 2026: 30 ribu huruf dari batas 6 juta. Langkah 1.4 belum mendesak; periksa lagi saat mendekati 2 juta.

## Catatan tim dan pribadi (29 Des 2026, belum tayang)
- Cabang `chatgpt/catatan-papan`, dari `claude/project-thread-gd4rhi` pada `0c7f5fe`. Hanya bagian Catatan. Papan dan daftar memakai data yang sama. Seret kartu antarkolom di komputer atau pilih status di HP. Tombol Edit membuka isi, tautan dan tenggat.
- Penyimpanan tetap melalui `saveWorkrow`. Tanpa perubahan API, migrasi atau penulisan ulang data lama. Rincian kartu memakai bagian teks di akhir isi bila diperlukan. Versi lama dapat menampilkan bagian ini sebagai teks. Batas 4.000 karakter mencakup rincian dan tautan. Akses dokumen mengikuti penyedia tautan.
- Pengujian khusus di `tests/unit/papan_catatan.test.tsx`. Mode demo lokal di Chromium pada lebar 320, 390, 1366 piksel. Sinkronisasi di server asli belum diuji.

## Ruang kerja (29 Des 2026)
- Cabang `chatgpt/ruang-kerja` berangkat dari `chatgpt/catatan-papan` (1c3bf5d). Catatan dan Hari kerja tetap di tempatnya. Buka tab Ruang kerja atau cari Ruang kerja lewat Ctrl/Cmd + K.
- Enam bagian tambahan memakai data yang sudah ada. Catatan disimpan lewat saveWorkrow, tugas tetap dibuka di Tugas Tim. Tidak ada migrasi maupun perubahan peran. Preferensi dan target mingguan disimpan per akun di perangkat.
- Lihat `docs/ruang-kerja.md` dan `tests/unit/workspace.test.ts`. Uji memakai data demo. Sinkronisasi dua perangkat dengan akun produksi belum diuji.

## 29 Desember 2026 · Ruang kerja harian

Cabang chatgpt/ruang-harian berdasarkan chatgpt/ruang-kerja (a1c502f). Akses tambahan di bawah navigasi, pencarian pekerjaan, daftar dari beberapa item, filter dan kolom tersimpan, urutan blok, templat pribadi serta target antarpekan. Lihat docs/ruang-kerja.md dan tests/unit/workPreferences.test.ts. Tanpa migrasi, perubahan API, versi aplikasi atau landing page. Uji dengan data simulasi. Hak server dan sinkronisasi multi-perangkat belum diuji dengan akun produksi.
