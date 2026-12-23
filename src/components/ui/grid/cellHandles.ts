import type {CellKind,CellOption} from '@/domain/gridData';

/** Pegangan ke satu sel yang bisa diedit, supaya tempel, isi massal, dan urungkan memakai validasi sel yang sama. */
export type CellHandle={
 label:string;value:string;kind:CellKind;options?:CellOption[];required:boolean;
 /** Pesan kesalahan, atau teks kosong bila nilai boleh disimpan. */
 check:(text:string)=>string;
 /** Membuka editor sel, opsional dengan isi awal. Belum menyimpan apa pun. */
 begin:(text?:string)=>void;
 save:(text:string)=>Promise<void>;
};
export type CellSaved={handle:CellHandle;from:string;to:string};
/** Dikirim setelah Enter atau Tab di editor sel, supaya tabel pindah ke sel berikutnya. */
export const CELL_MOVE='pf-cell-move';
export const CELL_SAVED='pf-cell-saved';
const handles=new WeakMap<Element,CellHandle>();
export const registerCell=(el:Element,handle:CellHandle)=>{handles.set(el,handle);};
export const cellHandle=(from:Element|null|undefined):CellHandle|undefined=>{
 const el=from?.closest('[data-cell]')??from?.closest('td')?.querySelector('[data-cell]');
 return el?handles.get(el):undefined;
};
/** Menyimpan satu sel lalu menunggu tabel memuat versi barunya, agar sel berikutnya di baris yang sama tidak dianggap bentrok. */
export async function saveCell(handle:CellHandle,text:string){
 const before=handle.value;
 await handle.save(text);
 for(let i=0;i<60&&handle.value===before;i++)await new Promise(r=>setTimeout(r,50));
}
