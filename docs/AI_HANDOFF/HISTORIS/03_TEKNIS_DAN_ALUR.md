# Arsitektur aktual dan peta teknis

## OS v2.2.5
React 18.3, TypeScript 5.6, Vite 6.4.6, Tailwind 3.4, React Router 7.18.8, Supabase JS 2.47+, TanStack Query, Dexie/IndexedDB, Zod 4.6.7, Recharts, jsPDF 4.2.1/AutoTable 5.0.7, papaparse, write-excel-file, fflate. Node >=20 (Netlify Node 22). package.json/lockfile mengalahkan versi dependency dokumen lama.
- src/app/providers/AppContext.tsx, layouts/AppLayout.tsx, router/AppRouter.tsx: shell, session/role/mode, navigation, lazy route.
- src/features: domain UI; src/components/ui: InlineEditableCell, RowActionButton, ManagedRemoveButton, RemoveOperationalButton, design tokens; pertahankan struktur.
- src/types, src/domain (pure rules), src/repositories/local (Dexie, engine, audit), src/repositories/cloud (client), src/repositories/supabase (boundary); src/lib/env.ts, modeGuard.ts, supabase.ts: config/guard.
- server/api.mjs, server/cmsMedia.mjs, scripts/build-edge.mjs → supabase/functions/pagifarm-api/index.js (cek build script, jangan patch generated Edge tanpa source). supabase/migrations + handoff SQL + tests; jangan otomatis menjalankan semua skrip historis.
- src/services/reporting: PDF/XLSX/invoice; src/features/receivables/InvoiceTools.tsx dan ReceivablesPage.tsx; sales/training, types/entities.ts, calculations, commerceV2 dan finance engines untuk Batch36.
- Offline/demo bukan fallback palsu produksi. public/sw.js, scripts/precache.mjs, release-policy.json: PWA minimum 2.1.4 sesuai checkpoint. Netlify SPA dist, redirects, CSP, noindex internal. .env.example hanya nama konfigurasi; secret di dashboard oleh pemilik, tidak di prompt atau client.

## Aliran dan invariant
1. Komoditas + layout fisik → Persemaian (tanggal, batch, baki/lot/PIC) → Penanaman (asal, jumlah aktual, meja, kapasitas, siklus) → Estimasi (parameter terbukti) → Realisasi panen (A+B+reject = bruto, A+B layak jual) → Sortasi/Pengemasan → stok/pesanan. Meja fisik tetap ada walau siklus kosong; baki tidak sama dengan jumlah bibit.
2. Monitoring per meja/siklus: pH dan PPM awal/akhir terpisah, nutrisi/pH up/down mL, waktu aktual; EC tidak sama PPM. Kosong bukan nol. Analisis lingkungan hipotesis, bukan fakta tanpa catatan.
3. Persediaan + pembelian → penerimaan → utang/pelunasan sesuai tipe dan rekening. Tidak double count, saldo negatif atau silent overwrite; arsip master yang dirujuk, cancel draft, reversal posted.
4. Pelanggan + tarif unit/komoditas → sales order (snapshot tarif, gram pack, kg) → invoice → piutang → pembayaran → kas. Partial payment, invoice gabungan unik, tidak menagih dua kali, idempotency; akun kas sesuai metode aktif.
5. Master paket → booking pelatihan (jadwal, peserta, pendamping, DP, tenggat, fasilitas) → agenda, invoice/piutang, pembayaran → terlaksana, beban, laba, bagi hasil. Sayur pelatihan 250g/pack menurunkan sisa estimasi dan pemasukan masing-masing sekali.
6. CMS: OS sumber tunggal draf/media/teks/menu/placement/preview; revision publik atomik; hanya Owner menerbitkan. Website anon membaca hanya publikasi. Hide/withdraw tidak hapus histori atau transaksi; tidak membuka stok gudang internal, finance/customer.
7. Master sah boleh dipulihkan dari referensi terverifikasi; arsip Excel bukan transaksi aktif. Cegah reimport transaksi historis, pertahankan pengguna lama. Jangan menebak harga, jumlah, kapasitas, nomor telepon, testimoni atau kontak.

## Lokal Windows/terminal (jika Helium tersedia)
Dari pagifarm-os: npm ci; npm run typecheck; npm run lint; npm test; npm run build:edge; npm run build; npm run dev. Salin .env.example menjadi .env.local, gunakan demo lokal dengan fixture sintetis. Staging terpisah dengan akun tes. Command ini panduan, bukan bukti sudah dijalankan. Jika tidak tersedia terminal, sediakan patch dan petunjuk manual. Jangan memasukkan secret dalam prompt.
