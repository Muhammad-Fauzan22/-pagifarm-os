# Keamanan Aplikasi & Kontrol Akses

## Matriks Hak Akses (RBAC)
| Modul | OWNER | MANAGER | OPERATOR | FINANCE | MARKETING |
|---|:---:|:---:|:---:|:---:|:---:|
| Dashboard & Peta | Ya | Ya | Ya | Dashboard | Dashboard |
| Penanaman & Panen | Penuh | Penuh | Baca/Catat | Tidak | Lihat Estimasi |
| Monitoring & Temuan | Penuh | Penuh | Catat/Lihat | Tidak | Tidak |
| Persediaan | Penuh | Penuh | Baca | Baca | Baca |
| Pelanggan & Penjualan | Penuh | Tidak | Tidak | Baca | Penuh |
| Piutang & Keuangan | Penuh | *Nonaktif default* | Tidak | Penuh | Piutang (baca) |
| Audit & Manajemen User | Penuh | Tidak | Tidak | Tidak | Tidak |

## Pengamanan Kunci & Konfigurasi
- `VITE_SUPABASE_PUBLISHABLE_KEY` adalah kunci publik untuk klien browser yang **harus** dilindungi oleh kebijakan RLS di PostgreSQL (`0000`–`0004`).
- `SUPABASE_SERVICE_ROLE_KEY` dan `GEMINI_API_KEY` tidak boleh pernah diletakkan pada variabel `VITE_*`.
- Ekspor CSV dilindungi dengan sanitasi prefix `'` pada karakter awal `=`, `+`, `-`, `@` untuk mencegah *formula injection*.
- Service Worker tidak menyimpan respons autentikasi maupun endpoint API finansial, serta memvalidasi `event.origin` dan `event.source` pada pesan masuk.
- Migrasi `0004_rls_core_tables.sql` mencabut seluruh hak akses `anon` di schema `public`, mengaktifkan RLS per operasi pada 9 tabel inti, menyatukan `audit_logs` secara aditif (`actor_name` + FK), serta melindungi `cash_transactions` berstatus `DISETUJUI` dari `UPDATE`/`DELETE` langsung (wajib lewat `reversal_of_id`).

## Pengecualian Terbatas Audit Dependensi (`npm audit --omit=dev --audit-level=high`)
Sandbox ini berjalan offline tanpa akses ke registry npm, sehingga upgrade mayor tidak dapat dijalankan atau diuji regresinya di sini. Hasil audit aktual: **14 kerentanan** (`1 critical`, `6 high`, `7 moderate`). Seluruh item di bawah adalah pengecualian **sementara dan terbatas** yang wajib dituntaskan pada lingkungan lokal/CI dengan akses registry:

| Paket | Status Aktual | Saran Perbaikan | Mitigasi Sementara & Cakupan Risiko | Batas Tinjau |
|---|---|---|---|---|
| `jspdf` / `jspdf-autotable` / `dompurify` | `high` (transitif via `dompurify <=3.4.18`) | Upgrade mayor ke `jspdf@>=4.2.1` | Digunakan murni untuk ekspor PDF laporan sisi klien dari data internal tervalidasi; tidak merender HTML pengguna bebas. | Sebelum rilis produksi |
| `exceljs` / `unzipper` / `glob` / `uuid` | `high` (`unzipper <=0.12.4`), `moderate` (`glob`, `uuid`) | Upgrade/evaluasi alternatif saat `exceljs` memperbarui dependensi transitif | Ekspor XLSX dijalankan sisi klien; tidak mengekstrak arsip ZIP tak tepercaya di server. | Sebelum rilis produksi |
| `react-router-dom` / `react-router` | `high` (`6.0.0 - 7.18.2`) | Upgrade mayor ke `react-router-dom@>=7.18.8` | Aplikasi SPA client-side tanpa SSR hydration `deserializeErrors()`; rute internal terikat `HashRouter`/`BrowserRouter` lokal tanpa redirect ke URL eksternal dinamis. | Sebelum rilis produksi |
| `zod` | `high` (`<4.6.6`) | Upgrade mayor ke `zod@>=4.6.7` | Validasi form sisi klien dengan payload kecil; tidak menerima koleksi tak terbatas dari internet publik. | Sebelum rilis produksi |

## Data yang Disimpan di Perangkat (mode server)
- Data lengkap hanya berada di memori dan hilang saat aplikasi ditutup.
- Pengecualian atas izin Muhammad (25 Des 2026): salinan meja, tanaman, dan monitoring 30 hari di IndexedDB `PagiFarmOS_SalinanKebun`, dengan daftar kolom tetap di `src/repositories/cloud/fieldCopy.ts`. Pelanggan, penjualan, dan keuangan tidak boleh ditambahkan tanpa izin baru.
- Salinan terikat pada satu akun, berlaku 3 hari, dan dihapus saat keluar, ganti akun, atau ditolak server. Isinya tidak dienkripsi, jadi HP bersama tetap perlu kunci layar. Akun yang dinonaktifkan masih bisa melihat salinan di HP yang belum terhubung sampai 3 hari.

## Risiko yang Masih Memerlukan Verifikasi Live
1. Menjalankan `supabase db reset --local` dan `supabase/tests/rls_smoke_test.sql` (sudah ditambahkan sebagai job CI `rls-verify` di `.github/workflows/ci.yml`).
2. Pengujian penetrasi RLS terhadap proyek Supabase staging/produksi.
3. Penerapan fungsi server-side `admin-users` untuk pembuatan akun karyawan baru tanpa registrasi publik.
4. Konfigurasi backup otomatis dan kebijakan retensi foto di Supabase Storage.
