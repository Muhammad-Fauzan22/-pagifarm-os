import {describe,it,expect} from 'vitest';
import awal from '@/features/website/isi/awal.json';
import {cmsSchemas,emptySettings,sectionLabels,type CatalogProduct,type PageContent,type SectionType} from '@/domain/websiteCms';
import {describeChanges,sitePayload,withDefaults,type Groups} from '@/domain/websiteDraft';
import {newSection,platformOf,whatsappUrl,withPhoto,withPrice} from '@/features/website/isian';
import {slugOf} from '@/features/website/context';
const base=awal as unknown as Parameters<typeof withDefaults>[1];
const empty={site_settings:[],site_strings:[],page_sections:[],content_posts:[],content_placements:[],catalog_products:[],catalog_programs:[],pages:[],articles:[]} as unknown as Groups;
const product={inventory_item_id:'',name:'Pakcoy',description:'Segar',image:'/images/a.webp',image_alt:'',status:'ready',rights_confirmed:true,price_idr:10000,reference_price_idr:null,until_changed:true,price_confirmed:true,price_valid_until:null,review_note:'',sort_order:1,category:'sayuran-segar',unit_label:'250 g',weight_grams:250,availability:'ask',availability_until:null} as never;
describe('isi website',()=>{
 it('isi awal lolos kontrak yang sama dengan yang dipakai layanan',()=>{
  for(const p of Object.values(base.pages))expect(cmsSchemas.pages.safeParse(p).error?.issues??[]).toEqual([]);
  for(const a of base.articles)expect(cmsSchemas.articles.safeParse(a.data).error?.issues??[]).toEqual([]);
  expect(cmsSchemas.site_settings.safeParse(emptySettings).success).toBe(true);
 });
 it('menyimpan isi awal tanpa diubah tidak dianggap perubahan',()=>{
  const live=sitePayload(empty),all=withDefaults(empty,base);expect(describeChanges(live,sitePayload(all),base)).toEqual([]);
 });
 it('perubahan harga, bagian tersembunyi, dan urutan ditulis dalam bahasa sehari-hari',()=>{
  const a={...empty,catalog_products:[{id:'pakcoy',data:product}]} as Groups,home=base.pages.home as PageContent;
  const b={...empty,catalog_products:[{id:'pakcoy',data:{...(product as object),price_idr:12000}}],pages:[{id:'home',data:{...home,sections:home.sections.map((s,i)=>i===1?{...s,hidden:true}:s)}}]} as unknown as Groups;
  const out=describeChanges(sitePayload(a),sitePayload(b),base);expect(out).toContain('Pakcoy: harga Rp10.000 menjadi Rp12.000');expect(out.some(x=>x.startsWith('Halaman ')&&x.endsWith('tidak tampil lagi'))).toBe(true);expect(out).toHaveLength(2);
 });
 it('setiap jenis bagian baru punya bentuk yang bisa diisi sampai lengkap',()=>{
  const fill:Partial<Record<SectionType,object>>={hero:{image:'/images/kebun/panen.webp',alt:'Panen'},steps:{items:[{title:'a',text:'b'}]},cards:{items:[{title:'a',text:'b'}]},gallery:{items:[{image:'/images/kebun/panen.webp',alt:'Panen',caption:''}]},faq:{items:[{q:'a',a:'b'}]},contact:{address:'Bogor',hours:'Senin'}};
  for(const t of Object.keys(sectionLabels) as SectionType[]){const s={...newSection(t,[t]),text:'Isi',...fill[t]};expect(s.id).toBe(t+'-2');expect([t,cmsSchemas.pages.safeParse({title:'Judul halaman',description:'Penjelasan halaman ini',image:'',sections:[s]}).error?.issues??[]]).toEqual([t,[]]);}
 });
 it('harga yang diketik langsung berlaku dan harga kosong berarti tanya dulu',()=>{
  expect(withPrice(product,15000)).toMatchObject({price_idr:15000,price_confirmed:true,until_changed:true});expect(withPrice(product,null)).toMatchObject({price_idr:null,price_confirmed:false,until_changed:false});
  for(const p of [15000,0,null])expect(cmsSchemas.catalog_products.safeParse(withPrice(product,p)).error?.issues??[]).toEqual([]);
 });
 it('foto asli menghapus tulisan gambar ilustrasi, ilustrasi lain tidak',()=>{
  const d={...(product as CatalogProduct),image:'/images/catalog/pakcoy.png',image_alt:'Ilustrasi produk Pakcoy',description:'Harga per kemasan. Gambar ilustrasi; konfirmasi ketersediaan sebelum memesan.'};
  expect(withPhoto(d,'https://contoh.id/a.webp',d.image_alt)).toMatchObject({image:'https://contoh.id/a.webp',image_alt:'Pakcoy',description:'Harga per kemasan. Konfirmasi ketersediaan sebelum memesan.'});
  expect(withPhoto({...d,description:'Praktik langsung. Gambar ilustrasi. Jadwal menyusul.'},'/images/kebun/panen.webp','Panen')).toMatchObject({image_alt:'Panen',description:'Praktik langsung. Jadwal menyusul.'});
  expect(withPhoto(d,'/images/catalog/kale-nero.webp','Kale')).toMatchObject({description:d.description});
  expect(withPhoto(d,d.image,'Baru')).toMatchObject({image_alt:'Baru',description:d.description});
 });
 it('merapikan nomor, tautan, dan alamat',()=>{
  for(const n of ['0813 9944 9433','+62 813-9944-9433','81399449433'])expect(whatsappUrl(n)).toBe('https://wa.me/6281399449433');expect(whatsappUrl('')).toBe('');
  expect(platformOf('https://www.tiktok.com/@a/video/1')).toBe('tiktok');expect(platformOf('https://youtu.be/abc')).toBe('youtube');expect(slugOf('Selada Romaine (250 g)',['selada-romaine-250-g'])).toBe('selada-romaine-250-g-2');
 });
});
