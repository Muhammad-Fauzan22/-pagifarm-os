import {cmsSchemas,sectionLabels,type CatalogProduct,type CatalogProgram,type CmsPost,type PageContent,type PageSection,type SectionType} from '@/domain/websiteCms';
export type CatalogItem=CatalogProduct|CatalogProgram;
export type Row=Record<string,unknown>;
export type Field={k:string;label:string;kind?:'area'|'photo'|'photo?'|'button'|'number'|'picks'|'choice'|'items';max?:number;hint?:string;options?:{value:string;label:string}[];from?:'catalog_products'|'catalog_programs';item?:{name:string;fields:Field[];empty:Row;max:number}};
const title:Field={k:'title',label:'Judul',max:160},text:Field={k:'text',label:'Teks',kind:'area',max:2000};
const card=(name:string,max:number,meta:string):Field=>({k:'items',label:name,kind:'items',item:{name,max,empty:{title:'',text:''},fields:[{k:'title',label:'Judul',max:120},{k:'text',label:'Penjelasan',kind:'area',max:600},{k:'meta',label:meta,max:80},{k:'image',label:'Foto',kind:'photo?'}]}});
const button=(k:string,label:string):Field=>({k,label,kind:'button'});
export const SECTION_FIELDS:Record<SectionType,Field[]>={
 hero:[{k:'eyebrow',label:'Tulisan kecil di atas judul',max:80},title,text,{k:'image',label:'Foto',kind:'photo'},button('primary','Tombol utama'),button('secondary','Tombol kedua')],
 text:[title,text,{k:'image',label:'Foto',kind:'photo?'},button('button','Tombol')],
 products:[title,text,{k:'picks',label:'Produk yang ditampilkan',kind:'picks',from:'catalog_products',hint:'Kosongkan semua untuk menampilkan produk menurut urutannya.'},{k:'limit',label:'Paling banyak',kind:'number',max:12}],
 programs:[title,text,{k:'picks',label:'Program yang ditampilkan',kind:'picks',from:'catalog_programs',hint:'Kosongkan semua untuk menampilkan program menurut urutannya.'},{k:'limit',label:'Paling banyak',kind:'number',max:12}],
 schedule:[title,{...text,hint:'Tanggalnya diatur di tab Pelatihan. Bagian ini hilang sendiri bila tidak ada jadwal terbuka.'}],
 steps:[title,text,card('Langkah',12,'Keterangan singkat, misalnya 7–15 hari')],
 cards:[title,text,card('Kartu',24,'Keterangan singkat')],
 gallery:[title,text,{k:'items',label:'Foto',kind:'items',item:{name:'Foto',max:24,empty:{image:'',alt:'',caption:''},fields:[{k:'image',label:'Foto',kind:'photo'},{k:'caption',label:'Tulisan di bawah foto',max:200}]}}],
 videos:[title,{...text,hint:'Videonya diatur di tab Video.'}],
 articles:[title,text,{k:'limit',label:'Jumlah panduan',kind:'number',max:12}],
 faq:[title,text,{k:'items',label:'Pertanyaan',kind:'items',item:{name:'Pertanyaan',max:30,empty:{q:'',a:''},fields:[{k:'q',label:'Pertanyaan',max:200},{k:'a',label:'Jawaban',kind:'area',max:1500}]}}],
 contact:[title,text,{k:'address',label:'Alamat',kind:'area',max:300},{k:'hours',label:'Jam buka',kind:'area',max:300},{k:'mapsUrl',label:'Tautan Google Maps',max:1000}],
 tool:[title,text,{k:'tool',label:'Alat',kind:'choice',options:[{value:'nutrient',label:'Penghitung AB Mix'},{value:'garden',label:'Perancang kebun kecil'},{value:'growth',label:'Simulasi kondisi tumbuh'}]}],
 cta:[title,text,button('primary','Tombol utama'),button('secondary','Tombol kedua')],
};
export const SECTION_HELP:Record<SectionType,string>={hero:'Foto besar dan judul di paling atas',text:'Paragraf dengan foto di sampingnya',products:'Produk dari tab Produk',programs:'Program dari tab Pelatihan',schedule:'Tanggal pelatihan yang masih dibuka',steps:'Langkah bernomor',cards:'Beberapa poin singkat',gallery:'Kumpulan foto',videos:'Video dari tab Video',articles:'Panduan terbaru',faq:'Pertanyaan yang bisa dibuka',contact:'Alamat, jam buka, dan peta',tool:'Alat hitung atau simulasi',cta:'Kotak ajakan dengan tombol'};
export function newSection(type:SectionType,taken:string[]):PageSection{
 let id:string=type,n=2;while(taken.includes(id))id=type+'-'+n++;
 const extra:Partial<Record<SectionType,Row>>={hero:{eyebrow:'',image:'',alt:''},text:{image:'',alt:''},products:{picks:[],limit:8},programs:{picks:[],limit:3},steps:{items:[]},cards:{items:[]},gallery:{items:[]},articles:{limit:3},faq:{items:[]},contact:{address:'',hours:'',mapsUrl:''},tool:{tool:'nutrient'}};
 return {id,type,title:sectionLabels[type],text:'',...extra[type]} as PageSection;
}
export const moved=<T,>(rows:T[],from:number,to:number)=>{const a=rows.slice();a.splice(to,0,...a.splice(from,1));return a;};
export function problemOf(page:PageContent):{section?:string;message:string}|null{
 const untitled=page.sections.find(s=>s.type==='hero'&&!s.hidden&&!s.title.trim());if(untitled)return {section:untitled.id,message:'Bagian “Pembuka” belum lengkap: judulnya masih kosong.'};
 const r=cmsSchemas.pages.safeParse(page);if(r.success)return null;
 const i=r.error.issues[0],at=i.path[0]==='sections'&&typeof i.path[1]==='number'?page.sections[i.path[1]]:undefined;
 return {section:at?.id,message:(at?`Bagian “${at.title||sectionLabels[at.type]}” belum lengkap: `:'Judul halaman belum lengkap: ')+i.message};
}
/** Harga yang diketik langsung berlaku. Tanpa tanggal, harga berlaku sampai diubah lagi. */
export function withPrice(d:CatalogItem,price:number|null):CatalogItem{return {...d,price_idr:price,price_confirmed:price!==null,until_changed:price!==null&&!d.price_valid_until,price_valid_until:price===null?null:d.price_valid_until,reference_price_idr:price!==null&&d.reference_price_idr!==null&&d.reference_price_idr<price?null:d.reference_price_idr};}
const isIllustration=(src:string)=>src.startsWith('/images/')&&!src.startsWith('/images/kebun/');
/** Foto asli menggantikan ilustrasi: keterangan "Gambar ilustrasi" di deskripsi dan keterangan foto ikut dibersihkan. */
export function withPhoto(d:CatalogItem,image:string,alt:string):CatalogItem{
 if(image===d.image||!image||isIllustration(image))return {...d,image,image_alt:alt};
 const description=d.description.replace(/Gambar ilustrasi;\s*(\S)/gi,(_,c:string)=>c.toUpperCase()).replace(/\s*Gambar ilustrasi\./gi,'').trim()||d.description;
 return {...d,image,image_alt:/^ilustrasi/i.test(alt)||!alt?d.name.slice(0,140):alt,description};
}
export const phoneOf=(url:string)=>/^https:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{9,15})/.exec(url)?.[1]??'';
/** Menerima 0813…, +62 813…, atau tautan wa.me. */
export function whatsappUrl(text:string):string{const n=text.replace(/\D/g,'').replace(/^0/,'62').replace(/^8/,'628');return n?'https://wa.me/'+n:'';}
export function platformOf(url:string):CmsPost['platform']{return /tiktok\.com/i.test(url)?'tiktok':/youtu/i.test(url)?'youtube':/\.mp4(\?|$)/i.test(url)?'local':'instagram';}
