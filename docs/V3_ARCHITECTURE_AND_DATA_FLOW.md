# Arsitektur & Alur Data — PagiFarm OS V3

## Sumber Kebenaran Tunggal (Authoritative Pilot State)
- Database produksi (PostgreSQL / Supabase) menggunakan tabel tunggal berversi `public.pf_runtime_state` (`0005_runtime_pilot.sql`):
  - `id smallint PRIMARY KEY CHECK (id = 1)`
  - `version integer` (optimistic concurrency control)
  - `payload jsonb` (snapshot state terstruktur)
  - `bootstrap_hash text`
  - `updated_at timestamptz`
- RLS aktif dengan `REVOKE ALL FROM PUBLIC, anon, authenticated`. Hanya backend (`server/api.mjs` atau `supabase/functions/pagifarm-api/index.js`) dengan `service_role` yang dapat membaca/menulis.
- Klien browser (React + Dexie IndexedDB) melakukan hidrasi dari endpoint backend dan menyimpan cache lokal untuk ketahanan operasional.

## Pemisahan Data Asli vs Source Code
- Source code aplikasi (`pagifarm-os`) **tidak** memuat file Excel asli, *credentials*, atau dump data finansial nyata.
- Seluruh hasil ETL 9 workbook asli disimpan terpisah dalam `PagiFarm_Real_Data_Migration_Handoff.zip` dengan status `PENDING_OWNER_REVIEW`.
- Migrasi SQL produksi `0000`–`0005` tetap utuh; usulan aditif `pf_runtime_audit_log` berada di `SQL_HANDOFF.zip`.

## Modul Kontrak Bisnis V3 (`src/domain/v3Contracts.ts`)
- **Panen**: input grade (`kg`) dikonversi ke integer `gram` dengan Bruto otomatis (`Grade A + Grade B + Off Grade + Rompesan`).
- **Stok / Inventaris**: `shortage = max(kebutuhan_bulan - saldo, 0)` dan `signedDelta`.
- **Pelatihan / Bisdev**: profit bersih dan alokasi `60/40` berbasis basis-poin integer (`6000 / 4000`) tanpa selisih pembulatan.
- **Keuangan Operasional**: memisahkan `LOAN_CAPITAL_NOT_EXPENSE`, `CROSS_SHEET_DUPLICATE_REVIEW`, dan `NON_FARM_REVIEW` dari beban operasional bersih.
