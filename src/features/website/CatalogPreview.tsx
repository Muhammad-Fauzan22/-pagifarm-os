import {useState} from 'react';
import type {CmsDraft,CatalogProgram,CatalogProduct} from '@/domain/websiteCms';
import {Button,Card} from '@/components/ui';
import {getJakartaToday} from '@/utils/format';
export function CatalogPreview({data}:{data:CmsDraft}){
 const [all,setAll]=useState(true);
 const rows=[...data.groups.catalog_products,...data.groups.catalog_programs].sort((a,b)=>Number(a.data.sort_order??0)-Number(b.data.sort_order??0)).filter(x=>all||x.data.status==='ready');
 return <div className="space-y-3">
 <Card className="space-y-2"><h2 className="font-semibold">Pratinjau privat katalog</h2>
 <p className="text-sm">Simulasi kartu produk dan pelatihan dari revisi {data.revision}. Tidak mengubah website. Ketersediaan perlu dikonfirmasi.</p>
 <div className="pf-strip pf-substrip"><Button variant={all?'primary':'outline'} onClick={()=>setAll(true)}>Semua draf</Button><Button variant={!all?'primary':'outline'} onClick={()=>setAll(false)}>Siap terbit saja</Button></div></Card>
 {!rows.length&&<Card>Belum ada penawaran siap terbit.</Card>}
 <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{rows.map(row=>{
 const v=row.data as unknown as CatalogProduct|CatalogProgram;
 const preview=data.previews?.[v.image]??v.image.replace(/^\/images\/catalog\//,'/catalog-source/');
 const price=v.price_confirmed&&v.price_idr!==null&&(v.until_changed||v.price_valid_until&&v.price_valid_until>=getJakartaToday())?'Rp '+v.price_idr.toLocaleString('id-ID'):'Konfirmasi harga';
 return <Card key={row.id} className="space-y-2 break-words">
 {preview?<img className="aspect-video object-contain w-full bg-canvas rounded-lg" src={preview} referrerPolicy="no-referrer" alt={v.image_alt||v.name}/>:<p>Belum ada gambar</p>}
 <p className="text-xs text-ink-secondary">{v.status==='ready'?'Siap terbit':v.status==='archived'?'Arsip':'Draf'} · {'unit_label' in v?v.unit_label:v.duration}</p>
 <h3 className="font-semibold">{v.name}</h3><p className="text-sm">{v.description}</p><strong className="block text-forest">{price}</strong>
 {'unit_label' in v?<p>{v.availability_until&&v.availability_until>=getJakartaToday()&&v.availability!=='ask'?(v.availability==='available'?'Tersedia':'Habis'):'Konfirmasi ketersediaan'}</p>:<p>{v.price_basis==='person'?'Per peserta':v.price_basis==='group'?'Per grup':'Konfirmasi satuan harga'} · {v.sessions?.length??0} jadwal dicatat</p>}
 {!v.rights_confirmed&&<p className="text-xs text-ink-secondary">Periksa izin gambar dan detail sebelum terbit.</p>}</Card>})}</div>
 </div>;
}
