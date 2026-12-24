import {useMemo} from 'react';
import {useSite} from './context';
const BUILT_IN:[string,string][]=[
 ['/images/kebun/panen.webp','Memanen selada'],['/images/kebun/selada-panen.webp','Selada baru dipanen'],['/images/kebun/pindah-tanam.webp','Memindahkan bibit'],['/images/kebun/semai.webp','Semaian di rockwool'],['/images/kebun/pakcoy.webp','Pakcoy di pipa tanam'],
 ['/images/farm/hero-greenhouse.webp','Greenhouse'],['/images/farm/fresh-greens-flatlay.webp','Aneka sayur daun'],['/images/farm/lettuce-duo.webp','Selada hijau dan merah'],['/images/farm/kit-studio.webp','Perlengkapan tanam'],['/images/farm/training-table.webp','Meja pelatihan'],
 ['/images/catalog/bayam-hijau.png','Bayam hijau'],['/images/catalog/bayam-merah.png','Bayam merah'],['/images/catalog/kale-curly.webp','Kale curly'],['/images/catalog/kale-nero.webp','Kale nero'],['/images/catalog/mix-herbs-basil-mint.webp','Basil dan mint'],['/images/catalog/pakcoy.png','Pakcoy kemasan'],['/images/catalog/selada-keriting-hijau.png','Selada keriting hijau'],['/images/catalog/selada-keriting-merah.webp','Selada keriting merah'],['/images/catalog/selada-romaine.webp','Selada romaine'],
 ['/images/products/pakcoy.webp','Pakcoy'],['/images/products/kangkung.webp','Kangkung'],['/images/products/skh.webp','Selada keriting hijau'],['/images/products/starter-kit.webp','Paket mulai'],
 ['/images/programs/workshop-template.webp','Suasana workshop'],['/images/videos/reel-menyemai.webp','Sampul video menyemai'],['/images/videos/reel-kunjungan.webp','Sampul video kunjungan'],
];
export function usePhotos(){
 const {groups,previews}=useSite();
 return useMemo(()=>{
  const used=new Map<string,Set<string>>(),name=(d:Record<string,unknown>,id:string)=>String(d.name??d.title??id);
  const walk=(v:unknown,where:string)=>{if(typeof v==='string'){if(/^https:.*[?&]media=/.test(v)||/^\/images\//.test(v))used.set(v,(used.get(v)??new Set()).add(where));}else if(v&&typeof v==='object')for(const x of Object.values(v))walk(x,where);};
  for(const [key,rows] of Object.entries(groups))if(key!=='site_strings')for(const r of rows)walk(r.data,key==='pages'?'Halaman '+String(r.data.title??r.id).split(/[:|]/)[0].trim():name(r.data,r.id));
  const uploaded=[...new Set([...Object.keys(previews),...used.keys()].filter(u=>u.startsWith('https:')))];
  return [...uploaded.map(url=>({url,label:'Foto unggahan',uploaded:true})),...BUILT_IN.map(([url,label])=>({url,label,uploaded:false}))].map(p=>({...p,used:[...(used.get(p.url)??[])]}));
 },[groups,previews]);
}
