import {isCloud} from '@/repositories/cloud/client';
/** Isian yang butuh pagifarm-api terbaru. Server lama membuang atau menolaknya, jadi di produksi baru tampil setelah server
 * diperbarui dan VITE_SERVER_READY=19 dipasang saat membangun aplikasi. */
export const serverReady=!isCloud||import.meta.env.VITE_SERVER_READY==='19';
