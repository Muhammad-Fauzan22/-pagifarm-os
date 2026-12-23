# QA Report — PagiFarm OS Foundation Batch 01
**19 Desember 2026 WIB.** Status: build dan QA lokal berhasil, **bukan persetujuan rilis produksi**.

| Pemeriksaan | Hasil aktual |
|---|---|
| Baseline typecheck/lint | PASS |
| Baseline Vitest | 106/106, 21 suites |
| npm ci awal | GAGAL: 7 paket transitive Testing Library tidak tercantum |
| npm install & npm ci --offline | PASS, lockfile direkonsiliasi, 597 packages pada instalasi saat itu |
| npm ci --offline --dry-run setelah update patch jsPDF | PASS |
| TypeScript dan ESLint (final) | PASS; typecheck merupakan bagian dari tsc -b && vite build |
| Vitest (final) | PASS, 124/124 pada 23 suites (+18 cases) |
| npm run build:edge + node --check | PASS, bundle baru lokal (tidak dipasang remote) |
| npm run build | PASS, Vite 5.4.21; warning ExcelJS chunk ~938.57 kB / 271.04 kB gzip |
| Browser Chromium lokal lewat Playwright | PASS (setup akun demo sementara, login/setup, form monitoring, reload data, peta kebun, laporan). Zero pageerror pada skenario final. Tidak mengakses domain luar. |
| Layout monitoring 360/390/430/768/1280 CSS px | PASS, document horizontal overflow 0 pada kelima lebar; bukan pengujian semua halaman atau device fisik |
| Export | PASS, browser menghasilkan blob XLSX, PDF, ZIP; dibaca dengan openpyxl, zipfile/csv dan pdftotext. Header dan angka test sesuai. |
| Database produksi, cloud auth, RLS, edge deploy | NOT RUN (tidak diizinkan untuk batch lokal); tidak ada write. |
| Real device, Safari, full PWA offline, seluruh modul | NOT RUN; baseline automated coverage bukan E2E seluruh aplikasi. |

## Skenario monitoring yang diperiksa
- Data uji sintetis hanya pada instance demo lokal: B2 pH 6.2 → 6.4; PPM 780 → 920; nutrisi 12 mL; Up 0; Down null; delta 0.2 dan 140. Tidak menjadi data operasional.
- XLSX: 17 kolom, row B2 angka persis, Up tersimpan angka 0, Down kosong, source Aplikasi v2. CSV ZIP: field sama, checksum CRC valid. PDF: hasil ekstraksi teks menampilkan B2, 6.2 / 6.4, 780 / 920, 12 / 0 / —. Panah Unicode sebelumnya korup di PDF; dipatch separator slash dan export diuji ulang.
- Peta kebun: B3 simulasi input pH sebelum 6.25, sesudah 6.5; berhasil tersimpan dan tampil pada ringkasan.
- Unit/integration IndexedDB: invalid number/NaN/Infinity/negative/string/forged input, pH >14, blank/zero, decimal koma, missing field, min observasi, tanggal invalid/future, historical values, independent chart phase averages, delta, duplicate concurrent same area/day/shift, provisional area, audit record, backdate tanpa jam palsu.
- Browser awal gagal karena launcher Chromium sistem tidak memiliki executable lengkap, diganti runtime lokal Chromium; masalah setup test race diperbaiki dengan menunggu akun selesai; duplicate A1 demo terdeteksi dan ditolak, skenario valid memakai B2. Chrome download event headless tidak dijadikan bukti unduhan OS; blob dari browser diverifikasi langsung melalui test instrumentation.
- Script smoke opsional `scripts/qa/monitoring-smoke.mjs` menggunakan `PF_PLAYWRIGHT_MODULE` (module path bila Playwright dipasang terpisah) dan `PF_CHROMIUM_EXECUTABLE` bila perlu. Preview harus berjalan di `http://127.0.0.1:4173` mode demo. Tidak diarahkan ke production. Semua output test temp, bukan bagian dari ZIP source.

## Keamanan dependensi: npm audit --omit=dev
Audit pertama: 12 paket terpengaruh (1 critical, 4 high, 7 moderate).
Patch terarah jsPDF 4.2.0 → 4.2.1; hasil audit ulang: 11 paket terpengaruh (0 critical, 4 high, 7 moderate). Bukan jaminan keamanan menyeluruh.
Residual high dilaporkan pada `exceljs` (rantai unzipper), `unzipper`, `react-router`, `zod`. Moderate terkait archiver/archiver-utils/glob/react-router-dom/rimraf/uuid/zip-stream. Perbaikan yang disarankan npm untuk sebagian memerlukan perubahan mayor atau downgrade yang berpotensi merusak fitur; tidak menjalankan npm audit fix --force. Perlu batch dependency terpisah dan pengujian API/route/import-export sebelum produksi. Dev dependencies tidak termasuk perintah audit ini. Peringatan deprecation beberapa transitif, ESLint 8, Recharts 2 dicatat sebagai utang teknis; tidak mengubah stack mayor.
- Bukti versi baru ada di package.json/package-lock.json; audit metadata aktual saat checkpoint.
- Bundle ExcelJS besar lazy-loaded ketika ekspor; optimasi PWA precache/bundle di batch performa berikutnya.
- Tindakan rilis: backup & validasi permission/role, staging dan data sintetis, uji server command, pastikan credential mode benar, baru review produksi.

## Proteksi ruang lingkup
Tidak ada perubahan API/database/Netlify aktif, tidak push repo remote, tidak memasukkan raw workbook, seed data operasional nyata, atau screenshot akun dalam source archive. Mode demo lokal adalah lingkungan pengujian. Source kandidat harus diuji staging dengan autentikasi nyata dan data uji sebelum deploy.
