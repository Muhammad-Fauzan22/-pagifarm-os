# Desain Outbox Sync (`syncQueue`) & Evaluasi Bundle `exceljs`

## 1. Verifikasi Bundle `exceljs` dan `jspdf`
- `src/services/reporting/exportExcel.ts:24` sudah memakai `await import('exceljs')` (dynamic import).
- `src/services/reporting/exportPdf.ts:18-19` sudah memakai `await import('jspdf')` dan `await import('jspdf-autotable')`.
- Hasil build `vite build` membuktikan keduanya terpisah ke chunk tersendiri (`exceljs.min-*.js` 938 kB, `jspdf.es.min-*.js` 357 kB) dan **tidak masuk ke chunk awal** (`index-*.js` 372 kB / gzip 101 kB).
- Opsi optimasi lanjutan bila ingin mengurangi ukuran unduhan ekspor XLSX: ganti `exceljs` dengan `write-excel-file` atau `fflate`-based writer di Web Worker untuk ekspor tabel sederhana (menghemat ~800 kB saat tombol Ekspor Excel ditekan), sambil mempertahankan format header & kolom `id-ID`.

## 2. Rancangan Outbox Sync Memakai `db.syncQueue`
Status saat ini: tabel `syncQueue` sudah dideklarasikan di `src/repositories/local/db.ts` namun belum diaktifkan (tidak ada sinkronisasi offline otomatis).

### Prinsip Desain (Belum Diimplementasikan)
1. **Satu transaksi lokal atomik:** setiap mutasi pengguna menulis ke tabel domain + menambah item outbox ke `syncQueue` dengan `idempotencyKey` (UUID v4) di dalam `db.transaction('rw', ...)`.
2. **Urutan pengiriman (FIFO per dependensi):**
   - `PENDING_SYNC` diproses berurutan berdasarkan `createdAt`, dengan prioritas entitas induk lebih dulu (`planting_cycles` → `harvest_records` → `inventory_movements` / `sales_orders` → `payments` → `cash_transactions`).
3. **Penanganan konflik (bukan *last-write-wins* untuk keuangan/stok):**
   - **Transaksi uang (`payments`, `cash_transactions`) & stok (`inventory_movements`):** bersifat *append-only* + *idempotent* berbasis `idempotencyKey`. Jika konflik nominal/saldo terdeteksi di server, item ditandai `CONFLICT` dan masuk antrean rekonsiliasi manual untuk `OWNER`/`FINANCE` — tidak pernah ditimpa diam-diam.
   - **Data deskriptif (`monitoring_logs`, `notes`, `tasks`):** dapat memakai `updatedAt` + `version` (optimistic locking) dengan dialog resolusi bila bentrok.
4. **Retry & Backoff:** gagal jaringan sementara masuk `FAILED` dengan `retryCount` + *exponential backoff*; kegagalan validasi bisnis (4xx) langsung berhenti di `CONFLICT` agar tidak mengulang tanpa batas.
5. **Cara uji offline:** matikan koneksi di DevTools (`Network → Offline`), lakukan monitoring + panen, pastikan `syncQueue` bertambah `PENDING_SYNC`, hidupkan kembali koneksi, verifikasi antrean terkirim tepat sekali dan status berubah ke `SYNCED` (termasuk setelah refresh halaman).
