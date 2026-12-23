# HANDOFF
Tanggal: 23 Desember 2026 | Agen: Claude | Versi: 2.2.6 (Batch36 tahap awal) | Branch: feature/invoice-builder
Baseline: commit "chore: baseline PagiFarm OS v2.2.5 Batch35" di main lokal. Riwayat lama 0124b92 tidak ada dalam paket. Muhammad menyatakan folder ini versi terbaru.

## Perubahan
- Model dokumen tunggal `src/domain/invoiceDocument.ts`; angka hanya dari Invoice/SalesOrder/TrainingBooking.
- PDF A4 vektor `src/services/reporting/invoicePdf.ts`: penjualan, gabungan, pemesanan, DP, pelunasan. `printInvoice.ts` kini menerima satu objek input.
- Invoice booking menampilkan rincian item (sebelumnya kosong). Tombol Invoice / DP / Pelunasan di Booking & agenda.
- Mode demo: tombol Pemasok dan Barang ditampilkan dan disimpan lokal lewat `demoMasterCreateEngine.ts` (terpisah agar bundle Edge tidak berubah).
- Contoh PDF: `scripts/qa/invoice-samples.ts`, fixture sintetis di `tests/fixtures/invoices.ts`.

## Belum selesai
- Feedback visual Najwa; nomor invoice ramah cetak (INV-T/INV-G masih memakai UUID); rekening, kontak, dan penandatangan di Pengaturan (rekening sementara ada di `src/domain/invoicePayment.ts`).
- Editor tabel, merge/unmerge, template/versi, DOCX.
- papaparse dinaikkan ke 5.7.2 dan fflate ke 0.8.4 untuk menutup temuan `npm audit`.

## Produksi
Frontend 2.2.6 tayang di pagifarm-os.netlify.app, 23 Des 2026, atas izin Muhammad. Deploy Netlify 6b2bcdf409f468a2a6762025 dari commit 98e53e5; sebelumnya 6b29096458b96a81001111c9 (2.2.5). Edge API tetap v18, tanpa migrasi atau perubahan database.
- Environment `VITE_*` tidak tersedia pada build Netlify (deploy 6b2bcd445feb207621260034 gagal, tidak tayang). Rilis memakai salinan sementara dengan `.env.production` berisi nilai publik yang sama dengan aplikasi sebelumnya. Sebaiknya atur variabel itu di Netlify.
- Staging Edge v4 belum mengenal booking dan faktur gabungan.
