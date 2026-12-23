# PagiFarm — Catalog & Click-to-Edit CMS Addendum
**Tanggal:** 19 Desember 2026 (WIB)  
**Status:** sumber resmi pemilik yang diterima, draf handoff; BELUM dimigrasikan atau dipublikasikan.  
**Relasi:** melengkapi PagiFarm_Digital_Ecosystem_Architecture_and_Requirements_2026-12-19.md dan Alignment Addendum; tidak mengganti arsitektur 5 tabel, runtime OS, data operasional, atau fitur lain.

## 1. Isi paket dan bukti
- `catalog_seed.draft.json`: 9 produk/kemasan dengan harga katalog IDR integer dan harga pembanding; 3 program unik lengkap manfaat, batas peserta, durasi, riwayat penawaran, caption; 13 kandidat identitas logo dan kandidat kontak. ID sumber stabil untuk staging, BUKAN ID master OS yang telah dikonfirmasi. Semua draf.
- `asset_manifest.json`: pemetaan 20 nama file unggahan ke nama yang jelas, dimensi, tipe, SHA-256, alt dan key penyimpanan usulan. 19 unik; poster pelanggan kedua adalah duplikat byte-identik. Semua byte gambar dipertahankan, tanpa crop/generatif/perubahan desain.
- `assets/`: 20 file asli, nama dinormalisasi; 9 produk, 5 gambar program (1 private, 2 Soy, 2 purnabakti), 2 logo boards (duplikat), 4 tangkapan layar bukti harga/keterangan. Screenshot katalog hanya bukti internal, bukan gambar produk di website.
- `source_captions.txt`: caption pengguna termasuk duplikasi purnabakti dipertahankan (normalisasi spasi). `products_review.csv`: review harga/berat, bukan import transaksi.
- `IMPLEMENTATION_PLAN.md`: persyaratan pengembangan tambahan CAT-01–CAT-12.

## 2. Penempatan konten dan mapping
| Komponen/route | Penempatan | Sumber & perilaku |
|---|---|---|
| HomePage — hero/produk pilihan | Visual produk unggulan | Pilih produk dari entitas yang sudah dipublish lewat placement, bukan gambar/nama/harga terpisah. Hero menggunakan aset resmi pilihan admin; jangan menjadikan mockup kemasan satu-satunya foto latar. |
| ShopPage | HydroFresh / Sayuran Segar | Grid foto persegi, nama, berat, harga yang sah, harga pembanding bila berlaku, status ketersediaan. Filter data-driven kategori Sayuran Daun, Selada, Kale, Herbs (usulan), bukan grup terpisah jika tidak diperlukan. |
| ProductDetailPage | Detail tiap sayur | Galeri media, alt, varian, deskripsi, ketentuan harga, CTA tanya ketersediaan jika stok belum diketahui. Hanya varian 100/250 g yang diberikan; 500 g/1 kg lama jangan dianggap penawaran berharga dari katalog ini. |
| HarvestAtlas / HeroProductStage | Edukasi & visual | Gambar katalog nyata sebagai fallback, model tanaman 3D terpisah bila tersedia/tervalidasi; simulasi berat tidak boleh menentukan harga/stok palsu. |
| ProgramsPage | Katalog program | Private Class, Workshop (Soy & Veggie), Korporasi & Institusi (Purnabakti) dengan kategori yang sudah ada; 3 program bukan seluruh daftar program. Jangan menghapus program lain. |
| ProgramDetailPage | Rincian paket | Hero foto, manfaat dalam HTML semantik, durasi, min/maks peserta, harga per peserta, aturan konfirmasi admin, CTA permintaan jadwal. Poster dan galeri dokumentasi terpisah; arsip promo tanggal lama berlabel. |
| HorizontalProgramShowcase dan ProcessPipeline modul 06 | Program pilihan | Referensi entitas program yang sama dengan halaman detail; klik kartu membuka modal/detail sesuai rancangan UI semula. |
| AboutPage dan HomePage bagian institusi | Logo institusi | Untuk awal gunakan board sebagai bahan review privat. Setelah izin/status hubungan dikonfirmasi, logo individual dari upload atau crop resmi direview, bukan gambar gabungan statis. Tampilkan nama valid dengan alt. Jangan klaim hubungan aktif tanpa bukti. |
| Header/Footer/ContactPage | Kontak | site_settings terverifikasi; jangan mengambil nomor/akun langsung dari teks poster. |
| Semua halaman | Media / text slots | Pengaturan CMS berpreset (termasuk H1, CTA, gambar/foto, video, caption, SEO, urutan, visibilitas). Media sosial memakai rancangan consent/embedding sebelumnya. |

