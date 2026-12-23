# AGENTS.md — PagiFarm OS

- **Bahasa Antarmuka**: Seluruh teks yang tampil kepada pengguna wajib menggunakan Bahasa Indonesia alami (`id-ID`, `Asia/Jakarta`, `IDR`).
- **Arsitektur**: Pisahkan logika bisnis murni (`src/domain/`), akses data (`src/repositories/`), ekspor laporan (`src/services/`), dan antarmuka (`src/features/`).
- **Integritas Data**:
  - Jangan menggabungkan mode demo dan mode produksi secara diam-diam.
  - Gunakan aritmetika bilangan bulat untuk IDR dan gram panen.
  - Jangan menghapus permanen transaksi keuangan yang telah disetujui; gunakan mekanisme *reversal*.
  - Jangan menyisipkan kredensial server (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`) ke variabel `VITE_*`.
- **Verifikasi Sebelum Commit**: Jalankan `npm run typecheck`, `npm run lint`, `npm run test`, dan `npm run build`.
