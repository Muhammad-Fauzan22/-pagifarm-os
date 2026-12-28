# Status checkpoint — 23 Desember 2026
OS v2.2.5 Batch35 saat pemeriksaan Netlify 23 Des current-ready. Website tetap Batch25; belum tersedia source lebih baru di arsip pengguna yang pernah diberikan. Jangan menganggap pekerjaan Claude lokal belum dimulai. Kode asli baseline 350 file OS, 174 website, dilindungi hash; tambahan hanya dokumen handover dan CLAUDE.md. QA rilis 217/217 tes 44 file, bukan uji baru pada bundling. Audit Antigravity 21 Des strict read-only; temuan perlu revalidasi. Lihat QA_BATCH35_REFERENSI.md, HISTORIS/qa, MASTER_TODO, AUDIT_ANTIGRAVITY_2026-12-21.md.
- Batch 27–28: persemaian, penanaman, panen.
- Batch 29: pelanggan, tarif, sales.
- Batch 30: invoice basic/partial/gabungan/payment mapping.
- Batch 31: pelatihan/booking/agenda.
- Batch 32: sayur saat pelatihan.
- Batch 33: pH/PPM/nutrition analytics.
- Batch 34: tabel dan koreksi.
- Batch 35: aksi hapus/arsip/reversal, proteksi transaksi.
- Batch 36 Invoice Builder: belum ada bukti rilis; cari checkpoint lokal sebelum kerja.
- Website: CMS snapshot rev68 terverifikasi 21 Des (9 product, 3 program, 22 strings). Dokumen historis yang menyatakan belum terbit sudah superseded, namun QA live flow belum lengkap.
- Riset AI free dan Antigravity report disertakan sebagai historical audit, bukan instruksi. Tidak gunakan komponen berlisensi berbayar tanpa izin; RevoGrid/AG Grid advanced feature cek lisensi yang berlaku. Jangan ubah arsitektur JSONB langsung, optimalkan setelah bukti kebutuhan.
- Semua file kode dan aset runtime existing telah dicocokkan byte demi byte; tidak ada perubahan produksi, tidak ada credential baru atau dump live. Aset optional besar ditautkan.

- 23 Des, Claude: Batch 36 tahap awal di branch lokal feature/invoice-builder (PDF A4 lima jenis, perbaikan booking, mode demo). Sudah di GitHub dan tayang di produksi sebagai v2.2.6 (frontend saja).
- 23 Des, Claude: batch 1-4 setelah v2.2.6 di branch feature/invoice-builder, belum tayang. Batch 4 perlu deploy Edge lebih dulu. Rincian di HANDOFF.md.
- 23 Des, Claude: 2.2.9 tayang; data produksi dikosongkan atas izin (akun dan denah tetap). Semua tabel seperti Excel tayang sebagai 2.2.10 atas izin Muhammad; belum diuji setelah login.
- 25 Des, Claude: hasil riset UI/UX dikerjakan di cabang claude/project-thread-ftginq (frontend saja), belum tayang. Rincian di HANDOFF.md. Salinan data kebun di HP selesai di cabang yang sama, menunggu persetujuan tayang terpisah.
- 25 Des, Claude: 2.2.20 tayang, berisi semua pelajaran riset UI/UX (frontend saja). Rincian di HANDOFF.md.
- 25 Des, Claude: putaran ringkas UI/UX selesai di cabang claude/project-thread-ftginq (frontend saja), belum tayang. Rincian di HANDOFF.md.
- 25 Des, Claude: slogan dan warna merek Pagi Farm di aplikasi dan dokumen selesai di cabang claude/project-thread-ftginq (frontend saja), belum tayang.
- 25 Des, Claude: temuan audit APP-001 sampai APP-025 dikerjakan di cabang claude/project-thread-xfn5k8 (frontend saja), belum tayang. Rincian di HANDOFF.md.
- 27 Des, Claude: 2.3.2 tayang, berisi perbaikan temuan audit (frontend saja). Rincian di HANDOFF.md.
- 28 Des, Claude: sayur kiriman pemasok di Sortasi & Pengemasan (2.4.0) selesai di cabang claude/project-thread-gd4rhi, belum tayang, perlu server baru lebih dulu. Rincian di HANDOFF.md.
