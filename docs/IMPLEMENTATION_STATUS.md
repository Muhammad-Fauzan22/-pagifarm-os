# Status Implementasi PagiFarm OS (v1.4)

| Modul / Area | Status | Catatan Jujur |
|---|---|---|
| **Peta Kebun Interaktif Bogor** | Selesai (Lokal) | 52 meja produksi, 2 meja semai (`B7–B8`), 11 fasilitas, `39.724` lubang, 4 mode tampilan (`Status`, `Kapasitas`, `Denah asli`, `Daftar`), `Denah Kebun.jpg`, editor verifikasi meja khusus `OWNER`/`MANAGER` |
| **Autentikasi Mode Lokal** | Dikeraskan (Lokal) | Token sesi acak 32-byte divalidasi di IndexedDB (`authSessions`, 12 jam sliding); pointer token disimpan di `localStorage`, PBKDF2-HMAC-SHA256 600.000 iterasi (fail-closed), lockout *exponential backoff*, layar **Siapkan Akun Pemilik** tanpa kata sandi bawaan di repo |
| **Otorisasi Rute & Transaksi** | Dikeraskan (Lokal) | Seluruh rute di `AppRouter.tsx` dibungkus `<RequirePermission>` via `ROUTE_PERMISSIONS`; `assertPermission` ditambahkan pada mutasi stok, pembayaran, verifikasi meja, dan manajemen pengguna |
| **Integritas Transaksi Uang & Stok** | Dikeraskan (Lokal) | Pembacaan & penulisan disatukan pada `recordCustomerPaymentTx`/`recordInventoryMovementTx`, counter atomik `db.counters`, `idempotencyKey` UUID, validasi `Number.isSafeInteger`/`Number.isFinite`, serta penghapusan silent clamping pada `createSalesOrderTx` dan `calculateRemainingActivePlants`. (Catatan: beberapa `Math.max(0, ...)` non-uang masih ada untuk tampilan UI dashboard, seed pengemasan, dan batas minimum zoom peta.) |
| **Header Keamanan & PWA** | Selesai | CSP ditambahkan di `netlify.toml`, Service Worker v2 (`network-first` navigasi + cache khusus aset statis), `Mulai-PagiFarm.bat`/`.sh` menjalankan hasil build (`vite preview`) |
| **CI GitHub Actions** | Siap Pakai | `.github/workflows/ci.yml` (`npm ci`, `typecheck`, `lint`, `test`, `build`, `npm audit`) |
| **Migrasi Supabase RLS** | Berkas Siap (Belum Diuji Live) | `0003_rls_hardening.sql` menutup celah 7 tabel tanpa policy, memisahkan policy per operasi, memakai `(SELECT public.get_active_staff_role())`, `search_path = ''`. Belum dijalankan pada database Supabase mana pun |
| **Mode Produksi Supabase Frontend** | Fail-Closed (Belum Terhubung) | Saat `VITE_DATA_MODE=supabase`, `AppRouter` dan `AppContext` memblokir seluruh akses Dexie dan menampilkan layar "Mode Produksi Belum Tersedia" (tanpa *silent fallback*). |
| **Upgrade Mayor Dependensi** | Belum Dikerjakan | `npm audit --omit=dev` melaporkan 14 kerentanan (1 critical jsPDF Node build, 6 high, 7 moderate). Perlu dinaikkan di lingkungan dengan akses registry & uji regresi ekspor |

## Batasan Keamanan Mode Lokal
Aplikasi mode lokal menyimpan seluruh data di browser perangkat pengguna (**IndexedDB**). Pemisahan peran, token sesi, dan PBKDF2 membantu mencegah akses tidak sengaja dan pemalsuan kasual, **namun tidak aman terhadap seseorang yang memegang akses fisik penuh atau DevTools pada perangkat tersebut**. Untuk penggunaan tim lintas perangkat dengan perlindungan data kas dan piutang yang sesungguhnya, hubungkan ke backend **Supabase** dengan RLS aktif.
