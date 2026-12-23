# Changelog — Foundation Batch 01 (19 Desember 2026)
## Added
- Monitoring V2: pH, PPM sebelum/sesudah, nutrisi, pH Up/Down dalam mL; null/zero dibedakan, kondisi tak diketahui, data historis tetap asli.
- Domain schema dan validation, penyimpanan atomik plus audit, versi command backend baru dan build edge.
- Form reusable di monitoring dan denah, serialisasi laporan Excel/PDF/CSV ZIP, chart fase terpisah di dashboard/laporan, 18 pengujian otomatis tambahan.
- Script smoke browser lokal opsional; dokumentasi checkpoint.
## Fixed
- Lockfile npm tidak lengkap untuk testing-library peer deps; npm ci dapat berjalan.
- jsPDF 4.2.0 → 4.2.1; audit ulang tidak menemukan critical. High/moderate lain menunggu perbaikan dependency.
- Pesan error monitoring difokuskan/di-scroll agar terbaca pada HP; form baru direset antarsesi, duplicate area/hari/shift ditolak atomik.
- Tidak lagi memberi status pompa/tanaman/air positif saat tidak diperiksa; tidak mengarang jam backdate.
- Laporan PDF memakai tanda pemisah awal/akhir yang kompatibel font bawaan.
## Changed deliberately
- Lampiran monitoring baseline ternyata tidak menyimpan file; ditandai belum tersedia sampai upload aman dibuat.
- Tidak mengubah routing, modul History, SQL terdahulu, sembilan workbook, data asli, atau katalog publish.
## Release gate
- Kandidat lokal; tidak rilis/merge/push/deploy. Lihat QA dan daftar pekerjaan berikutnya.
