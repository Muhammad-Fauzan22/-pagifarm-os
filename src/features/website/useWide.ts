import {useSyncExternalStore} from 'react';
const query='(min-width: 1024px)';
export const useWide=()=>useSyncExternalStore(fn=>{const m=window.matchMedia?.(query);m?.addEventListener('change',fn);return()=>m?.removeEventListener('change',fn);},()=>window.matchMedia?.(query).matches??true,()=>true);
