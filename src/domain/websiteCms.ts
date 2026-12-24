import { z } from 'zod';

export const cmsGroups=['site_settings','site_strings','page_sections','content_posts','content_placements','catalog_products','catalog_programs','pages','articles'] as const;
export type CmsGroup=typeof cmsGroups[number];
export const cmsPages=['homepage','programs','farm','guides','shop','about','contact'] as const;
export const videoPages=['homepage','programs','farm','guides'] as const;
export const siteStringLabels={
  'home.hero.title':'Beranda — judul utama',
  'home.hero.subtitle':'Beranda — deskripsi utama',
  'home.hero.cta_primary':'Beranda — tombol belanja',
  'home.hero.cta_secondary':'Beranda — tombol program',
  'shop.search.placeholder':'Belanja — pencarian',
  'shop.price.disclaimer':'Belanja — catatan harga',
  'programs.heading':'Program — judul',
  'programs.history.heading':'Program — judul riwayat',
  'videos.heading':'Video — judul galeri',
  'videos.subtitle':'Video — deskripsi galeri',
  'shop.heading':'Belanja — judul',
  'farm.heading':'Kebun — judul',
  'farm.subtitle':'Kebun — deskripsi',
  'guides.heading':'Panduan — judul',
  'guides.subtitle':'Panduan — deskripsi',
  'about.heading':'Tentang — judul',
  'about.subtitle':'Tentang — deskripsi',
  'contact.heading':'Kontak — judul',
  'cart.heading':'Keranjang — judul',
  'cart.empty.title':'Keranjang — judul kosong',
  'cart.empty.desc':'Keranjang — deskripsi kosong',
  'notfound.heading':'404 — judul',
  'footer.copyright':'Footer — informasi hak cipta',
} as const;
export const cmsStringKeys=Object.keys(siteStringLabels);
const safeKey=z.string().regex(/^[a-zA-Z0-9._:-]{1,100}$/);
const txt=(max:number)=>z.string().trim().max(max);
const required=(max:number)=>txt(max).min(1);
function https(v:string) {
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch{return false;}
}
const publicAsset=z.string().max(1000).refine(v=>!v||(/^\/(images|videos)\/[a-zA-Z0-9/_\-.]+$/.test(v)&&!v.includes('..'))||https(v),'Gunakan HTTPS atau aset lokal /images/ atau /videos/.');
const publicLink=z.string().max(1000).refine(v=>!v||https(v),'Gunakan URL HTTPS.');
const platforms=['instagram','tiktok','youtube','local'] as const;
export function validVideoSource(platform:typeof platforms[number],value:string):boolean{
  if(platform==='local')return publicAsset.safeParse(value).success&&/\.mp4(?:\?|$)/i.test(value);
  if(!https(value))return false;
  const u=new URL(value),host=u.hostname.replace(/^www\./,'');
  if(platform==='instagram')return ['instagram.com','m.instagram.com'].includes(host)&&/^\/(?:[\w.]+\/)?(reel|reels|p)\/[\w-]+\/?$/.test(u.pathname);
  if(platform==='tiktok')return ['tiktok.com','m.tiktok.com'].includes(host)&&/^\/@[\w.-]+\/video\/\d+\/?$/.test(u.pathname);
  return (host==='youtu.be'&&/^\/[\w-]{11}\/?$/.test(u.pathname))||(['youtube.com','m.youtube.com'].includes(host)&&((u.pathname==='/watch'&&/^[\w-]{11}$/.test(u.searchParams.get('v')??''))||/^\/(shorts|embed)\/[\w-]{11}\/?$/.test(u.pathname)));
}
const settingsSchema=z.strictObject({
  brandName:txt(120),tagline:txt(300),heroImageUrl:publicAsset,
  whatsappUrl:publicLink,instagramUrl:publicLink,tiktokUrl:publicLink,
  email:txt(160).refine(v=>!v||z.email().safeParse(v).success),
  announcement:txt(300),
  navigation:z.array(z.strictObject({label:required(48),path:z.enum(['/','/belanja','/program','/kemitraan','/kebun-kami','/panduan','/tentang','/kontak']),children:z.array(z.strictObject({label:required(56),path:z.string().regex(/^\/(belanja|program|produk|panduan|kebun-kami|kontak|tentang)(\/[a-z0-9-]+)?$/)})).max(12)})).min(1).max(8).refine(items=>new Set(items.map(i=>i.path)).size===items.length,'Menu tidak boleh berulang').optional(),
  blocks:z.array(z.strictObject({page:z.enum(cmsPages),kind:z.enum(['faq','article','gallery']),title:required(120),body:required(2000),photo:publicAsset,alt:txt(140),rights:z.boolean()}).refine(b=>(!b.photo||(b.rights&&!!b.alt))&&(b.kind!=='gallery'||!!b.photo),'Lengkapi foto, teks alternatif dan izin publikasi')).max(40).optional()
});
const stringSchema=z.strictObject({value:required(1200)});
const sectionSchema=z.strictObject({page_key:z.enum(videoPages),section_key:z.literal('video-gallery'),is_visible:z.boolean()});
const postSchema=z.strictObject({
  title:required(160),caption:txt(2000),platform:z.enum(platforms),format:z.enum(['vertical','landscape']),source_url:required(1000),thumbnail_url:publicAsset,
  category:z.enum(['Tour & Edukasi','Reels & TikTok','Behind the Scenes']),duration_label:txt(40),status:z.enum(['draft','ready','archived']),
  rights_confirmed:z.boolean()
}).superRefine((v,ctx)=>{
  if(!validVideoSource(v.platform,v.source_url))ctx.addIssue({code:'custom',path:['source_url'],message:'Masukkan tautan video lengkap yang sesuai platform (bukan URL profil atau short link).'});
  if(v.status==='ready'&&(!v.rights_confirmed||!v.thumbnail_url))ctx.addIssue({code:'custom',message:'Konten siap terbit membutuhkan konfirmasi hak publikasi dan gambar thumbnail.'});
});
const placementSchema=z.strictObject({content_id:safeKey,page_key:z.enum(videoPages),section_key:z.literal('video-gallery'),sort_order:z.number().int().min(0).max(10000),is_active:z.boolean()});
const money=z.number().int().min(0).max(1_000_000_000_000).nullable();
const priceDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const x=new Date(d+'T00:00:00Z');return Number.isFinite(x.getTime())&&x.toISOString().slice(0,10)===d;}).nullable();
const catalogBase={image_alt:txt(140).optional(),sort_order:z.number().int().min(0).max(9999).optional(),name:required(160),description:required(2000),image:publicAsset,status:z.enum(['draft','ready','archived']),rights_confirmed:z.boolean(),price_idr:money,reference_price_idr:money,until_changed:z.boolean().optional(),price_confirmed:z.boolean(),price_valid_until:priceDate,review_note:txt(1000)};
function catalogReview(v:{until_changed?:boolean;status:string;rights_confirmed:boolean;image:string;price_confirmed:boolean;price_idr:number|null;reference_price_idr:number|null;price_valid_until:string|null},ctx:z.RefinementCtx){
 if(v.status==='ready'&&(!v.rights_confirmed||!v.image))ctx.addIssue({code:'custom',message:'Konfirmasi hak gambar dan lengkapi gambar sebelum siap terbit.'});
 if(v.price_confirmed&&(v.price_idr===null||(!v.price_valid_until&&!v.until_changed)||(!!v.price_valid_until&&!!v.until_changed)))ctx.addIssue({code:'custom',message:'Isi nominal dan pilih satu masa berlaku harga.'});
 if(v.reference_price_idr!==null&&v.price_idr!==null&&v.reference_price_idr<v.price_idr)ctx.addIssue({code:'custom',message:'Harga normal tidak boleh lebih rendah dari harga penawaran.'});
}
const productSchema=z.strictObject({...catalogBase,availability:z.enum(['ask','available','sold-out']).optional(),availability_until:priceDate.optional(),family:txt(64).optional(),inventory_item_id:txt(120),category:z.enum(['sayuran-segar','nutrisi-media','benih','alat-hidroponik','perlengkapan','starter-kit']),unit_label:required(80),weight_grams:z.number().int().positive().max(1_000_000).nullable()}).superRefine((v,ctx)=>{
 catalogReview(v,ctx);if(v.availability&&v.availability!=='ask'&&!v.availability_until)ctx.addIssue({code:'custom',message:'Isi batas konfirmasi ketersediaan.'});
});
const programSchema=z.strictObject({...catalogBase,price_basis:z.enum(['person','group','ask']).optional(),
 sessions:z.array(z.strictObject({date:priceDate.unwrap(),deadline:priceDate.unwrap(),remaining:z.number().int().min(0).max(100000),closed:z.boolean()}).refine(r=>r.deadline<=r.date,'Penutupan melewati jadwal')).max(90).refine(a=>new Set(a.map(x=>x.date)).size===a.length,'Jadwal ganda').optional(),category:z.enum(['outing-class','workshop','private-class','institusi-korporasi','sertifikasi-bnsp']),audience:required(160),duration:required(100),benefits:z.array(required(200)).max(30),min_participants:z.number().int().positive().nullable(),max_participants:z.number().int().positive().nullable()}).superRefine((v,ctx)=>{
 catalogReview(v,ctx);if(v.min_participants!==null&&v.max_participants!==null&&v.min_participants>v.max_participants)ctx.addIssue({code:'custom',message:'Batas peserta tidak valid.'});
});
// Halaman = daftar bagian berurutan. Website dan Website Manager memakai aturan yang sama.
export const sitePages=['home','shop','programs','partners','farm','guides','about','contact'] as const;
export type SitePage=typeof sitePages[number];
export const sitePageMeta:Record<SitePage,{label:string;path:string}>={
  home:{label:'Beranda',path:'/'},shop:{label:'Belanja',path:'/belanja'},programs:{label:'Pelatihan',path:'/program'},partners:{label:'Kemitraan',path:'/kemitraan'},farm:{label:'Kebun Kami',path:'/kebun-kami'},
  guides:{label:'Panduan',path:'/panduan'},about:{label:'Tentang Kami',path:'/tentang'},contact:{label:'Kontak',path:'/kontak'},
};
const siteLink=z.string().max(300).refine(v=>/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)?)?$/.test(v)||https(v),'Gunakan halaman website (contoh /belanja) atau alamat HTTPS.');
const button=z.strictObject({label:required(48),path:siteLink});
const base={id:z.string().regex(/^[a-z0-9-]{1,40}$/),hidden:z.boolean().optional(),title:txt(160),text:txt(2000)};
const photo={image:publicAsset,alt:txt(140)};
const point=z.strictObject({title:required(120),text:txt(600),meta:txt(80).optional(),image:publicAsset.optional(),alt:txt(140).optional()});
const picks=z.array(z.string().regex(/^[a-z0-9-]{1,100}$/)).max(12);
const limit=z.number().int().min(1).max(12);
export const pageSectionSchema=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('hero'),...base,...photo,eyebrow:txt(80),primary:button.optional(),secondary:button.optional()}),
  z.strictObject({type:z.literal('text'),...base,...photo,button:button.optional()}),
  z.strictObject({type:z.literal('products'),...base,picks,limit}),
  z.strictObject({type:z.literal('programs'),...base,picks,limit}),
  z.strictObject({type:z.literal('schedule'),...base}),
  z.strictObject({type:z.literal('steps'),...base,items:z.array(point).max(12)}),
  z.strictObject({type:z.literal('cards'),...base,items:z.array(point).max(24)}),
  z.strictObject({type:z.literal('gallery'),...base,items:z.array(z.strictObject({...photo,caption:txt(200)}).refine(p=>!!p.image&&!!p.alt,'Lengkapi foto dan deskripsinya.')).max(24)}),
  z.strictObject({type:z.literal('videos'),...base}),
  z.strictObject({type:z.literal('articles'),...base,limit}),
  z.strictObject({type:z.literal('faq'),...base,items:z.array(z.strictObject({q:required(200),a:required(1500)})).max(30)}),
  z.strictObject({type:z.literal('contact'),...base,address:txt(300),hours:txt(300),mapsUrl:publicLink}),
  z.strictObject({type:z.literal('tool'),...base,tool:z.enum(['garden','growth','nutrient'])}),
  z.strictObject({type:z.literal('cta'),...base,primary:button.optional(),secondary:button.optional()}),
]);
export type PageSection=z.infer<typeof pageSectionSchema>;
export type SectionType=PageSection['type'];
export const sectionLabels:Record<SectionType,string>={hero:'Pembuka',text:'Teks dan foto',products:'Produk pilihan',programs:'Program pilihan',schedule:'Jadwal terbuka',steps:'Tahapan',cards:'Kartu',gallery:'Galeri foto',videos:'Video',articles:'Artikel',faq:'Tanya jawab',contact:'Alamat dan jam buka',tool:'Simulasi',cta:'Ajakan'};
const pageSchema=z.strictObject({title:required(70),description:required(200),image:publicAsset,sections:z.array(pageSectionSchema).max(24).refine(a=>new Set(a.map(s=>s.id)).size===a.length,'ID bagian tidak boleh ganda.')});
export type PageContent=z.infer<typeof pageSchema>;
const articleSchema=z.strictObject({title:required(160),category:required(60),summary:required(300),...photo,sort_order:z.number().int().min(0).max(9999),status:z.enum(['draft','ready','archived']),sections:z.array(z.strictObject({heading:txt(160),body:required(4000)})).min(1).max(20)});
export type Article=z.infer<typeof articleSchema>;
export type CatalogProduct=z.infer<typeof productSchema>;
export type CatalogProgram=z.infer<typeof programSchema>;
export const cmsSchemas={site_settings:settingsSchema,site_strings:stringSchema,page_sections:sectionSchema,content_posts:postSchema,content_placements:placementSchema,catalog_products:productSchema,catalog_programs:programSchema,pages:pageSchema,articles:articleSchema};
export type CmsSettings=z.infer<typeof settingsSchema>;
export type CmsPost=z.infer<typeof postSchema>;
export type CmsPlacement=z.infer<typeof placementSchema>;
export type CmsEntry={id:string;data:Record<string,unknown>};
export type CmsDraft={previews?:Record<string,string>;revision:number;published_revision:number|null;published_at:string|null;catalog_inventory:{id:string;name:string;sku:string;unit:string}[];groups:Record<CmsGroup,CmsEntry[]>};
export const emptySettings:CmsSettings={brandName:'',tagline:'',heroImageUrl:'',whatsappUrl:'',instagramUrl:'',tiktokUrl:'',email:'',announcement:''};
export const emptyPost:CmsPost={title:'',caption:'',platform:'instagram',format:'vertical',source_url:'',thumbnail_url:'',category:'Reels & TikTok',duration_label:'',status:'draft',rights_confirmed:false};
export function parseCmsMutation(groupInput:unknown,idInput:unknown,data:unknown){
  const group=z.enum(cmsGroups).parse(groupInput),id=safeKey.parse(idInput);
  if(group==='site_settings'&&id!=='global')throw new Error('Pengaturan global tidak valid.');
  if(group==='site_strings'&&!cmsStringKeys.includes(id))throw new Error('Teks belum terhubung ke komponen website.');
  if(group==='page_sections'&&!videoPages.some(p=>id===p+':video-gallery'))throw new Error('Section belum didukung.');
  if(group==='pages'&&!sitePages.some(p=>p===id))throw new Error('Halaman tidak dikenal.');
  if((group==='catalog_products'||group==='catalog_programs'||group==='articles')&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw new Error('Slug katalog harus huruf kecil, angka, dan tanda hubung.');
  const parsed=data===null?null:cmsSchemas[group].parse(data);
  if(group==='site_strings'&&parsed&&(/\.heading$|\.title$|\.cta_(primary|secondary)$/.test(id))&&(parsed as {value:string}).value.length>150)throw new Error('Judul atau tombol maksimal 150 karakter.');
  if(group==='page_sections'&&parsed&&id!==(parsed as z.infer<typeof sectionSchema>).page_key+':video-gallery')throw new Error('ID section tidak sesuai.');
  if(group==='content_placements'&&parsed){const p=parsed as CmsPlacement;if(id!==p.content_id+':'+p.page_key)throw new Error('ID penempatan tidak valid.');}
  return {group,id,data:parsed};
}
