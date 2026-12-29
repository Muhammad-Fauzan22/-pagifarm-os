# AGENTS.md — PagiFarm OS

- **Bahasa Antarmuka**: Seluruh teks yang tampil kepada pengguna wajib menggunakan Bahasa Indonesia alami (`id-ID`, `Asia/Jakarta`, `IDR`).
- **Arsitektur**: Pisahkan logika bisnis murni (`src/domain/`), akses data (`src/repositories/`), ekspor laporan (`src/services/`), dan antarmuka (`src/features/`).
- **Integritas Data**:
  - Jangan menggabungkan mode demo dan mode produksi secara diam-diam.
  - Gunakan aritmetika bilangan bulat untuk IDR dan gram panen.
  - Jangan menghapus permanen transaksi keuangan yang telah disetujui; gunakan mekanisme *reversal*.
  - Jangan menyisipkan kredensial server (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`) ke variabel `VITE_*`.
- **Verifikasi Sebelum Commit**: Jalankan `npm run typecheck`, `npm run lint`, `npm run test`, dan `npm run build`.

## Mulai di sini
1. Baca bagian "Status sekarang" di `HANDOFF.md`, lalu hanya berkas yang terkait tugas. Dokumen di `docs/AI_HANDOFF/HISTORIS` cuma arsip.
2. Versi terbaru ada di cabang yang ditulis di "Status sekarang", bukan di `main` (isinya hanya README).
3. Kerjakan satu tugas kecil per cabang. Pakai data contoh, bukan data kebun.

## Batas kerja ChatGPT/Codex
Boleh tanpa bertanya: membaca kode, mengubah berkas yang memang bagian dari tugas, menambah tes, menjalankan mode demo.

- **Cabang**: buat cabang baru berawalan `chatgpt/` dari cabang terbaru. Jangan push ke cabang lain, jangan force-push, jangan menghapus cabang.
- **Hasil**: buka pull request ke cabang terbaru itu. Jangan menggabungkan pull request mana pun.
- **Penayangan**: jangan menayangkan ke Netlify atau tempat lain, dan jangan menaikkan nomor versi.
- **Server dan data asli**: jangan memasang fungsi Supabase, menjalankan SQL atau migrasi, mengubah secrets, atau masuk ke aplikasi asli. Ini tetap berlaku walau komputernya sudah masuk ke Supabase atau Netlify.
- **Berkas**: jangan menghapus, memindahkan, atau mengganti nama berkas yang sudah ada.
- **Tanya Muhammad dulu** sebelum mengubah apa pun di luar tugas, termasuk merapikan kode, dan sebelum menyentuh `server/`, `supabase/`, `src/repositories/local/db.ts`, `package.json`, `.github/`, `netlify.toml`, `AGENTS.md`, atau `CLAUDE.md`. Sebutkan berkas dan alasannya, lalu tunggu jawabannya.
- **Repo ini publik**: jangan menulis kata sandi, kunci, nomor telepon, data pelanggan, atau data kebun di kode, catatan, maupun pull request.
- **Selesai**: jalankan empat pemeriksaan di atas, tambahkan catatan singkat di `HANDOFF.md`, lalu tulis di pull request apa yang berubah, hasil tes, dan apa yang belum diuji. Pemeriksaan otomatis GitHub sedang terkunci karena tagihan akun, jadi tanda merahnya bukan berasal dari kode.