### Mapping yang sudah ditemukan dari source website terbaru (ZIP (5))
Produk: `pakcoy`, `bayam-merah`, `bayam-hijau`, `selada-keriting-hijau` adalah kandidat kecocokan ID langsung. Romaine, Kale Nero, Kale Curly, Mix Herbs Basil & Mint, Selada Keriting Merah belum ditemukan sebagai master website tersendiri; buat hanya setelah rekonsiliasi OS. Jangan samakan `red-oakleaf` dengan selada keriting merah atau `skh` dengan selada keriting hijau tanpa konfirmasi. 
Program: `private-class-hydroponic-101`, `hydroponic-tempe-workshop`, `program-mpp` adalah kandidat mapping, bukan keputusan merge. Program MPP & MPP Plus mungkin punya varian/paket lebih luas. ID/slug yang telah dipakai tetap stabil; redirect jika slug benar-benar berubah. Jangan menghapus histori transaksi atau mengubah harga transaksi historis.

## 3. CAT-01–CAT-12 — requirements
1. **CAT-01 Single master:** produk/varian/program/paket menggunakan data master OS; perlu pemetaan ID riil sebelum upsert. Katalog adalah metadata publik dan harga jual/penawaran yang disetujui, bukan duplikasi inventaris/crop/event/ledger.
2. **CAT-02 Media library:** upload dari HP/desktop, preview, drag order, crop/perbandingan sebelum simpan, ganti/tambah/hapus relasi gambar, alt, caption, hak pakai, rasio gambar. Storage Supabase private untuk draf, publik untuk aset yang sudah disetujui (immutable version key atau jalur lain yang dirancang aman). Validasi file server-side dan limit ukuran/dimensi; resize varian web optimal tanpa merusak master, jangan menerima HTML/SVG tak tepercaya atau arbitrary remote URL. Jangan expose sumber internal/metadata pribadi.
3. **CAT-03 Click-to-edit:** Website Manager → Produk/Program/Media/Klien/Halaman; gambar/card dapat dipilih mouse/touch/keyboard. Klik buka drawer/modal full-screen HP dengan data langsung. Mode Preview Website dalam OS menambahkan overlay edit hanya untuk pengguna berhak; klik teks/gambar/CTA membuka editor field/entitas/slot. Website publik tidak punya overlay edit. Preview bukan arbitrary DOM editing; stable entity_id/field_key/slot_id. Akses tombol secara keyboard dan nama aria.
4. **CAT-04 Field lengkap:** nama, slug, kategori, deskripsi, galeri dan gambar utama, variant, gram/satuan, harga normal, harga promo, valid_from/until, display_price_mode, caption, benefit, persyaratan peserta, tempat, durasi, jadwal, CTA, urutan, visibility, highlight, SEO serta status; masing-masing editable sesuai peran. Form dinamis tambah/hapus benefit/varian/gambar; jangan gunakan localStorage sebagai master.
5. **CAT-05 Draft dan publish:** ubah → draft → preview → validasi → persetujuan/publish → revisi publik atomik. Perubahan produk/foto yang sama terlihat di semua placement setelah satu publication; perubahan layout per-placement tanpa duplikat produk. Jadwal promosi opsional, expired otomatis tidak masuk penawaran aktif. Draft tidak mengubah data pengunjung; preview autentikasi. Cache berbasis versi dan TTL, fallback hanya last approved snapshot; sukses kosong bukan error (jangan hidupkan produk yang disembunyikan).
6. **CAT-06 Tambah/kurangi:** tambah baru dari master OS atau buat item master dengan review. Tombol hide dari satu placement atau unpublish seluruh public item; hapus item draft yang tidak direferensikan secara aman. Entitas bertransaksi tidak dihapus permanen. Foto unlink hanya dari item, storage masih disimpan bila dirujuk publikasi/entitas lain; GC setelah retention dan audit. No destructive reset.
7. **CAT-07 Harga & varian:** harga IDR integer, gram integer. Harga catalog_owner supplied dan normal adalah bukti, bukan promo selalu aktif. Validasi nonnegatif dan promo <= normal. Periode promo tidak tersedia untuk sayuran; admin konfirmasi masa berlaku/status harga. Jangan menghitung stok dari poster/kalender. Status unknown → tanyakan, jangan otomatis tampil ready. Harga per pack/per pax jelas. Varian dan satuan disesuaikan, tidak mengasumsikan harga 500g dua kali 250g. Cart hanya membaca SKU/variant ID yang valid serta versi harga; konfirmasi perubahan, tidak memengaruhi histori order. Katalog dan event tidak otomatis menghasilkan penjualan.
8. **CAT-08 Program versus event:** program reusable, sesi/event memiliki tanggal WIB, kuota, periode pendaftaran dan harga khusus; benefit/price snapshot saat booking. Private 28 November 2026 bukan event aktif dan tidak otomatis dimasukkan sebagai event terlaksana. Bundle 2 orang Rp500.000 per peserta, simpan riwayat. Soy/purnabakti minimum 30, harga/benefit mengikuti konfirmasi. Purnabakti duplikat caption hanya 1 program. BNSP trainer tidak sama dengan sertifikasi peserta.
9. **CAT-09 Poster vs konten terstruktur:** poster memiliki teks/harga/alamat yang baked-in, perubahan kolom Supabase tidak otomatis mengedit piksel gambar. Poster lama tetap arsip; untuk penawaran utama gunakan template HTML/CSS data-driven (render/export poster opsional dengan layout aman) + foto terpisah. Saat admin mengganti harga, tandai poster terkait berpotensi basi sampai diganti/diarsipkan. Jangan crop atau edit logo/kemasan asli tanpa review. Foto produk versi lama boleh dipakai selama cocok varian dan klaim valid. Tambahan foto produk polos dan foto event terpisah disarankan.
10. **CAT-10 Klien:** board memuat 13 logo kandidat, tidak semua nama dapat dipastikan. Pisahkan dari data pelanggan/CRM privat; gunakan content_posts tipe logo/client_reference dengan placements. Konfirmasi hubungan, nama, izin dan foto; jangan klaim testimonial/endorsement/angka/kegiatan spesifik. Nama yang tidak dikenal tetap null. Kelola masing-masing logo melalui editor yang sama.
11. **CAT-11 Role & security:** Owner/publisher, editor sesuai hak kelola konten, viewer internal. Hak OS backend harus ditegakkan server-side; role UI tidak cukup. Admin draft via pagifarm-api atau akses terproteksi yang diperiksa; public read projection allowlist hanya published. Jangan expose runtime state/finance, screenshot bukti, draft, private storage path/keys atau hak edit. Perubahan/role/audit/user timestamp disimpan.
12. **CAT-12 QA:** sumber ini staging, belum siap publish otomatis. Import dua kali idempotent -> nol duplikasi; harga cocok dengan gambar 9/9; exact SHA dan nama case-safe; 3 program unik; uji edit satu harga/foto muncul di Home/Shop/detail, hide/unpublish tidak muncul kembali ketika API sukses kosong, promo kedaluwarsa tidak aktif, draft tidak bocor, role editor tidak bisa publish jika belum izin, pergantian file baru tidak cache lama, kontak konsisten, keyboard, 360–430/768/1280+, preview portrait/landscape/square. Uji rollback tanpa menghapus transaksi.

