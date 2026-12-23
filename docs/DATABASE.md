# Dokumentasi Database & Migrasi Supabase

## Catatan Penting Akses Repositori
Berkas referensi `docs/schema-initial.sql` dari repositori privat `Muhammad-Fauzan22/-pagifarm-os` (branch `pilot/dashboard-01`) **tidak dapat diakses** dari lingkungan pengembangan ini. Seluruh migrasi di bawah ini bersifat **aditif**, menggunakan `CREATE TABLE IF NOT EXISTS`, dan **belum dieksekusi** ke database produksi mana pun.

## 9 Tabel Inti Referensi (Dipertahankan)
1. `staff_profiles`
2. `growing_areas`
3. `crop_varieties`
4. `planting_cycles`
5. `monitoring_logs`
6. `harvest_records`
7. `incidents`
8. `incident_history`
9. `cash_transactions`

## Urutan Penerapan Migrasi Aditif
1. `supabase/migrations/0001_pagifarm_extensions.sql` — Menambahkan tabel persemaian, tugas, persediaan, pembelian, pengemasan, pelanggan, penjualan, faktur, pembayaran, akun kas, audit log, dan pengaturan.
2. `supabase/migrations/0002_rls_and_functions.sql` — Mengaktifkan *Row Level Security* (RLS) berbasis `public.get_active_staff_role()` dengan prinsip *least-privilege*.

## Diagram Relasi Ringkas (Mermaid)
```mermaid
erDiagram
  growing_areas ||--o{ planting_cycles : "ditempati"
  crop_varieties ||--o{ planting_cycles : "snapshot parameter"
  planting_cycles ||--o{ harvest_records : "menghasilkan"
  harvest_records ||--o{ packing_batches : "dikemas menjadi"
  growing_areas ||--o{ monitoring_logs : "diinspeksi"
  growing_areas ||--o{ incidents : "memiliki temuan"
  incidents ||--o{ incident_history : "riwayat status"
  inventory_items ||--o{ inventory_movements : "buku besar stok"
  customers ||--o{ sales_orders : "memesan"
  sales_orders ||--|| invoices : "menerbitkan"
  invoices ||--o{ payments : "dibayar"
  financial_accounts ||--o{ cash_transactions : "saldo kas"
```

## Prosedur Pemulihan
Sebelum menerapkan migrasi pada proyek Supabase aktif, lakukan *database backup* dari dasbor Supabase dan uji terlebih dahulu pada proyek *staging*.
