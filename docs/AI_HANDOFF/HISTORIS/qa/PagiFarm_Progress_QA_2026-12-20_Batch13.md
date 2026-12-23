# PagiFarm — Batch13: rilis produksi 2.1.1 + website dasar
**20 Desember 2026 WIB — aplikasi produksi terbit; website dasar terbit; belum sign-off seluruh master plan.**

## Rilis aktual
| Komponen | Hasil |
|---|---|
| OS | https://pagifarm-os.netlify.app/ — v2.1.1, revision 8b2bf1e848d0da88c7c8 |
| Supabase OS | Proyek lama PagiFarm OS (fecttvtxbvdzgwmdwrbk), Edge pagifarm-api v7 → v8 ACTIVE |
| Data | Runtime v50 / checksum ef8e3d7ff0877bf86cb56b41b40efe59 sebelum dan sesudah, 2 profil/2 Auth/2 cocok |
| Website publik | https://pagifarm-living-experience.netlify.app/ — shell publik, katalog menunggu publikasi CMS |
| Netlify | OS deploy 6b27c64ae4db709b5a1631a9; website deploy 6b27c75c4ac0ed188d8e915f, keduanya ready |
| Sumber | OS commit d010abe8176844b04f34369a44fd5c3bca20aed6, web commit 7447ca81201c3a154bbe72ad98f25d63dcbd938f |

## Pekerjaan kode selesai (inkremental dari Batch12)
- Editor baris monitoring asli/Excel (pH/PPM sebelum/sesudah, waktu, shift, area, EC, suhu, kelembapan, kondisi, catatan). Patch eksplisit, validasi, alasan koreksi, optimistic revision, request ID idempotent, histori koreksi dan sumber Excel utuh, laporan menggunakan nilai efektif. Operator hanya catatan sendiri yang diizinkan.
- Editor baris persemaian (metadata/lot/tray/PIC; census memakai jalur existing), penanaman dan panen (metadata/PIC, kuantitas terkait ledger tetap dilindungi); packing metadata dan revisi jumlah batch terakhir yang masih aman terhadap sisa panen. Cegah double packing dengan transaksi atomik.
- Temuan/insiden: koreksi metadata/status beralasan, audit dan event timeline. Tugas terbuka: koreksi deskripsi, PIC, due date, prioritas, pengingat; pengingat pending lama dibatalkan, sent history dipertahankan. Tugas tertutup read-only.
- Editor pelanggan, pemasok, persediaan, area/crop/training dan jalur transaksi Batch12 dipertahankan. Stok fisik menggunakan movement koreksi, bukan overwrite ledger.
- Versi dan soft/hard update PWA Batch12 dibawa ke produksi; minimum 2.0.1 tetap, tujuh aset hash lama dipertahankan. Notifikasi cek saat buka/fokus/online serta setiap 5 menit ketika terbuka; soft ditunda 4 jam; hard wajib ketika minimumVersion naik. Draf, proses tulis, session dipertahankan; tidak ada push untuk aplikasi tertutup. Perangkat lama harus tutup seluruh jendela dan buka kembali online sekali. Empat endpoint transaksi V1 lama meminta reload untuk aturan V2. Jangan naikkan server minimum sebelum device pilot.
- Website existing source tetap, fallback hero dengan ilustrasi diberi label, area produk/program memiliki empty state dan kontak. Tidak ada legacy preview, harga/stock/testimoni fiktif saat publication unavailable. Browser URL/href kontak menggunakan data source proyek lama; konfirmasi pemilik untuk kebenaran konten terkini. CSP, noindex sementara dan headers aman.
- Build gate OS production wajib ref Supabase asli; CMS UI disabled eksplisit saat schema produksi belum tersedia. Website masih terhubung ke target yang benar menggunakan publishable key, namun tabel publication belum ada.

