import {sectionLabels,sitePageMeta,sitePages,type Article,type CmsDraft,type CmsEntry,type PageContent,type SitePage} from './websiteCms';
type Row=Record<string,unknown>;
export type SitePayload={schema_version:1;settings:Row;strings:Record<string,string>;sections:Row[];posts:Row[];placements:Row[];catalog_products:Row[];catalog_programs:Row[];pages?:Partial<Record<SitePage,PageContent>>;articles?:Row[]};
export type Groups=CmsDraft['groups'];
export const todayWib=(now=new Date())=>now.toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
const without=(row:Row,...keys:string[]):Row=>Object.fromEntries(Object.entries(row).filter(([k])=>!keys.includes(k)));
const byId=(a:{id:string},b:{id:string})=>a.id<b.id?-1:a.id>b.id?1:0;
const live=(e:CmsEntry)=>e.data.status==='ready'&&e.data.rights_confirmed===true;
export const priceActive=(d:Row,today=todayWib())=>d.price_confirmed===true&&((d.until_changed===true&&!d.price_valid_until)||(typeof d.price_valid_until==='string'&&d.price_valid_until>=today));
const offer=(e:CmsEntry,today:string):Row=>{const ok=priceActive(e.data,today);return {...without(e.data,'status','rights_confirmed','inventory_item_id','review_note'),id:e.id,price_idr:ok?e.data.price_idr??null:null,reference_price_idr:ok&&e.data.until_changed!==true?e.data.reference_price_idr??null:null};};
/** Bentuk yang akan diterima website bila draf ini diterbitkan. Aturannya sama dengan pf_cms_publish, dan disamakan oleh scripts/qa/website-sql.mjs. */
export function sitePayload(groups:Groups,today=todayWib()):SitePayload{
 const placed=groups.content_placements.filter(x=>x.data.is_active===true),posts=groups.content_posts.filter(live);
 const pages=groups.pages??[],articles=groups.articles??[];
 return {schema_version:1,settings:groups.site_settings.find(e=>e.id==='global')?.data??{},
  strings:Object.fromEntries(groups.site_strings.map(e=>[e.id,String(e.data.value)])),
  sections:groups.page_sections.slice().sort(byId).map(e=>e.data),
  posts:posts.filter(p=>placed.some(x=>x.data.content_id===p.id)).sort(byId).map(p=>({...without(p.data,'status','rights_confirmed'),id:p.id,status:'published',media_type:'video',tags:[]})),
  placements:placed.filter(x=>posts.some(p=>p.id===x.data.content_id)).sort((a,b)=>Number(a.data.sort_order)-Number(b.data.sort_order)||byId(a,b)).map(x=>({...x.data,id:x.id})),
  catalog_products:groups.catalog_products.filter(live).sort(byId).map(e=>offer(e,today)),
  catalog_programs:groups.catalog_programs.filter(live).sort(byId).map(e=>offer(e,today)),
  ...(pages.length?{pages:Object.fromEntries(pages.map(e=>{const p=e.data as unknown as PageContent;return [e.id,{...p,sections:p.sections.filter(s=>!s.hidden).map(s=>without(s,'hidden'))}];})) as SitePayload['pages']}:{}),
  ...(articles.length?{articles:articles.filter(e=>e.data.status==='ready').sort((a,b)=>Number(a.data.sort_order)-Number(b.data.sort_order)||byId(a,b)).map(e=>({...without(e.data,'status'),id:e.id}))}:{})};
}
/** Mengganti alamat foto draf dengan alamat sementara supaya terlihat di pratinjau. */
export function withPhotos<T>(value:T,previews:Record<string,string>|undefined):T{
 if(!previews)return value;
 if(typeof value==='string')return (previews[value]??value) as T;
 if(Array.isArray(value))return value.map(v=>withPhotos(v,previews)) as T;
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,withPhotos(v,previews)])) as T;
 return value;
}
/** Menyatukan simpanan dengan isi awal website. Halaman yang belum pernah disimpan tetap bisa dibuka dan diubah. */
export function withDefaults(groups:Groups,base:{pages:Record<string,unknown>;articles:CmsEntry[]}):Groups{
 const saved=groups.pages??[];
 return {...groups,pages:sitePages.map(id=>saved.find(e=>e.id===id)??{id,data:base.pages[id] as Row}),articles:groups.articles?.length?groups.articles:base.articles};
}
const same=(a:unknown,b:unknown):boolean=>{
 if(a===b||(a??null)===(b??null))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 return [...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>same((a as Row)[k],(b as Row)[k]));
};
const rupiah=(v:unknown)=>typeof v==='number'?'Rp'+v.toLocaleString('id-ID'):'tanya harga';
const FIELD:Record<string,string>={name:'nama',description:'deskripsi',image:'foto',image_alt:'keterangan foto',sort_order:'urutan',unit_label:'kemasan',weight_grams:'berat',availability:'ketersediaan',availability_until:'batas ketersediaan',category:'kategori',family:'kelompok',audience:'peserta',duration:'durasi',benefits:'fasilitas',sessions:'jadwal',min_participants:'peserta paling sedikit',max_participants:'peserta paling banyak',price_basis:'satuan harga',title:'judul',summary:'ringkasan',sections:'isi',alt:'keterangan foto',caption:'keterangan',source_url:'tautan',thumbnail_url:'foto sampul',price_valid_until:'masa berlaku harga',until_changed:'masa berlaku harga',reference_price_idr:'harga normal',
 brandName:'nama usaha',tagline:'kalimat di kaki halaman',whatsappUrl:'nomor WhatsApp',instagramUrl:'Instagram',tiktokUrl:'TikTok',email:'email',announcement:'pengumuman',navigation:'menu',format:'bentuk video',platform:'platform',duration_label:'durasi'};
