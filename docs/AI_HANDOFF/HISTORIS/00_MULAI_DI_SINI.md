# PAGIFARM — HANDOVER GEMINI HELIUM
Checkpoint 21 Desember 2026 WIB • OS v2.2.5, Batch 35.

## Tujuan dan cara pakai
Lanjutkan aplikasi operasional PagiFarm OS yang sudah ada, bukan membangun ulang. Pemilik ingin aplikasi benar-benar siap kerja terlebih dahulu, dengan preview awal untuk feedback. Website ditahan. Invoice Builder adalah pekerjaan berikutnya setelah tindakan hapus/arsip/koreksi pada Batch35.
1. Ekstrak ZIP 01 dan 02 ke folder kerja yang sama. Baca 00_MULAI_DI_SINI, 01_PROMPT_GEMINI_HELIUM, 02_PROJECT_STATUS, 03_TEKNIS_DAN_ALUR, 04_INVOICE_BUILDER_SPEC, Struktur_Menu dan QA Batch35. Kode kanonik di pagifarm-os/.
2. ZIP 03–04 adalah rujukan website, ditahan sampai OS siap. ZIP 05 adalah arsip PRIVAT pemilik; buka lokal, unggah hanya bagian yang benar-benar diperlukan dan diizinkan. Jangan unggah data pelanggan, nomor rekening, transaksi finansial, atau key API ke chat jika tidak dibutuhkan.
3. Baca source aktual, schema/migration, test, docs, package.json dan lockfile. Dokumen lama adalah maksud awal dan riwayat, bukan kontrak kondisi saat ini. Gunakan baseline terbaru.
4. Jika Helium tidak bisa mengekstrak ZIP, ekstrak sendiri dan unggah dokumen inti lalu source relevan; jika tidak bisa test terminal, jangan klaim lulus. Hasilkan source ZIP lengkap atau unified diff dengan petunjuk test Windows.
5. Simpan PROJECT_STATUS.md + changelog + QA report sesudah setiap milestone agar ChatGPT dapat melanjutkan tanpa mengulang audit.

## Otoritas sumber
- QA Batch35: v2.2.5 commit 0124b92, Netlify publish 6b29096458b96a81001111c9, Supabase pagifarm-api v18 aktif, tidak ada migrasi batch ini, 217/217 tes pada 44 file lulus pada laporan saat rilis. Bukan bukti transaksi produksi atau UI pengguna lulus.
- Website: Batch25 commit 148d17a, deploy 6b2866409d23f28a3c825141. Website tidak diubah pada Batch35. Source Batch25 yang disertakan khusus website, bukan OS lama.
- URL aplikasi https://pagifarm-os.netlify.app/ dan website https://pagifarm-living-experience.netlify.app/; pertahankan proyek dan domain yang sama.
- Tidak ada perubahan produksi saat bundling. Akses backend tidak disediakan di paket.

## Aturan kritis
Tidak ada hardcode data keuangan, stok, harga, kontak, testimoni atau kapasitas palsu. Jangan mencampur demo dengan produksi. Jangan jalankan ulang SQL lama (terutama reset operational, rollback staging, seed, restore). Pengujian staging dengan fixture sintetis; migration baru additive, idempotent, diuji, rollback dan persetujuan sebelum production. Jangan hapus pengguna, saldo, transaksi posted, log audit atau master yang dirujuk; gunakan koreksi/reversal. Validasi role di backend, bukan hanya menu. Owner/Manager mengelola draf CMS sesuai izin aktual, hanya Owner menerbitkan. Website membaca data publik yang sudah terbit, bukan data internal. Jangan deploy produksi tanpa persetujuan. UI mobile/desktop, tabel seperti spreadsheet dengan aksi kanan, Enter simpan/Escape batal; metrik dan audit read-only.
