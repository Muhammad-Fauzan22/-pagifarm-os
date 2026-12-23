# Batch36 — Invoice Builder (prioritas aplikasi)

## Arahan pemilik
Template 2 DOCX dan 3 gambar 21 Des 2026. Dua DOCX adalah pemesanan dan pelunasan kunjungan edukasi. Gambar tambahan sebagai referensi tipe Hydroponic Store/delivery dan Outing Class/Agro-Education/booking-DP. Gunakan DOCX anonimisasi untuk layout; contoh asli ada di arsip privat. Jangan gunakan identitas, tarif, nomor invoice, rekening, kontak contoh sebagai data produksi.

## Desain yang disarankan (usulan, belum implementasi)
- Pisahkan InvoiceRecord finansial dari InvoiceDocumentTemplate, DocumentLayout, draft presentation; stable IDs ke invoice/booking/order. Total/saldo berasal dari business engine dan order snapshots, bukan angka editor yang membukukan transaksi.
- Tipe penjualan/pengiriman, invoice gabungan, booking edukasi, DP, pelunasan. Field nomor invoice, tanggal/jatuh tempo, waktu/tanggal kunjungan, status bayar, billed-to, item/paket, qty/unit, unit rate, subtotal, diskon/ongkir, DP, dibayar, saldo, benefit, catatan, detail pembayaran dan tanda tangan sesuai template.
- Editor spreadsheet: tambah/hapus/duplikasi baris, tambah/hapus kolom pada tabel tertentu, lebar/urutan, merge/unmerge sel aman pada tabel presentasi. Stable ID, row/colspan, cegah overlap dan merge kolom hitung. Nilai transaksi resmi tetap terstruktur/read-only. Mobile edit, undo/reset draft, autosave/error states, preview awal.
- Template per tipe, revision/version dan snapshot; role existing. Perubahan presentasi tidak mengubah nilai historis. Jika perlu schema baru, migration additive dan diuji; tidak apply otomatis.
- PDF A4: font terbaca, margin, logo/aspek rasio, header tabel berulang, wrapping, page break, footer/total tidak terpotong, nomor halaman. Gunakan jsPDF/AutoTable bila cocok, bukan semata screenshot raster. DOCX editable dengan tabel/merge, ukuran halaman, borders dan repeat headers. Dependency baru beralasan dan lockfile.
- Preview awal dari fixture sintetis; dua output dari data/layout terstruktur sama. Bandingkan visual, jangan klaim lulus tanpa melihat/tes.

## Source entrypoints
src/services/reporting/printInvoice.ts (PDF basic line-by-line), src/features/receivables/InvoiceTools.tsx, ReceivablesPage.tsx, sales, training, src/types/entities.ts, domain/calculations.ts, commerceV2.ts, repositories/local dan server/api.mjs. Cari export terkait dan tes. Jangan membuat invoice terpisah dari transaksi.

## Acceptance criteria
- 1, 20+, 100 item/multipage, alamat/benefit panjang, Rupiah ID, kg/pack, diskon, ongkir, DP, partial, invoice gabungan; subtotal/pembayaran/sisa konsisten engine. Contoh sintetis 83 pack x 250g = 20,75kg; Rp373.500 - Rp300.000 = Rp73.500.
- Add/delete row/column per section, merge/unmerge tanpa overlap, save/reload, cancel tanpa merusak posted invoice, Owner/Manager/Finance sesuai aturan existing, akses tanpa session ditolak.
- PDF A4 teks tajam, tabel tidak overlap/terpotong, header ulang, logo/footer benar, tanpa halaman kosong berlebihan. DOCX dibuka dan diedit dengan Word/LibreOffice. Simpan sampel sintetis kedua format.
- typecheck/lint/test/build/Edge build bila terkait; QA manual HP/desktop. Keluarkan changelog, status, test evidence, preview, source. Jika tidak dapat menjalankan QA tandai belum diuji.
