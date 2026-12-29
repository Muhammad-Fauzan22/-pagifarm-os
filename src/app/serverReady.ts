import {isCloud} from '@/repositories/cloud/client';
/** Isian yang butuh pagifarm-api terbaru. Server lama membuang atau menolaknya, jadi di produksi baru tampil setelah server
 * diperbarui dan VITE_SERVER_READY diisi nomor versinya saat membangun aplikasi. */
const serverHas=(version:number)=>!isCloud||Number(import.meta.env.VITE_SERVER_READY)>=version;
export const serverReady=serverHas(19);
/** Tanggal kedaluwarsa barang. */
export const expiryReady=serverHas(21);
/** Daftar Harga, Catatan, Hari kerja, dan tanda sudah dicek. */
export const notebookReady=serverHas(22);
/** Sayur kiriman pemasok di Sortasi & Pengemasan. */
export const supplierProduceReady=serverHas(23);