## 4. Data flow, bagian yang dinamis, dan kontrak publik
```
OS master produk/varian/program + Website Manager
      | authenticated mutation + validation + media upload
      v
Supabase / pagifarm-api (authoring draft)
      | approved publication revision + allowed fields
      v
public catalog/website projection -> website React renderer
      | same id + revision
      v
Home | Shop | ProductDetail | Programs | ProgramDetail | About
```
Pertahankan 5 tabel CMS: site_settings (kontak/branding), site_strings (UI copy), page_sections (preset layout, order/visible), content_posts (media/konten/caption/client logo dan referensi master), content_placements (lokasi/urutan referensi konten). Foto produk/varian dan paket program merujuk master yang sama; bila perlu metadata publik terstruktur pada master atau DTO projection, setelah skema OS sinkron. Jangan membuat tabel master produk/program CMS independen. Riwayat harga produksi tetap aman. 
Bentuk DTO usulan untuk renderer (bukan SQL live, bukan klaim API telah ada):
```ts
type CatalogPublicItem = {
  id: string; slug: string; name: string;
  kind: 'product' | 'program';
  description: string;
  media: { id: string; url: string; alt: string; width: number; height: number }[];
  variants: { id: string; weightGrams: number | null; unit: 'pack' | 'participant';
    priceIdr: number | null; compareAtIdr: number | null; availability: 'available'|'unavailable'|'unknown' }[];
  revision: string;
};
// Harga publik hanya yang disetujui dan berlaku, tidak diambil raw dari caption.
// Mapping editor menggunakan ID stabil: { entityId, fieldKey, placementId? }.
```
Data raw/warning/evidence hanya untuk review internal. Public API tidak mengembalikan `source_captions.txt`, screenshot, private storage, user identitas, atau daftar client calon. Perubahan runtime publik & gambar setelah publish terlihat sesuai cache/invalidation; SEO Open Graph static lewat prerender/deploy hook bila dibutuhkan, tidak dijanjikan realtime mutlak.

