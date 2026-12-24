import {useSyncExternalStore} from 'react';
const query='(max-width: 639px)';
const media=()=>typeof window.matchMedia==='function'?window.matchMedia(query):null;
/** Layar selebar HP. Berubah sendiri saat HP diputar. */
export const usePhone=()=>useSyncExternalStore(cb=>{const m=media();m?.addEventListener?.('change',cb);return()=>m?.removeEventListener?.('change',cb);},()=>media()?.matches??false);
