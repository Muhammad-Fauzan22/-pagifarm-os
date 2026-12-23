# PROJECT_STATUS — baseline handover
21 Desember 2026 • QA sebelumnya bukan pengujian baru saat bundling.

| Area | Kondisi checkpoint | Tindakan |
|---|---|---|
| OS | v2.2.5 Batch35, 29 menu pada 7 grup, kode kumulatif | Satu source kanonik |
| Netlify | Deploy 6b29096458b96a81001111c9 ready menurut QA | Review versi pengguna |
| Supabase | Edge API v18 aktif; proyek sama; tidak ada migrasi Batch35 | Uji staging, jangan reset |
| QA | 217 tes/44 file; typecheck, lint, build, Edge build lulus menurut QA | Manual role/device/persistensi belum terbukti |
| Hapus/edit | Batch35 aksi, konfirmasi dan linked-record guards | Uji matriks per role + keyboard/sentuh |
| Persemaian–panen | Batch27–28 tanggal/asal semai, koreksi, bruto/neto, stok | Uji workflow staging |
| Pelanggan–sales | Batch29 tarif per pelanggan/komoditas, pack/kg, snapshot tarif | Harga historis tetap |
| Piutang | Batch30 invoice satu/gabungan, DP, partial, akun kas berdasarkan metode | Builder fleksibel belum selesai |
| Pelatihan | Batch31–32 booking, agenda, tagihan, terlaksana, sayur 250g | Cegah double count |
| Monitoring | Batch33 pH/PPM terpisah, nutrisi mL, filter/siklus | Uji waktu kosong dan satuan |
| Website Manager | Draft/publish, katalog, media, konten, teks, pengaturan, penempatan, riwayat | Owner publish; buktikan siklus publikasi aman |
| Website publik | Batch25 source, 25 tes lulus menurut QA; publikasi produksi belum terbukti | Ditahan |
| Invoice Builder | PDF basic, template builder + DOCX belum dikerjakan | PRIORITAS Batch36 |

## Milestone
M0: audit source, kontrak invoice dan gap; jangan ulang pekerjaan selesai.
M1: editor + preview berdasarkan template, satu flow lengkap dengan fixture sintetis, demo HP/desktop, feedback pemilik.
M2: multi-tipe, snapshot nilai, tabel fleksibel, PDF A4 + DOCX, role/migration bila perlu, regression tests.
M3: smoke-test OS lintas modul di staging: save/reload, role, offline/sync, konflik, PWA, backup/restore, status terverifikasi.
M4: setelah persetujuan, preview dan deploy OS ke domain sama, verifikasi versi dan hasil; jangan publish konten website.
M5 (ditunda): CMS ke website, publish/hide/withdraw, akses anonim, media, mobile, interaktivitas; data asli diverifikasi.
