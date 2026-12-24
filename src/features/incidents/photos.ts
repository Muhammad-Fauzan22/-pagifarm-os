import {cloudClient,isCloud} from '@/repositories/cloud/client';
import {trackCriticalWork} from '@/features/updates/criticalWork';
import {shrinkPhoto} from '@/features/website/api';
export const MAX_PHOTOS=6;
/** Foto tersimpan di server, jadi hanya ada di aplikasi yang terhubung. */
// Tempat fotonya harus sudah dipasang di database (SQL 0022) sebelum bagian ini ditampilkan.
export const photosAvailable=isCloud&&import.meta.env.VITE_INCIDENT_PHOTOS==='1';
export type IncidentPhoto={path:string;url:string};
const bucket=()=>cloudClient().storage.from('pf-incident-photos');
const EXT:Record<string,string>={'image/webp':'webp','image/jpeg':'jpg','image/png':'png'};
export async function listPhotos(incidentId:string):Promise<IncidentPhoto[]>{
 const {data,error}=await bucket().list(incidentId,{limit:MAX_PHOTOS,sortBy:{column:'created_at',order:'asc'}});
 if(error)throw new Error('Foto belum bisa dimuat. Periksa koneksi, lalu coba lagi.');
 if(!data.length)return [];
 const paths=data.map(f=>incidentId+'/'+f.name),signed=await bucket().createSignedUrls(paths,3600);
 if(signed.error)throw new Error('Foto belum bisa dimuat. Periksa koneksi, lalu coba lagi.');
 return signed.data.flatMap(s=>s.signedUrl&&s.path?[{path:s.path,url:s.signedUrl}]:[]);
}
/** Mengunggah satu per satu supaya sinyal lemah tetap berhasil sebagian. Mengembalikan jumlah yang gagal. */
export const addPhotos=(incidentId:string,files:File[])=>trackCriticalWork(async()=>{
 let failed=0;
 for(const file of files)try{
  const blob=await shrinkPhoto(file),ext=EXT[blob.type];if(!ext)throw new Error();
  const {error}=await bucket().upload(incidentId+'/'+crypto.randomUUID()+'.'+ext,blob,{contentType:blob.type});if(error)throw error;
 }catch{failed++;}
 return failed;
});
export async function removePhoto(path:string){
 const {data,error}=await bucket().remove([path]);
 if(error||!data?.length)throw new Error('Foto hanya bisa dihapus oleh pengunggahnya atau pengelola temuan.');
}
/** Dipanggil setelah temuannya dihapus. Yang gagal dibersihkan tidak bisa dibuka dari mana pun di aplikasi. */
export async function removeAllPhotos(incidentId:string){const {data}=await bucket().list(incidentId);if(data?.length)await bucket().remove(data.map(f=>incidentId+'/'+f.name));}