const fields=(a:Row,b:Row,skip:string[]=[])=>[...new Set([...Object.keys(a),...Object.keys(b)].filter(k=>!skip.includes(k)&&!same(a[k],b[k])).map(k=>FIELD[k]??'rincian lain'))];
function rows(label:string,before:Row[],after:Row[],name:(r:Row)=>string):string[]{
 const out:string[]=[];
 for(const r of after){const old=before.find(x=>x.id===r.id);
  if(!old){out.push(`${label} “${name(r)}” akan tampil`);continue;}
  if(!same(old.price_idr,r.price_idr))out.push(`${name(r)}: harga ${rupiah(old.price_idr)} menjadi ${rupiah(r.price_idr)}`);
  const f=fields(old,r,['price_idr']);if(f.length)out.push(`${label} “${name(r)}”: ${f.join(', ')} diubah`);}
 for(const r of before)if(!after.some(x=>x.id===r.id))out.push(`${label} “${name(r)}” tidak tampil lagi`);
 return out;
}
/** Daftar perubahan dalam bahasa sehari-hari untuk diperiksa Pemilik sebelum menerbitkan. */
export function describeChanges(before:SitePayload|null,after:SitePayload,base:{pages:Record<string,unknown>;articles:CmsEntry[]}):string[]{
 const old=before??{schema_version:1,settings:{},strings:{},sections:[],posts:[],placements:[],catalog_products:[],catalog_programs:[]} as SitePayload,out:string[]=[];
 const pageOf=(p:SitePayload,id:SitePage)=>{const v=(p.pages?.[id]??base.pages[id]) as PageContent;return {...v,sections:v.sections.filter(s=>!s.hidden)};};
 for(const id of sitePages){const a=pageOf(old,id),b=pageOf(after,id),label='Halaman '+sitePageMeta[id].label+': ';
  if(!same({...a,sections:0},{...b,sections:0}))out.push(label+'judul atau gambar untuk Google diubah');
  const nama=(s:PageContent['sections'][number])=>`“${s.title||sectionLabels[s.type]}”`;
  for(const s of b.sections){const was=a.sections.find(x=>x.id===s.id);if(!was)out.push(label+nama(s)+' ditambahkan');else if(!same(was,s))out.push(label+nama(s)+' diubah');}
  for(const s of a.sections)if(!b.sections.some(x=>x.id===s.id))out.push(label+nama(s)+' tidak tampil lagi');
  const keep=a.sections.filter(s=>b.sections.some(x=>x.id===s.id)).map(s=>s.id),now=b.sections.filter(s=>keep.includes(s.id)).map(s=>s.id);
  if(keep.join()!==now.join())out.push(label+'urutan bagian diubah');}
 out.push(...rows('Produk',old.catalog_products,after.catalog_products,r=>String(r.name)),...rows('Program',old.catalog_programs,after.catalog_programs,r=>String(r.name)));
 const articles=(p:SitePayload)=>p.articles??base.articles.map(e=>({...without(e.data,'status'),id:e.id} as Row));
 out.push(...rows('Panduan',articles(old),articles(after),r=>String(r.title)),...rows('Video',old.posts,after.posts,r=>String(r.title)));
 if(!same(old.placements,after.placements)&&same(old.posts,after.posts))out.push('Letak atau urutan video diubah');
 const setting=fields(old.settings,after.settings,['blocks','heroImageUrl']);if(setting.length)out.push('Pengaturan: '+setting.join(', ')+' diubah');
 return out;
}
export type {Article};
