import semai from '@/assets/sop/praktik-semai.webp';
import pindah from '@/assets/sop/pindah-tanam.webp';
import larutan from '@/assets/sop/ukur-larutan.webp';
import ph from '@/assets/sop/ukur-ph.webp';
/** Foto cara kerja di kebun sendiri, tampil di Panduan halaman yang sesuai. */
export const GUIDE_PICTURES:Record<string,{src:string;text:string}[]>={
 nursery:[{src:semai,text:'Semai benih di rockwool yang sudah basah.'}],
 planting:[{src:pindah,text:'Pegang rockwoolnya saat memindahkan bibit, bukan batangnya.'}],
 monitoring:[{src:larutan,text:'Ambil larutan dengan gelas, lalu celupkan ujung alatnya saja.'},{src:ph,text:'Tunggu sampai angkanya berhenti berubah. Bilas alat setelah dipakai.'}],
};
