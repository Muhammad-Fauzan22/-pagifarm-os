# PagiFarm OS v2.0 — Pilot
Sistem manajemen kebun hidroponik PagiFarm Bogor, oleh Verkanta Digital.

## Menjalankan
- Node.js 20+, `npm ci`, `npm run dev` (demo lokal).
- `npm run build` menghasilkan `dist/` dengan PWA production yang terhubung Supabase. `.env.production` hanya memuat konfigurasi publik; jangan memasukkan service-role key, password, atau Gemini API key di frontend.
- `npm run typecheck && npm run lint && npm test`.
- Untuk Netlify: build command `npm run build`, publish directory `dist`, branch `main`. Gunakan akun Netlify yang sah; lihat `netlify.toml`.

## Pilot bersama
Owner mengatur akses pengguna dan reset kata sandi. Manager mengelola operasional; Owner dapat mendelegasikan hak tambahan dari halaman Manajemen Pengguna. Semua login memakai email, dengan perubahan kata sandi wajib saat pertama masuk. Data produksi kosong sampai diisi; referensi denah 54 kode dan 39.724 lubang tanam masih harus diverifikasi lapangan, khususnya kode yang tumpang tindih pada gambar. Tidak ada data transaksi demo dalam database bersama.

Mode production memerlukan internet untuk menulis. PWA dapat dibuka dan dipasang di layar utama Android/iOS melalui browser setelah hosting HTTPS. Service worker hanya menyimpan aset aplikasi, bukan data sensitif. Sinkronisasi memakai snapshot terfilter berdasarkan hak akses pada server; perubahan memerlukan versi terkini. Ini merupakan arsitektur pilot kecil, bukan desain basis data jangka panjang untuk volume besar. Batas payload server 6 MB. Sebelum operasional penuh, verifikasi denah, SOP, parameter tanaman, hak akses, dan backup berkala; lakukan acceptance test di perangkat nyata. Gemini AI dinonaktifkan agar biaya dan risiko data tetap rendah. 
