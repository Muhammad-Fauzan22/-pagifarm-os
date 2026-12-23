import {useEffect,useState} from 'react';
import {Button,Card,Input,Textarea,Select} from '@/components/ui';
import {appEnv} from '@/lib/env';
import {cmsPages,type CmsDraft,type CmsSettings,type CatalogProduct,type CatalogProgram} from '@/domain/websiteCms';
import {WebsiteImageUpload} from './WebsiteImageUpload';

function change<T>(a:T[],i:number,v:Partial<T>){return a.map((x,j)=>i===j?{...x,...v}:x);}
function Actions<T>({rows,i,set}:{rows:T[];i:number;set:(r:T[])=>void}){
 const move=(n:number)=>{const a=rows.slice();a.splice(n,0,...a.splice(i,1));set(a);};
 return <div className="flex gap-2 flex-wrap">
 <Button type="button" variant="outline" disabled={!i} onClick={()=>move(i-1)}>Naik</Button>
 <Button type="button" variant="outline" disabled={i===rows.length-1} onClick={()=>move(i+1)}>Turun</Button>
 <Button type="button" variant="outline" onClick={()=>{if(window.confirm('Keluarkan dari draf ini?'))set(rows.filter((_,j)=>i!==j));}}>Keluarkan</Button></div>;
}
type Nav=NonNullable<CmsSettings['navigation']>;
const routes:Nav[number]['path'][]=['/','/belanja','/program','/kebun-kami','/panduan','/tentang','/kontak'];
const labels=['Beranda','Belanja','Pelatihan & Eduwisata','Kebun Kami','Panduan','Tentang Kami','Kontak'];
const defaults:Nav=routes.slice(0,6).map((path,i)=>({path,label:labels[i],children:[]}));
export function Studio({v,set}:{v:CmsSettings;set:(v:CmsSettings)=>void}){
 const nav=v.navigation??defaults,blocks=v.blocks??[];
 const menu=(navigation:Nav)=>set({...v,navigation});
 const content=(b:typeof blocks)=>set({...v,blocks:b});
 return <>
 <details className="space-y-3"><summary className="cursor-pointer font-semibold">Menu utama dan dropdown</summary>
 <p>Perubahan mengganti menu bawaan. Lengkapi dropdown sebelum menerbitkan.</p>
 {nav.map((n,i)=>{const edit=(x:Partial<typeof n>)=>menu(change(nav,i,x));return <Card className="space-y-3" key={i}>
 <Input required label="Nama menu" value={n.label} onChange={e=>edit({label:e.target.value})}/>
 <Select label="Halaman" options={routes.map((value,j)=>({value,label:labels[j]}))} value={n.path} onChange={e=>edit({path:e.target.value as typeof n.path})}/>
 {n.children.map((c,j)=><div className="pl-3 border-l space-y-2" key={j}>
 <Input required label="Nama submenu" value={c.label} onChange={e=>edit({children:change(n.children,j,{label:e.target.value})})}/>
 <Input required label="Alamat internal" hint="Contoh /belanja/sayuran-segar" value={c.path} onChange={e=>edit({children:change(n.children,j,{path:e.target.value})})}/>
 <Actions rows={n.children} i={j} set={children=>edit({children})}/></div>)}
 <Button type="button" variant="outline" onClick={()=>edit({children:[...n.children,{label:'',path:n.path}]})}>Tambah submenu</Button>
 <Actions rows={nav} i={i} set={menu}/></Card>;})}
 <Button type="button" disabled={nav.length>=routes.length} onClick={()=>menu([...nav,{label:'',path:routes.find(p=>!nav.some(n=>n.path===p))??'/',children:[]}])}>Tambah menu</Button>
 <Button type="button" variant="outline" onClick={()=>{if(confirm('Kembalikan menu bawaan?'))set({...v,navigation:undefined});}}>Gunakan menu bawaan</Button></details>
 <details className="space-y-3"><summary className="cursor-pointer font-semibold">Artikel, galeri dan FAQ</summary>
 <p>Semua bagian di sini akan tampil setelah Owner menerbitkan pengaturan. Keluarkan bagian yang belum siap.</p>
 {blocks.map((b,i)=>{const edit=(x:Partial<typeof b>)=>content(change(blocks,i,x));return <Card key={i} className="space-y-3">
 <Select label="Halaman" options={cmsPages.map((value,j)=>({value,label:['Beranda','Program','Kebun','Panduan','Belanja','Tentang','Kontak'][j]}))} value={b.page} onChange={e=>edit({page:e.target.value as typeof b.page})}/>
 <Select label="Bagian" options={['faq','article','gallery'].map((value,j)=>({value,label:['FAQ','Artikel','Galeri'][j]}))} value={b.kind} onChange={e=>edit({kind:e.target.value as typeof b.kind})}/>
 <Input required label="Judul atau pertanyaan" value={b.title} onChange={e=>edit({title:e.target.value})}/>
 <Textarea required label="Isi atau jawaban" value={b.body} onChange={e=>edit({body:e.target.value})}/>
 <Input label="URL foto" value={b.photo} onChange={e=>edit({photo:e.target.value,rights:false})}/>
 <WebsiteImageUpload onUploaded={photo=>edit({photo,rights:false})}/>
 {b.photo&&<><Input required label="Deskripsi foto" value={b.alt} onChange={e=>edit({alt:e.target.value})}/><label><input type="checkbox" checked={b.rights} onChange={e=>edit({rights:e.target.checked})}/> Foto boleh diterbitkan</label></>}
 <Actions rows={blocks} i={i} set={content}/></Card>;})}
 <Button type="button" onClick={()=>content([...blocks,{kind:'faq',page:'guides',title:'',body:'',photo:'',alt:'',rights:false}])}>Tambah bagian</Button></details></>;
}
export function Offer({v,update}:{v:CatalogProduct|CatalogProgram;update:(x:Partial<CatalogProduct>|Partial<CatalogProgram>)=>void}){
 const rows='audience' in v?v.sessions??[]:[];
 return <>
 <Input label="Deskripsi gambar" maxLength={140} value={v.image_alt??''} onChange={e=>update({image_alt:e.target.value})}/>
 <Input label="Urutan tampil" type="number" min={0} max={9999} value={v.sort_order??0} onChange={e=>update({sort_order:Number(e.target.value)})}/>
 {'unit_label' in v?<><Input label="Kelompok varian" hint="Samakan kode pada produk sejenis. Tiap kemasan memiliki harga dan SKU sendiri." value={v.family??''} onChange={e=>update({family:e.target.value})}/>
 <Select label="Ketersediaan publik" value={v.availability??'ask'} options={[{value:'ask',label:'Tanyakan dahulu'},{value:'available',label:'Tersedia'},{value:'sold-out',label:'Habis'}]} onChange={e=>update({availability:e.target.value as CatalogProduct['availability'],availability_until:null})}/>
 {v.availability&&v.availability!=='ask'&&<Input required type="date" label="Status berlaku sampai (WIB)" value={v.availability_until??''} onChange={e=>update({availability_until:e.target.value||null})}/>}</>:<>
 <Select label="Dasar harga" options={[{value:'ask',label:'Konfirmasi'},{value:'person',label:'Per peserta'},{value:'group',label:'Per grup'}]} value={v.price_basis??'ask'} onChange={e=>update({price_basis:e.target.value as CatalogProgram['price_basis']})}/>
 {rows.map((r,i)=>{const edit=(x:Partial<typeof r>)=>update({sessions:change(rows,i,x)});return <Card key={i} className="space-y-2">
 <Input type="date" required label="Tanggal program" value={r.date} onChange={e=>edit({date:e.target.value})}/>
 <Input type="date" required max={r.date} label="Pendaftaran terakhir (WIB)" value={r.deadline} onChange={e=>edit({deadline:e.target.value})}/>
 <Input type="number" min={0} required label="Sisa kursi terkonfirmasi" value={r.remaining} onChange={e=>edit({remaining:Number(e.target.value)})}/>
 <label><input type="checkbox" checked={r.closed} onChange={e=>edit({closed:e.target.checked})}/> Tutup tanggal ini</label>
 <Actions rows={rows} i={i} set={sessions=>update({sessions})}/></Card>;})}
 <Button type="button" variant="outline" onClick={()=>update({sessions:[...rows,{date:'',deadline:'',remaining:0,closed:false}]})}>Tambah jadwal</Button></>}
 </>;
}

