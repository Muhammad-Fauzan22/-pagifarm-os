# Panduan Deployment (Netlify & Supabase)

## Target Infrastruktur (Free-Tier Friendly)
- **Frontend**: Netlify Static Hosting (`npm run build` → publish `dist/`).
- **Database & Auth**: Supabase Free Tier.
- **Konfigurasi SPA & Header Keamanan**: Sudah disiapkan di `netlify.toml`.

## Variabel Lingkungan di Netlify
Atur variabel berikut di dasbor situs Netlify (jangan commit file `.env` asli):
```env
VITE_APP_NAME=PagiFarm OS
VITE_APP_ENV=production
VITE_DATA_MODE=supabase
VITE_SUPABASE_URL=https://<proyek-anda>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<anon-atau-publishable-key>
VITE_ENABLE_AI=false
```

## Prosedur Bootstrap Pemilik Pertama (Tanpa Password Hardcoded)
1. Buat proyek Supabase dan jalankan `schema-initial.sql` (dari repositori utama Anda).
2. Tinjau dan jalankan `supabase/migrations/0001_pagifarm_extensions.sql` serta `0002_rls_and_functions.sql`.
3. Buat akun email pemilik pertama melalui menu **Authentication → Users** di dasbor Supabase (undang lewat email agar pemilik membuat kata sandi sendiri).
4. Tambahkan baris terkait di tabel `staff_profiles` dengan `role = 'OWNER'` dan `is_active = true`.
5. Nonaktifkan pendaftaran publik (*Disable public sign-ups*) di pengaturan Supabase Auth.
