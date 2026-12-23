import type {ReactNode} from 'react';
import {useRowTools,type RowToolsConfig} from './useRowTools';

/** Tabel bersama untuk halaman yang datanya baru siap setelah pemeriksaan awal. Perilakunya sama dengan semua tabel lain. */
export function SharedTable<T>({children,...config}:RowToolsConfig<T>&{children:(tools:ReturnType<typeof useRowTools<T>>)=>ReactNode}){
 const tools=useRowTools<T>(config);
 return <>{tools.bar}{children(tools)}{tools.overlay}</>;
}
