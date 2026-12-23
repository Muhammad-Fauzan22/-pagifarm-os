import {Media,Offer} from './Studio';
import { useState } from 'react';
import { WebsiteImageUpload } from './WebsiteImageUpload';
import { Eye, Plus } from 'lucide-react';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import type { CatalogProduct, CatalogProgram, CmsDraft, CmsGroup } from '@/domain/websiteCms';
const imageUrl=(data:CmsDraft,url:string)=>data.previews?.[url]??(url.startsWith('/images/catalog/')?url.replace('/images/catalog/','/catalog-source/'):url.startsWith('https://')?url:'');
type Group='catalog_products'|'catalog_programs';
type Draft={group:Group;id:string;value:CatalogProduct|CatalogProgram;sourceImage?:string;isNew:boolean};
const base={name:'',description:'',image:'',status:'draft' as const,rights_confirmed:false,price_idr:null,reference_price_idr:null,price_confirmed:false,price_valid_until:null,review_note:''};
const newProduct:CatalogProduct={...base,inventory_item_id:'',category:'sayuran-segar',unit_label:'',weight_grams:null};
const newProgram:CatalogProgram={...base,category:'workshop',audience:'',duration:'',benefits:[],min_participants:null,max_participants:null};
const categories={catalog_products:['sayuran-segar','nutrisi-media','benih','alat-hidroponik','perlengkapan','starter-kit'],catalog_programs:['outing-class','workshop','private-class','institusi-korporasi','sertifikasi-bnsp']};
export function CatalogEditor({data,busy,mutate,onEdit}:{data:CmsDraft;busy:boolean;mutate:(group:CmsGroup,id:string,value:unknown)=>Promise<boolean>;onEdit:(value:boolean)=>void}){
  const [filter,setFilter]=useState('');
  const [group,setGroup]=useState<Group>('catalog_products'),[draft,setDraft]=useState<Draft|null>(null);
  const open=(v:Draft|null)=>{setDraft(v);onEdit(!!v);};
  const entries=data.groups[group];
  const v=draft?.value;
  const update=(patch:Partial<CatalogProduct>|Partial<CatalogProgram>)=>{if(draft)setDraft({...draft,value:{...draft.value,...patch} as CatalogProduct|CatalogProgram});};
  const num=(x:string)=>x===''?null:Number(x);
  return <div className="space-y-4">
    <div className="pf-strip pf-substrip"><Button variant={group==='catalog_products'?'primary':'outline'} disabled={!!draft} onClick={()=>setGroup('catalog_products')}>Produk</Button><Button variant={group==='catalog_programs'?'primary':'outline'} disabled={!!draft} onClick={()=>setGroup('catalog_programs')}>Paket pelatihan</Button><Button variant="outline" disabled={!!draft||busy} onClick={()=>open({group,id:'',value:group==='catalog_products'?{...newProduct}:{...newProgram},isNew:true})}><Plus className="w-4 h-4"/> Tambah</Button></div>
    <p className="text-sm text-ink-secondary">Periksa harga per kemasan, tautan persediaan dan izin gambar. Stok internal tidak ditampilkan. Tarif pelatihan berlaku per peserta.</p>
    <div className="grid grid-cols-3 gap-2">{(['draft','ready','archived'] as const).map((key,i)=><div key={key} className="border border-line rounded-lg p-3"><p className="text-xs">{['Draf','Siap terbit','Arsip'][i]}</p><strong className="text-xl">{entries.filter(e=>e.data.status===key).length}</strong></div>)}</div>
    {draft&&v&&<Card className="space-y-3">
      <h2 className="font-semibold">Edit {draft.group==='catalog_products'?'produk':'paket pelatihan'}</h2>
      <form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(draft.isNew&&entries.some(x=>x.id===draft.id)){return;}if(await mutate(draft.group,draft.id,v))open(null);}}>
        <Input label="Slug (ID halaman)" required disabled={!draft.isNew} value={draft.id} onChange={e=>setDraft({...draft,id:e.target.value})} hint="Huruf kecil, angka, tanda hubung. Tidak boleh duplikat."/>
        <Input label="Nama" required maxLength={160} value={v.name} onChange={e=>update({name:e.target.value})}/>
        <Select label="Kategori" value={v.category} options={categories[draft.group].map(k=>({value:k,label:k.replace(/-/g,' ')}))} onChange={e=>update({category:e.target.value} as Partial<CatalogProduct>|Partial<CatalogProgram>)}/>
        <Textarea label="Deskripsi" required maxLength={2000} value={v.description} onChange={e=>update({description:e.target.value})}/>
        <Offer v={v} update={update}/>
        <Media data={data} pick={image=>update({image,rights_confirmed:false})}/>
        <Input label="Gambar katalog" value={v.image} maxLength={1000} onChange={e=>update({image:e.target.value,rights_confirmed:false})} hint="Aset kemasan awal tersedia di website kandidat. Untuk gambar baru, gunakan URL HTTPS media resmi."/>
        <WebsiteImageUpload disabled={busy} onUploaded={url=>update({image:url,rights_confirmed:false})}/>
        {imageUrl(data,v.image)&&<img src={imageUrl(data,v.image)} alt={v.name} className="w-40 rounded-lg object-contain" loading="lazy"/>}
        {'inventory_item_id' in v?<div className="grid sm:grid-cols-2 gap-3">
          <Select label="Item persediaan" value={v.inventory_item_id} options={[{value:'',label:'Belum dipetakan'},...data.catalog_inventory.map(i=>({value:i.id,label:i.name+' · '+i.sku+' ('+i.unit+')'}))]} onChange={e=>update({inventory_item_id:e.target.value})}/>
          <Input label="Satuan tampilan" required value={v.unit_label} onChange={e=>update({unit_label:e.target.value})}/>
          <Input label="Berat kemasan (gram)" type="number" min="1" value={v.weight_grams??''} onChange={e=>update({weight_grams:num(e.target.value)})}/>
        </div>:<div className="grid sm:grid-cols-2 gap-3">
          <Input label="Target peserta" required value={v.audience} onChange={e=>update({audience:e.target.value})}/>
          <Input label="Durasi" required value={v.duration} onChange={e=>update({duration:e.target.value})}/>
          <Input label="Minimum peserta" type="number" min="1" value={v.min_participants??''} onChange={e=>update({min_participants:num(e.target.value)})}/>
          <Input label="Maksimum peserta per grup" type="number" min="1" value={v.max_participants??''} onChange={e=>update({max_participants:num(e.target.value)})}/>
          <div className="sm:col-span-2"><Textarea label="Benefit (satu per baris)" rows={5} value={v.benefits.join('\n')} onChange={e=>update({benefits:e.target.value.split('\n')})}/></div>
        </div>}
        <div className="grid sm:grid-cols-2 gap-3">
          <Input label="Harga katalog (Rp)" type="number" step="1" min="0" value={v.price_idr??''} onChange={e=>update({price_idr:num(e.target.value),price_confirmed:false})}/>
          <Input label="Harga pembanding (Rp)" type="number" step="1" min="0" value={v.reference_price_idr??''} onChange={e=>update({reference_price_idr:num(e.target.value),price_confirmed:false})}/>
          <Input label="Harga berlaku sampai" disabled={!!v.until_changed} type="date" value={v.price_valid_until??''} onChange={e=>update({price_valid_until:e.target.value||null,price_confirmed:false})}/>
          <Select label="Status" value={v.status} options={[{value:'draft',label:'Draf'},{value:'ready',label:'Siap terbit'},{value:'archived',label:'Arsip'}]} onChange={e=>update({status:e.target.value as CatalogProduct['status']})}/>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={!!v.until_changed} onChange={e=>update({until_changed:e.target.checked,price_valid_until:null,price_confirmed:false})}/>Harga tetap berlaku sampai diubah.</label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={v.price_confirmed} onChange={e=>update({price_confirmed:e.target.checked})}/>Harga sudah diperiksa sesuai masa berlaku di atas.</label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={v.rights_confirmed} onChange={e=>update({rights_confirmed:e.target.checked})}/>Gambar dan detail telah diverifikasi untuk publikasi.</label>
        <Textarea label="Catatan review internal (tidak ditampilkan)" maxLength={1000} value={v.review_note} onChange={e=>update({review_note:e.target.value})}/>
        <div className="flex gap-2"><Button type="submit" disabled={busy||(draft.isNew&&entries.some(x=>x.id===draft.id))}>Simpan draf</Button><Button variant="outline" disabled={busy} onClick={()=>open(null)}>Batal</Button></div>
      </form>
    </Card>}
    <Input label="Cari nama atau kode" value={filter} onChange={e=>setFilter(e.target.value)}/>
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{entries.filter(e=>(e.id+' '+e.data.name).toLowerCase().includes(filter.trim().toLowerCase())).map(e=>{const value=e.data as unknown as CatalogProduct|CatalogProgram;const preview=imageUrl(data,value.image);return <Card key={e.id} className="space-y-2"><button type="button" className="w-full min-w-0 text-left" disabled={busy||!!draft} onClick={()=>open({group,id:e.id,value,sourceImage:preview,isNew:false})}>{preview?<img className="w-full aspect-square object-contain rounded-lg bg-canvas" alt={value.name} src={preview} loading="lazy" referrerPolicy="no-referrer"/>:<div className="bg-canvas rounded-lg aspect-video flex justify-center items-center"><Eye className="w-7 h-7 text-forest"/></div>}<h3 className="font-semibold mt-2 break-words">{value.name}</h3><p className="text-xs text-ink-secondary">{value.status==='ready'?'Siap terbit':value.status==='archived'?'Arsip':'Draf'} · {'unit_label' in value?value.unit_label+' · ':''} {value.price_idr==null?'Harga belum diisi':new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(value.price_idr)}{!value.price_confirmed?' (belum dikonfirmasi)':''}</p></button><Button variant="outline" disabled={busy||!!draft} onClick={()=>open({group,id:e.id,value,sourceImage:preview,isNew:false})}>Edit</Button>{value.status==='ready'&&<Button variant="outline" disabled={busy||!!draft} onClick={()=>{if(window.confirm('Kembalikan ke draf? Penawaran akan hilang dari website setelah Owner menerbitkan revisi.'))void mutate(group,e.id,{...value,status:'draft'});}}>Sembunyikan pada terbit berikutnya</Button>}</Card>;})}</div>
  </div>;
}
