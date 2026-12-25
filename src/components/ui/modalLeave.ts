import {createContext} from 'react';
/** Menutup pop-up lewat tombol Batal atau Tutup dengan pertanyaan yang sama seperti tombol silang dan Esc. */
export const ModalLeave=createContext<((then?:()=>void)=>void)|null>(null);
