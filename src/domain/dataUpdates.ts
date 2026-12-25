import type {AppSettings,CropVariety,Customer,GrowingArea,InventoryItem} from '@/types/entities';
import {areaNeedsCheck} from './calculations';
import type {Permission} from './policies';
import type {WorkRow,WorkValues} from './worktables';
import {listPrices,priceRows} from './priceBook';
import {readScale,withResearch} from './researchLimits';
/** Hal yang perlu diisi atau dicek lagi oleh pengguna. Dihitung dari data, jadi hilang sendiri setelah diisi. */
export const UPDATE_RULES={
 'harga-sayur':'sales.manage','harga-lama':'sales.manage','paket-pelatihan':'training.manage','batas-air':'crops.manage','umur-panen':'crops.manage','meja':'areas.manage','stok-minimum':'inventory.manage','telepon-pelanggan':'customers.manage','skala-ppm':'settings.manage','foto-website':'cms.manage','harga-website':'cms.manage',
} as const satisfies Record<string,Permission>;
export type UpdateKey=keyof typeof UPDATE_RULES;
export interface DataUpdate {key:UpdateKey|ContentPick['key'];title:string;detail:string;to:string;action:string;image?:string}
/** Konten yang dipilihkan Claude, misalnya foto produk, untuk ditinjau pengguna. "Cocok" berlaku seterusnya; konten baru memakai kunci baru. */
export interface ContentPick {key:`konten-${string}`;title:string;detail:string;to:string;image?:string}
const CONTENT=/^konten-[a-z0-9-]{1,80}$/;
export const RECHECK_DAYS=90;
const daysBetween=(a:string,b:string)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const names=(list:string[])=>list.slice(0,3).join(', ')+(list.length>3?', dan '+(list.length-3)+' lainnya':'');
export function dataUpdates(d:{settings:AppSettings;crops:CropVariety[];customers:Customer[];areas:GrowingArea[];items:InventoryItem[];today:string;pricesReady:boolean;picks?:readonly ContentPick[]},can:(p:Permission)=>boolean):DataUpdate[]{
 const out:DataUpdate[]=[],add=(key:UpdateKey,list:unknown[]|true,title:string,detail:string,to:string,action:string)=>{if(can(UPDATE_RULES[key])&&(list===true||list.length))out.push({key,title,detail,to,action});};
 const crops=d.crops.filter(c=>c.isActive),book=priceRows(d.settings.worktables);
 if(d.pricesReady){
  const now=crops.map(c=>({c,p:listPrices(book,c.id,d.today)})),none=now.filter(x=>!x.p.length).map(x=>x.c.varietyName);
  const old=now.filter(x=>x.p.length&&x.p.every(p=>daysBetween(p.date||'2000-01-01',d.today)>RECHECK_DAYS)).map(x=>x.c.varietyName);
  add('harga-sayur',none,'Isi harga jual '+none.length+' sayuran',names(none),'/harga','Isi');
  add('harga-lama',old,'Cek lagi harga jual '+old.length+' sayuran','Sudah lebih dari '+RECHECK_DAYS+' hari tidak berubah: '+names(old),'/harga','Cek');
 }
 const packages=(d.settings.trainingPackages??[]).filter(p=>p.active),free=packages.filter(p=>!p.priceIdr).map(p=>p.name);
 add('paket-pelatihan',!packages.length||free,free.length?'Isi harga '+free.length+' paket pelatihan':'Isi paket pelatihan dan harganya',free.length?names(free):'Dipakai untuk booking dan invoice pelatihan.','/pelatihan','Isi');
 const water=withResearch(crops,readScale(d.settings.pageGuides).scale).filter(c=>c.temporary||c.phMin==null&&c.phMax==null||c.ppmMin==null&&c.ppmMax==null).map(c=>c.varietyName);
 add('batas-air',water,'Isi batas aman pH dan PPM '+water.length+' sayuran','Masih angka sementara dari riset atau kosong: '+names(water),'/komoditas','Isi');
 const age=crops.filter(c=>c.verificationStatus!=='verified').map(c=>c.varietyName);
 add('umur-panen',age,'Pastikan umur panen dan bobot '+age.length+' sayuran',names(age),'/komoditas','Cek');
 const areas=d.areas.filter(a=>!a.isArchived&&a.areaFunction!=='support'&&areaNeedsCheck(a)).map(a=>a.code);
 add('meja',areas,'Pastikan jumlah lubang '+areas.length+' meja',names(areas),'/area-tanam','Cek');
 const stock=d.items.filter(i=>i.isActive&&!(i.minStock>0)).map(i=>i.name);
 add('stok-minimum',stock,'Isi batas minimum '+stock.length+' barang','Tanpa batas, peringatan stok habis tidak muncul: '+names(stock),'/persediaan','Isi');
 const phones=d.customers.filter(c=>c.isActive&&!c.phone?.trim()).map(c=>c.name);
 add('telepon-pelanggan',phones,'Lengkapi nomor WhatsApp '+phones.length+' pelanggan',names(phones),'/pelanggan','Isi');
 if(!readScale(d.settings.pageGuides).chosen)add('skala-ppm',true,'Pilih skala alat ukur PPM','Sekarang dianggap skala 500. Lihat tulisan 500 atau 700 di alatnya.','/komoditas','Pilih');
 if(can('cms.manage'))for(const p of d.picks??[])out.push({...p,action:'Ganti'});
 add('foto-website',true,'Ganti foto produk di website','Kale Curly, Kale Nero, Selada Romaine, dan Mix Herbs masih gambar kemasan. Unggah foto asli.','/website?bagian=Produk','Buka');
 add('harga-website',true,'Perbarui harga di website','Harga di website diisi terpisah dari Daftar Harga.','/website?bagian=Produk','Buka');
 return out;
}
/** "Sudah dicek" menyembunyikan satu hal selama 90 hari, lalu diingatkan lagi. */
export const checkedUntilNow=(rows:WorkRow[]|undefined,today:string)=>new Set((rows??[]).filter(r=>!r.archivedAt&&(CONTENT.test(String(r.values.key))||daysBetween(String(r.values.date),today)<RECHECK_DAYS)).map(r=>String(r.values.key)));
export function checkDataCheck(next:WorkValues|null,actor:{id:string;can:(p:Permission)=>boolean},today:string):void{
 if(!next)return;const key=String(next.key),need:Permission|undefined=CONTENT.test(key)?'cms.manage':Object.prototype.hasOwnProperty.call(UPDATE_RULES,key)?UPDATE_RULES[key as UpdateKey]:undefined;
 if(!need)throw new Error('Hal yang dicek tidak dikenal.');
 if(!actor.can(need)||next.by!==actor.id)throw Object.assign(new Error('Akses ditolak.'),{status:403});
 if(next.date!==today)throw new Error('Tanggal cek harus hari ini.');
}
