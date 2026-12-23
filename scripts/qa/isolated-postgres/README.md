# QA PostgreSQL terisolasi — Batch 10
Tidak memerlukan koneksi Supabase. Fixtures sintetis in-memory; tidak mengakses data produksi.
Dari direktori ini, jalankan:
```sh
npm ci
node test-cms.mjs ../../..
node test-security.mjs ../../..
```
PGlite (PostgreSQL WASM) bukan pengganti smoke Supabase staging; jalankan pula SQL rollback
pada proyek staging yang telah diverifikasi setelah persetujuan deployment.
Chromium runtime opsional melalui paket yang dipin:
```sh
node --input-type=module -e 'import chromium from "@sparticuz/chromium"; console.log(await chromium.executablePath())'
```
Pass path hasilnya melalui PF_CHROMIUM_EXECUTABLE ke skrip QA browser OS dan website.