## 5. Review wajib sebelum publish
- Harga 9 produk dan pack-size adalah bukti terbaru yang diberikan, belum ada periode promo/kuantitas stok. Nomor 0813-9944-9433 berasal caption/poster; alamat Bogor dari sumber katalog (bukan lokasi pengguna).
- Nama badan usaha pada logo CV. Pagi Berkah Mandiri vs sebagian kemasan CV. Pagi Berkah Berjamaah; email footer pagifarmofficial@gmail.com vs cetakan kemasan pagifarm@gmail.com. IG @pagifarm, TikTok pada kemasan @pagifarmofficial vs kode website @pagifarmofficial_. Konfirmasi nama resmi, kontak/href, serta klaim PESTICIDE FREE sebelum go-live; jangan ubah artwork asli atau nyatakan sertifikasi yang tidak ada.
- Private: caption "sebelum 15 Oktober" (tahun tidak tertulis pada klausa itu) vs poster "sebelum 20 November 2026"; tanggal sesi 28 November 2026 telah lewat. Harga Rp550k/650k dan bundling 500k dicatat historis; admin buat sesi baru dan harga aktif bila sesuai.
- Soy: durasi 2–3 jam, 30 pax, harga dapat disesuaikan, manfaat tambahan poster (sayur 250g, penjemputan titik kumpul bus) disimpan sebagai bukti, perlu konfirmasi lingkup.
- Purnabakti: durasi 1–2 jam, 30 pax, klaim kredensial trainer perlu dokumen. Dokumentasi program/klien bukan bukti otomatis seluruh event, tanggal, nama peserta, atau endorsement. Foto orang harus layak publikasi/dengan izin.
- Daftar pelanggan 13 logo, satu logo biru tanpa nama terbaca; identitas dan status hubungan belum dipastikan. Board identik tersimpan dua kali sebagai bukti asli, satu aset saja saat import. Label "Our Current Customers" bukan bukti semua klien aktif.
- Deskripsi produk yang screenshot terpotong jangan disambung dengan klaim baru. Teks superfood dari katalog bukan pernyataan manfaat medis.
- Tidak melakukan lookup eksternal, upload Storage, migration SQL, edit repositori, deploy Netlify atau mutasi database pada checkpoint ini.

## 6. Urutan implementasi berikutnya
1. Konsolidasi OS, QA dan backup sesuai master plan, inventaris existing IDs, mapping per produk/paket; review harga/identitas.
2. Buat draft import idempotent dan validasi schema, simulasi import tanpa menulis data; storage media dan publisher dalam staging; QA privilege.
3. Buat Website Manager click-to-edit, preview website (overlay privat), form variant/paket/media, approval dan unpublish.
4. Ganti adapter static dengan public catalog projection, pertahankan existing routes/fitur visual/3D, data fallback hanya yang approved. Migrasikan UI copy pada site_strings, config pada page_sections, media dan placement tanpa hardcode.
5. Uji semua acceptance CAT-12, review owner, lalu migrasi/Netlify produksi berdasarkan persetujuan eksplisit dan target yang sudah diverifikasi. Harga lama, transaksi dan data master tidak diimpor ulang.