## QA nyata
| Tes | Hasil |
|---|---|
| OS typecheck/lint/build + Edge bundle | PASS |
| OS Vitest | 187/187, 36 file |
| Edge isolated mock | PASS: auth, role, CAS, replay, minimum-version, receipt/dispatch/reversal, monitoring |
| Chromium actual browser (lokal demo terisolasi) | PASS 360/390/430/768/1280 tanpa overflow; monitoring row correction 6.2→6.6, reload + history; laporan XLSX/PDF/ZIP; quick map; pelanggan/pemasok/stok exact one movement |
| PWA update browser Batch12 | PASS soft/defer, dua konteks perangkat, multi-window guard, hard, draf/login aman; bukan dua perangkat fisik pengguna |
| Prod HTTP | OPTIONS 204; unauth snapshot 401; unauth runtime 401; release.json 200 version/revision/cache headers sesuai |
| Prod login | Login screen live; akun cocok DB; belum menguji login dengan password aktual atau menulis transaksi produksi |
| Website build + tests | 22 pass / 1 skipped dari 23; build warning chunk Three.js >500kB (tidak memblokir) |
| Website browser shell | PASS 11 rute × 390 dan 1280, no page/CSP errors, mock unavailable publication tidak menunjukkan produk preview, contact route aktif |
| Website live | Netlify published ready, home dan /belanja live verified; katalog empty state yang jujur |

## Keputusan & sisa gate
- User mengizinkan rilis langsung OS dengan Supabase asli; tidak menjalankan migrasi database produksi, reset akun, histori workbook, import atau transaksi dummy. CMS produksi **belum ada**; jangan aktifkan UI sebelum migrasi CMS diaudit dan diizinkan, lalu QA owner/editor dan publikasi nyata. Jangan publish contoh/harga palsu. Jangan menampilkan inventory exact jika mapping/ketepatan belum disahkan; gunakan konfirmasi stok.
- UAT dua perangkat: tutup semua window, buka online, login akun lama, lihat modul dan versi; pengguna diminta melapor. Periksa flow harian dengan data sesungguhnya sesuai izin pengguna, bukan data dummy. Jangan klaim kesiapan menyeluruh sampai UAT.
- Editor semua tabel belum lengkap: kuantitas penanaman alokasi, panen dan packing yang bukan batch terakhir membutuhkan koreksi berbasis ledger; sales/purchase draft lines, pengembalian barang, koreksi posted/receipts/dispatch, anggaran/payroll, biaya pelatihan, pengelolaan staf, notifikasi draft, archive display source, cross-user conflicts dan audit. Jangan edit entri audit/calculated/posted langsung. Gunakan drilldown dan transaksi koreksi/reversal.
- Pemetaan data historis/keuangan dan sel kosong ditunda setelah fitur, sesuai user, tidak reimport sembilan workbook.
- Website CMS produksi tertahan skema; lanjutkan audit candidate 0008/0009/0010 dan mapping guard, role/RLS/Storage, penerapan additive secara eksplisit berizin, UI re-enable & redeploy, isi konten dari sumber pemilik, review harga/satuan/expiry & mapping stok, kontrol seluruh teks/FAQ/nav/SEO/media, uji publish dan rollback. Noindex sementara hingga audit konten. Website tidak menjual online saat ini.
- 3D lanjutan/kalibrasi fisika ditunda sesuai instruksi user; model lama tetap ilustratif. Jangan tambah aset/token 3D sekarang.
- Staging tetap ada sebagai lingkungan rollback/isolasi, bukan domain operasional kedua; jangan hapus tanpa kepastian kebutuhan backup. Tidak upgrade berbayar.
- Rollback OS bila insiden: publish deploy Netlify lama 6b24d9056f3813a71ded7243 dan restore Edge source v7 dari qa/batch13/production_edge_backup/index.js melalui jalur deploy yang sama (versi baru dari source lama), audit kompatibilitas **jangan restore payload database/version 50** karena dapat menimpa transaksi baru. Sebelum rollback rekam runtime checksum/current deploy dan owner approval jika keadaan bukan darurat. Pastikan tidak ada file credentials di checkpoint.
