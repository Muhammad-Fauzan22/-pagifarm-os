# Panduan Build Mobile (PWA, Android & iOS) — PagiFarm OS V3

PagiFarm OS V3 mendukung dua jalur distribusi mobile tanpa mengubah logika inti:

## 1. Jalur Cepat: PWA (Install Langsung di Android & iOS)
- **Android (Chrome)**: Buka URL aplikasi → Menu `⋮` → *Add to Home screen / Install app*.
- **iOS (Safari)**: Buka URL aplikasi → Tombol *Share* → *Add to Home Screen*.

## 2. Jalur Native Wrapper: Capacitor (`capacitor.config.ts`)
Belum dijalankan di sandbox karena tidak ada akses registry npm/Android SDK/Xcode. Untuk menjalankan di komputer lokal:

```bash
npm install
npm install -D @capacitor/cli
npm install @capacitor/core @capacitor/android @capacitor/ios
npm run build
npx cap add android
npx cap add ios
npx cap sync
```

> Catatan: Pastikan tidak ada file `.env` berisi *secret* server (`SUPABASE_SERVICE_ROLE_KEY`) di dalam folder `dist/` yang dibundel ke aplikasi mobile.
