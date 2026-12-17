# PagiFarm OS v2.0.1 — handoff dan cakupan audit
Tanggal rilis: 17 Desember 2026 (Asia/Jakarta). Pengembang: Verkanta Digital.

## Ringkasan
Aplikasi web/PWA React, TypeScript, Vite dan Tailwind, untuk manajemen hidroponik. Hosting statis Netlify, database dan autentikasi Supabase. Instalasi PWA tidak menggunakan Play Store/App Store. Mode demo terpisah dari mode produksi, menggunakan IndexedDB (Dexie). Produksi menggunakan API Supabase Edge Function dan mekanisme penyimpanan snapshot pilot; ini belum sama dengan integrasi relasional multi-tenant penuh. Data master kebun perlu validasi oleh operator. Tidak ada API AI yang wajib untuk operasi dasar.

## Perubahan v2.0.1
- Tombol instal di halaman login, Pengaturan Sistem, dan menu Pengaturan → Instal Aplikasi untuk seluruh pengguna terautentikasi. Route administrasi sistem tetap terlindungi.
- Android/Chromium: gunakan event beforeinstallprompt bila tersedia, jika tidak tampilkan panduan manual. Safari iPhone/iPad: instal manual lewat Bagikan. Event appinstalled atau mode standalone adalah konfirmasi instalasi; penerimaan prompt saja bukan konfirmasi.
- Form tambah/reset akun: sandi sementara dapat dibuat secara acak dengan Web Crypto, diperlihatkan/sembunyikan, dan disalin sebelum disimpan. Tidak membaca/mengambil sandi lama dari server, tidak menyimpan salinan baru di penyimpanan browser oleh komponen ini.
- Tidak mengubah database maupun sandi akun produksi dalam rilis ini.
- Cache shell PWA diberi versi baru, tidak menyimpan API privat.

## Jalankan secara lokal untuk audit
1. Ekstrak semua file. Instal Node.js 20+ dan npm.
2. Buat .env dari .env.example. Pertahankan VITE_DATA_MODE=demo dan tidak usah mengisi kunci apa pun.
3. npm ci
4. npm run typecheck
5. npm run lint
6. npm test
7. npm run build
8. npm run preview (buka URL localhost dari terminal). Buat akun demo sendiri melalui layar setup bila dibutuhkan; jangan gunakan sandi produksi.
9. Pengujian PWA pada iPhone/Android nyata perlu HTTPS (atau localhost di perangkat yang sama). npm run dev saja tidak mendaftarkan service worker.

## Posisi source
- src/features/installation: handler dan UI pemasangan.
- src/features/user-management: form administrasi akun.
- src/app/router/routePermissions.ts dan src/domain/policies.ts: RBAC client.
- src/repositories/cloud/client.ts, server/api.mjs, supabase/functions/pagifarm-api/index.js: boundary server dan pilot produksi.
- supabase/migrations: skema, RLS, dan snapshot pilot.
- public/sw.js, manifest.webmanifest, scripts/precache.mjs: PWA.
- tests/unit: pengujian otomatis, bukan pengganti pengujian integrasi atau perangkat fisik.

## Prioritas audit
1. Periksa autentikasi, akses token, pembuatan/reset akun, pencabutan sesi, user deactivation, pemaksaan ganti sandi, privilege escalation, sanitasi log, RLS dan akses API lintas peran. Jangan menguji terhadap data live tanpa izin terpisah.
2. Validasi batas snapshot produksi (6 MB), optimistic concurrency, retry, transaksi atomik, konsistensi audit dan isolasi data; rekomendasikan migrasi bertahap ke row-level relational CRUD.
3. Tinjau kebijakan retensi, backup/restore, penyimpanan foto dan perlindungan data, serta batas penggunaan layanan gratis.
4. Uji akses role OWNER/MANAGER/OPERATOR/FINANCE/MARKETING, custom permission, dan alur pegawai baru/keluar.
5. Tinjau perhitungan produksi, kapasitas meja, panen, biaya, stok, penjualan, piutang dan laporan; lakukan rekonsiliasi numerik.
6. Uji WCAG, touch targets, navigasi dengan keyboard, iPhone Safari/Android Chrome, PWA install/caching/offline. Sinkronisasi data produksi masih membutuhkan koneksi.
7. Audit dependency dan supply chain, jalankan npm audit --omit=dev pada jaringan yang dapat mengakses registry. docs/SECURITY.md mencatat temuan lama; status aktual perlu diverifikasi kembali, jangan diasumsikan bebas kerentanan.
8. Usulkan rekomendasi berbasis effort, risiko, kebutuhan usaha hidroponik dan kuota gratis. Jangan menambahkan layanan berbayar tanpa persetujuan.

## Batasan
Paket ini adalah source untuk audit, bukan backup data bisnis dan bukan APK/IPA. Tidak berisi environment produksi, API key privat, autentikasi akun nyata, database dump, atau node_modules. Dokumen historis lain mungkin mencerminkan versi awal; prioritaskan implementasi aktual serta handoff ini saat berbeda. Uji perangkat fisik, audit keamanan menyeluruh, dan load test belum menjadi bagian validasi rilis ini.

## Verifikasi rilis
Typecheck dan ESLint selesai tanpa error; Vitest 10 file dan 64 tes lulus. Build produksi selesai. Vite memperingatkan beberapa chunk >500 kB; jadikan optimasi bundle kandidat audit. Pengujian prompt instalasi adalah simulasi event browser; tidak membuktikan instalasi fisik iPhone/Android.
