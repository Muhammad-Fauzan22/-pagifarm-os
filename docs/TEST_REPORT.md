# Laporan Pengujian PagiFarm OS (v1.8)

Seluruh angka di bawah ini diambil langsung dari output perintah aktual pada branch `feature/pagifarm-os-v1`.

## Hasil Verifikasi Otomatis Terbaru (Sandbox)
- **`npm run typecheck`** (`tsc --noEmit`): Lulus (0 error).
- **`npm run lint`** (`eslint . --ext ts,tsx --report-unused-disable-directives --max-warnings 0`): Lulus (0 error, 0 peringatan).
- **`npm run test`** (`vitest run`): Lihat output aktual terbaru setelah penambahan `tests/unit/rls_migration_contract.test.ts` (sebelum penambahan: **52/52 lulus** pada 7 berkas uji):
  - `tests/unit/calculations.test.ts` — 17 tes (perhitungan panen, neraca massa, kapasitas terkonfirmasi, data seed).
  - `tests/unit/design_tokens.test.ts` — 10 tes (verifikasi OKLCH → sRGB → WCAG 2.1 AA ≥ 4.5:1 teks & ≥ 3.0:1 UI/fokus pada mode terang/gelap, rumus sudut konsentris, lantai font `12px`).
  - `tests/unit/farm_layout.test.ts` — 6 tes (52 meja produksi, 2 meja semai `B7–B8`, 11 fasilitas, `39.724` lubang, flag `C3–C8`, posisi `E6`/`E5`).
  - `tests/unit/rbac_routes.test.ts` — 5 tes (matriks otorisasi peran × rute berdasarkan `ROUTE_PERMISSIONS`).
  - `tests/unit/production_gate_and_clamping.test.ts` — 5 tes (gerbang mode produksi `supabase` & penghapusan silent clamping).
  - `tests/unit/domain_and_security.test.ts` — 5 tes (kebijakan RBAC, pencegahan CSV formula injection, antarmuka AI).
  - `tests/unit/auth.test.ts` — 4 tes (salt/token CSPRNG 32-byte, PBKDF2-HMAC-SHA256 600.000 iterasi, verifikasi & rehash `sha256:` lama, validasi kekuatan sandi).
  - `tests/unit/rls_migration_contract.test.ts` — 5 tes kontrak statis untuk `0004_rls_core_tables.sql` dan `supabase/tests/rls_smoke_test.sql`.
- **`npm run build`** (`tsc -b && vite build`): Lulus (`14,27s` pada v1.7; bundle CSS `29,32 kB` / gzip `6,60 kB`, entry JS `376,18 kB` / gzip `102,53 kB`, `exceljs` & `jspdf` dimuat sebagai chunk terpisah).

## Status Verifikasi RLS Database (`supabase db reset` & `rls_smoke_test.sql`)
- **Berkas disiapkan**:
  - `supabase/migrations/0004_rls_core_tables.sql` (tanpa mengubah `0000`–`0003`).
  - `supabase/tests/rls_smoke_test.sql` (skrip `DO $$ ... RAISE EXCEPTION` yang menguji pencabutan `anon` pada seluruh tabel `public`, isolasi `OPERATOR`, delegasi `finance_delegated`, imutabilitas `cash_transactions` berstatus `DISETUJUI`, dan alur `reversal_of_id`).
  - `.github/workflows/ci.yml` — job terpisah `rls-verify` memakai `supabase/setup-cli@v1` (`supabase start` → `supabase db reset --local` → `psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_smoke_test.sql`).
- **Status eksekusi di sandbox ini**: **BELUM DIJALANKAN (BLOCKED)** karena perintah `supabase`, `psql`, dan `postgres` tidak terpasang di lingkungan sandbox ini (`which supabase psql postgres` mengembalikan kosong). Eksekusi nyata wajib dijalankan lewat job CI `rls-verify` di GitHub Actions atau perangkat lokal yang memiliki Supabase CLI + Docker.

## Status Audit Dependensi (`npm audit --omit=dev --audit-level=high`)
- Output aktual di sandbox: **14 kerentanan** (`1 critical`, `6 high`, `7 moderate`).
  - `jspdf <=4.2.0` / `jspdf-autotable 3.8.4` / `dompurify <=3.4.18` (high) — saran `jspdf@4.2.1` (breaking change).
  - `react-router 6.0.0 - 7.18.2` / `react-router-dom` (high) — saran `react-router-dom@7.18.8` (breaking change).
  - `zod <4.6.6` (high) — saran `zod@4.6.7` (breaking change).
  - `unzipper <=0.12.4` (high), `glob <=14.0.5` (moderate), `uuid <11.1.1` (moderate) transitif melalui `exceljs`.
- Pengecualian sementara dan mitigasinya didokumentasikan secara terbatas di `docs/SECURITY.md`.

## Belum Diuji di Sandbox Ini
- **Playwright E2E (`npm run test:e2e`)**: tidak dapat dijalankan di sandbox karena kebijakan jaringan Chromium memblokir `localhost`.
- **Eksekusi SQL live (`supabase db reset` + `rls_smoke_test.sql`)**: menunggu Supabase CLI/Docker di CI (`rls-verify`) atau perangkat lokal.
- **Upgrade mayor npm (`jspdf`, `react-router-dom`, `zod`)**: tidak dapat dijalankan di sandbox offline tanpa akses registry npm.
