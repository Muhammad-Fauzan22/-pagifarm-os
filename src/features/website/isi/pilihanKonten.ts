import type {ContentPick} from '@/domain/dataUpdates';
const at=(bagian:string,halaman?:string)=>'/website?bagian='+bagian+(halaman?'&halaman='+halaman:'');
/** Konten yang sudah dipasangkan dan perlu ditinjau pengguna. Bila gambarnya diganti, pakai kunci baru supaya ditinjau lagi. */
export const CONTENT_PICKS:readonly ContentPick[]=[
 {key:'konten-foto-selada-merah-1',title:'Tinjau foto Selada Keriting Merah',detail:'Fotonya bercampur selada hijau. Pastikan jenisnya, atau ganti.',to:at('Produk'),image:'/images/catalog/selada-keriting-merah.webp'},
 {key:'konten-foto-pakcoy-1',title:'Tinjau foto Pakcoy',detail:'Seikat pakcoy beserta akarnya.',to:at('Produk'),image:'/images/catalog/pakcoy.webp'},
 {key:'konten-foto-bayam-hijau-1',title:'Tinjau foto Bayam Hijau',detail:'Tanaman muda di talang.',to:at('Produk'),image:'/images/catalog/bayam-hijau.webp'},
 {key:'konten-foto-bayam-merah-1',title:'Tinjau foto Bayam Merah',detail:'Ada sedikit bayam hijau di sudutnya.',to:at('Produk'),image:'/images/catalog/bayam-merah.webp'},
 {key:'konten-foto-selada-hijau-1',title:'Tinjau foto Selada Keriting Hijau',detail:'Tanaman di talang.',to:at('Produk'),image:'/images/catalog/selada-keriting-hijau.webp'},
 {key:'konten-program-private-1',title:'Tinjau foto Pelatihan Private',detail:'Pemandu dan peserta memindahkan bibit.',to:at('Pelatihan'),image:'/images/kebun/pindah-tanam.webp'},
 {key:'konten-program-soy-1',title:'Tinjau foto Soy & Veggie',detail:'Mengolah kedelai.',to:at('Pelatihan'),image:'/images/programs/workshop-template.webp'},
 {key:'konten-beranda-1',title:'Tinjau foto pembuka Beranda',detail:'Meja pakcoy muda.',to:at('Halaman','home'),image:'/images/farm/hero-greenhouse.webp'},
 {key:'konten-sekolah-1',title:'Tinjau foto kunjungan sekolah',detail:'Wajah siswa terlihat. Dipakai di halaman Pelatihan dan panduan kunjungan sekolah.',to:at('Halaman','programs'),image:'/images/kebun/kunjungan-sekolah.webp'},
 {key:'konten-galeri-pelatihan-1',title:'Tinjau galeri Pelatihan',detail:'Enam foto kegiatan dan keterangannya.',to:at('Halaman','programs'),image:'/images/kebun/rombongan.webp'},
 {key:'konten-cerita-peserta-1',title:'Tinjau tautan cerita peserta',detail:'Tombol ke video TikTok di halaman Pelatihan.',to:at('Halaman','programs')},
 {key:'konten-kebun-kami-1',title:'Tinjau foto Kebun Kami',detail:'Galeri tiga foto, serta foto semai, pindah tanam, dan nutrisi.',to:at('Halaman','farm'),image:'/images/kebun/jalan-kebun.webp'},
 {key:'konten-panduan-1',title:'Tinjau foto Panduan',detail:'Panduan semai, tabel PPM, AB Mix, dan kalibrasi.',to:at('Panduan'),image:'/images/kebun/praktik-semai.webp'},
];
