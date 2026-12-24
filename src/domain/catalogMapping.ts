/** Pesan kesalahan dari database yang aman ditampilkan. Yang lain tidak dibuka ke pengguna. */
export function cmsRpcError(error:{code?:string;message?:string}):{status:number;message:string}{
 if(error.code==='40001')return {status:409,message:'Ada perubahan lain yang lebih baru. Muat ulang, lalu simpan kembali.'};
 if(error.code==='42501')return {status:403,message:'Akun Anda tidak berhak melakukan ini.'};
 const safe=['Konten tidak ditemukan','Grup tidak valid','ID tidak valid','Versi tidak ditemukan','Perubahan tidak valid'];
 if(error.code==='P0001'&&error.message&&safe.includes(error.message))return {status:400,message:error.message+'.'};
 if(error.code==='23514')return {status:400,message:'Isi terlalu panjang atau namanya tidak sesuai.'};
 return {status:503,message:'Penyimpanan website gagal. Coba lagi sebentar.'};
}
