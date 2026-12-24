import {createContext,useContext} from 'react';
import type {Change} from './api';
import {SITE_URL} from './api';
import type {CmsDraft} from '@/domain/websiteCms';
import type {Groups} from '@/domain/websiteDraft';
export type Site={
 draft:CmsDraft;/** Simpanan ditambah isi awal website. */groups:Groups;/** Isi terbaru, juga di tengah beberapa penyimpanan berurutan. */latest:()=>Groups;busy:boolean;owner:boolean;
 previews:Record<string,string>;addPreview:(url:string,shown:string)=>void;
 /** Menyimpan draf. Melempar kesalahan berisi pesan yang bisa dibaca pengguna. */
 save:(changes:Change[])=>Promise<void>;
};
export const SiteContext=createContext<Site|null>(null);
export function useSite(){const v=useContext(SiteContext);if(!v)throw new Error('Website Manager belum siap.');return v;}
/** Alamat foto yang bisa ditampilkan di aplikasi. Foto bawaan berada di website. */
export const photoSrc=(url:string,previews:Record<string,string>)=>!url?'':previews[url]??(url.startsWith('/')?SITE_URL+url.replace(/^(\/images\/catalog\/.+)\.png$/,'$1.webp'):url);
export const messageOf=(e:unknown)=>e instanceof Error?e.message:'Terjadi kesalahan. Coba lagi.';
export function slugOf(name:string,taken:string[]){
 const base=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'')||'baru';
 let id=base;for(let n=2;taken.includes(id);n++)id=base+'-'+n;return id;
}
