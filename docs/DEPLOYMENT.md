# Panduan deployment PagiFarm OS — kandidat foundation
## Batas
Jangan deploy ZIP sumber atau dist demo. Jangan reset, bootstrap ulang, impor Excel ulang, atau menulis data proyek Supabase produksi untuk QA. Handoff ini diuji lokal; perlu persetujuan Owner dan staging terpisah sebelum promosi produksi.

## Build
Netlify: Node 22, npm ci, npm run build, publish dist. Build hosting fail-closed: mode Supabase eksplisit, URL HTTPS proyek *.supabase.co, public/publishable key atau legacy anon JWT wajib. Variabel VITE_ tidak boleh berisi rahasia server. Untuk pengembangan lokal, build demo tanpa env tetap tersedia. Build produksi di komputer sendiri juga perlu VITE_APP_ENV=production.

```env
VITE_APP_NAME=PagiFarm OS
VITE_APP_ENV=production
VITE_DATA_MODE=supabase
VITE_SUPABASE_URL=https://<proyek-staging>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<public-key>
VITE_ENABLE_AI=false
```

## Urutan staging
1. Tinjau target dan izin akses. Gunakan staging terpisah dengan data uji sintetis. Verifikasi migration ledger dan schema yang benar; runtime operasional aktual memakai pf_runtime_state, bukan tabel relational legacy sebagai pengganti.
2. Build kandidat edge dengan npm run build:edge. Uji deployment staging hanya setelah disetujui: auth, role, ganti password sementara, konflik CAS, monitoring V2, ekspor, riwayat modul, RLS/akses anon. V2 cloud command harus ada sebelum frontend baru diaktifkan.
3. Build frontend untuk proyek staging dengan public key, QA mobile, logout, tab akun berbeda, PWA online/offline, rollback source dan versi API. Verifikasi tidak ada raw workbook atau secret pada dist.
4. Cocokkan site ID, team dan proyek Supabase produksi sebelum deployment yang diotorisasi. Simpan versi edge/frontend yang sedang aktif. Jangan restore payload lama setelah ada transaksi baru. QA produksi read-only sesuai izin; hentikan jika berbeda.

Service worker memakai hash build; menunggu tab lama ditutup. Shell tersedia offline, modul dimuat saat pertama dikunjungi; mode cloud membutuhkan koneksi/sesi valid, tidak menyimpan payload privat di CacheStorage. Pengujian iOS/Android fisik dan Supabase staging masih diperlukan.