export function Media({data,pick}:{data:CmsDraft;pick?:(url:string)=>void}){
 const refs=new Map<string,string[]>();
 for(const entries of Object.values(data.groups))for(const {id,data:d} of entries){
 const photos=Array.isArray(d.blocks)?d.blocks.map(b=>b.photo):[];
 for(const src of [d.image,d.thumbnail_url,d.heroImageUrl,...photos])if(typeof src==='string'&&src)refs.set(src,[...(refs.get(src)??[]),String(d.name??d.title??id)]);
 }
 return <details className="space-y-3"><summary className="cursor-pointer font-semibold">Pustaka media • {refs.size} gambar</summary>
 <p className="text-sm">Gambar yang dirujuk draf tetap disimpan. Muat ulang draf untuk memperbarui tautan pratinjau setelah 15 menit.</p>
 <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{Array.from(refs,([src,names])=><Card key={src} className="space-y-2 text-xs break-words">
 <img className="aspect-square object-contain w-full" loading="lazy" src={data.previews?.[src]??src.replace(/^\/images\/catalog\//,'/catalog-source/')} alt={names.join(', ')}/>
 <p>{names.join(' • ')}</p>{pick&&<Button type="button" variant="outline" onClick={()=>pick(src)}>Pilih foto</Button>}</Card>)}</div></details>;
}
type Item=Record<string,unknown>;
type Snapshot={revision:number;payload:{strings:Record<string,string>;settings:Item;catalog_products:Item[];catalog_programs:Item[];posts:Item[];placements:Item[];sections:Item[]}};
const stable=(v:unknown):string=>v&&typeof v==='object'?Array.isArray(v)?'['+v.map(stable).join(',')+']':JSON.stringify(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):JSON.stringify(v);
export function Review({data,approve}:{data:CmsDraft;approve:(value:boolean)=>void}){
 const [live,set]=useState<Snapshot|null>(),[failed,fail]=useState(false);
 useEffect(()=>{const c=new AbortController();approve(false);
 void fetch(appEnv.supabaseUrl+'/rest/v1/pf_website_publication?id=eq.1&select=revision,payload',{cache:'no-store',signal:c.signal,headers:{apikey:appEnv.supabasePublishableKey}}).then(async r=>{
 if(!r.ok)throw Error();const rows=await r.json() as Snapshot[];
 if(!Array.isArray(rows)||(rows[0]?.revision??null)!==data.published_revision)throw Error();
 if(!c.signal.aborted)set(rows[0]??null);
 }).catch(()=>{if(!c.signal.aborted)fail(true);});return()=>c.abort();},[data.revision,data.published_revision,approve]);
 if(failed)return <p role="alert">Publikasi tidak dapat dibandingkan. Muat ulang draf terlebih dahulu.</p>;
 if(live===undefined)return <p role="status">Membandingkan revisi…</p>;
 const p=live?.payload,g=data.groups,lines:string[]=[];
 const diff=(label:string,a:Item,b:Item)=>{for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(stable(a[k])!==stable(b[k]))lines.push(label+' · '+k+' — '+(k in b?k in a?'diubah':'ditambahkan':'ditarik'));};
 diff('Teks',p?.strings??{},Object.fromEntries(g.site_strings.map(x=>[x.id,x.data.value])));
 diff('Pengaturan',p?.settings??{},g.site_settings[0]?.data??{});
 const eligible=g.content_posts.filter(r=>r.data.status==='ready'&&r.data.rights_confirmed&&g.content_placements.some(x=>x.data.content_id===r.id&&x.data.is_active));
 for(const [name,old,rows] of [
 ['Produk',p?.catalog_products,g.catalog_products.filter(r=>r.data.status==='ready'&&r.data.rights_confirmed&&data.catalog_inventory.some(i=>i.id===r.data.inventory_item_id))],
 ['Program',p?.catalog_programs,g.catalog_programs.filter(r=>r.data.status==='ready'&&r.data.rights_confirmed)],
 ['Video',p?.posts,eligible],['Penempatan',p?.placements,g.content_placements.filter(x=>x.data.is_active&&eligible.some(r=>r.id===x.data.content_id))],['Bagian',p?.sections,g.page_sections]
 ] as const){
 const clean=(d:Item)=>Object.fromEntries(Object.entries(d).filter(([k])=>!['id','rights_confirmed','review_note','inventory_item_id','status','media_type','tags'].includes(k)).map(([k,v])=>[k,!d.price_confirmed&&['price_idr','reference_price_idr'].includes(k)?null:v]));
 diff(name,Object.fromEntries((old??[]).map(x=>[String(x.id??String(x.page_key)+':'+x.section_key),clean(x)])),Object.fromEntries(rows.map(x=>[x.id,clean(x.data)])));
 }
 return <div className="space-y-2"><p className="font-semibold">Publikasi {live?.revision??'pertama'} → draf {data.revision}</p>
 <ul className="max-h-48 overflow-auto text-sm">{lines.map(x=><li key={x}>{x}</li>)}</ul>
 <label><input type="checkbox" onChange={e=>approve(e.target.checked)}/> Saya telah memeriksa seluruh revisi, hak media, harga dan item yang ditarik.</label></div>;
}
