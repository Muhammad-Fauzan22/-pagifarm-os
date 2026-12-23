# HANDOFF
Tanggal: 23 Desember 2026 | Agen: Claude | Versi: 2.2.5 + Batch36 tahap awal (versi belum dinaikkan) | Branch: feature/invoice-builder
Baseline: commit "chore: baseline PagiFarm OS v2.2.5 Batch35" di main lokal. Riwayat lama 0124b92 tidak ada dalam paket. Muhammad menyatakan folder ini versi terbaru.

## Perubahan
- Model dokumen tunggal `src/domain/invoiceDocument.ts`; angka hanya dari Invoice/SalesOrder/TrainingBooking.
- PDF A4 vektor `src/services/reporting/invoicePdf.ts`: penjualan, gabungan, pemesanan, DP, pelunasan. `printInvoice.ts` kini menerima satu objek input.
- Invoice booking menampilkan rincian item (sebelumnya kosong). Tombol Invoice / DP / Pelunasan di Booking & agenda.
- Mode demo: tombol Pemasok dan Barang ditampilkan dan disimpan lokal lewat `demoMasterCreateEngine.ts` (terpisah agar bundle Edge tidak berubah).
- Contoh PDF: `scripts/qa/invoice-samples.ts`, fixture sintetis di `tests/fixtures/invoices.ts`.

## Belum selesai
- Feedback visual Najwa; nomor invoice ramah cetak (INV-T/INV-G masih memakai UUID); rekening, kontak, dan penandatangan di Pengaturan (rekening sementara ada di `src/domain/invoicePayment.ts`, nama bank belum diberikan).
- Editor tabel, merge/unmerge, template/versi, DOCX.
- papaparse dinaikkan ke 5.7.2 dan fflate ke 0.8.4 untuk menutup temuan `npm audit`.

## Produksi
Tidak ada push, deploy, migrasi, atau perubahan database.
