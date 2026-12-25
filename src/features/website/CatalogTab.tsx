import {useState} from 'react';
import {ImagePlus,Plus} from 'lucide-react';
import {Badge,Button,CancelButton,Card,ErrorBanner,Input,Modal,Select,Textarea} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
import {cmsSchemas,type CatalogProduct,type CatalogProgram} from '@/domain/websiteCms';
import {todayWib} from '@/domain/websiteDraft';
import {withPhoto,withPrice} from './isian';
import {PhotoField,PhotoPicker} from './Photo';
import {messageOf,photoSrc,slugOf,useSite} from './context';
type Kind='catalog_products'|'catalog_programs';
type Item=CatalogProduct|CatalogProgram;
type Row={id:string;data:Item};
const STATUS=[{value:'ready',label:'Tampil'},{value:'draft',label:'Belum tampil'},{value:'archived',label:'Arsip'}];
const STOCK=[{value:'ask',label:'Tanya dulu'},{value:'available',label:'Tersedia'},{value:'sold-out',label:'Habis'}];
const CATEGORY={catalog_products:[['sayuran-segar','Sayuran segar'],['nutrisi-media','Nutrisi dan media'],['benih','Benih'],['alat-hidroponik','Alat ukur'],['perlengkapan','Perlengkapan'],['starter-kit','Paket mulai']],
 catalog_programs:[['private-class','Private'],['workshop','Workshop'],['institusi-korporasi','Instansi dan korporasi'],['outing-class','Outing class'],['sertifikasi-bnsp','Sertifikasi BNSP']]} as const;
const BASIS=[{value:'person',label:'per peserta'},{value:'group',label:'per grup'},{value:'ask',label:'tanya dulu'}];
const options=(kind:Kind)=>CATEGORY[kind].map(([value,label])=>({value,label}));
const rupiah=(v:number|null)=>v===null?'Tanya harga':'Rp'+v.toLocaleString('id-ID');
const plusDays=(n:number)=>todayWib(new Date(Date.now()+n*864e5));
const shared={name:'',description:'',image:'',image_alt:'',status:'draft' as const,rights_confirmed:false,price_idr:null,reference_price_idr:null,until_changed:true,price_confirmed:false,price_valid_until:null,review_note:'',sort_order:0};
const blank:{catalog_products:CatalogProduct;catalog_programs:CatalogProgram}={catalog_products:{...shared,inventory_item_id:'',category:'sayuran-segar',unit_label:'250 g / pack',weight_grams:250,availability:'ask',availability_until:null},catalog_programs:{...shared,category:'workshop',audience:'',duration:'',benefits:[],min_participants:null,max_participants:null,price_basis:'person',sessions:[]}};
const withStock=(d:CatalogProduct,availability:string):CatalogProduct=>({...d,availability:availability as CatalogProduct['availability'],availability_until:availability==='ask'?null:d.availability_until&&d.availability_until>=todayWib()?d.availability_until:plusDays(7)});
const numberOf=(v:string)=>{const n=v.replace(/[^\d]/g,'');return n?Number(n):null;};
const check=(kind:Kind,data:Item)=>{const r=cmsSchemas[kind].safeParse(data);if(!r.success)throw new Error(r.error.issues[0].message);};

export function CatalogTab({kind}:{kind:Kind}){
 const {groups,save,previews,latest}=useSite(),product=kind==='catalog_products',word=product?'produk':'program';
 const [archived,setArchived]=useState(false),[form,setForm]=useState<{id:string|null;data:Item}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[photoFor,setPhotoFor]=useState<Row|null>(null);
 const all=(groups[kind] as unknown as Row[]).slice().sort((a,b)=>(a.data.sort_order??0)-(b.data.sort_order??0)||a.data.name.localeCompare(b.data.name,'id'));
 const rows=all.filter(r=>archived||r.data.status!=='archived'),hidden=all.length-all.filter(r=>r.data.status!=='archived').length;
 const store=async(id:string,data:Item)=>{check(kind,data);await save([{group:kind,id,data}]);};
 // Selalu dari isi terbaru, supaya beberapa sel di baris yang sama bisa disimpan berurutan.
 const now=(r:Row)=>(latest()[kind].find(e=>e.id===r.id)?.data as unknown as Item|undefined)??r.data;
 const cell=(r:Row,patch:(d:Item,v:string)=>Item)=>(v:string)=>store(r.id,patch(now(r),v));
 const key=(k:string)=>(d:Item,v:string)=>({...d,[k]:v.trim()} as Item);
 const count=(k:string)=>(d:Item,v:string)=>({...d,[k]:numberOf(v)} as Item);
 const open=(id:string|null,data:Item)=>{setError('');setForm({id,data});};
 const setStatus=(list:Row[],status:Item['status'])=>save(list.map(r=>({group:kind,id:r.id,data:{...now(r),status}})));
 const tools=useRowTools<Row>({name:product?'Produk website':'Program website',rows,id:r=>r.id,label:r=>r.data.name,open:r=>open(r.id,r.data),create:()=>open(null,{...blank[kind],sort_order:all.length+1}),duplicate:r=>open(null,{...r.data,name:r.data.name+' (salinan)',status:'draft'}),
  bulk:list=>[{label:'Tampilkan di website',run:()=>void setStatus(list,'ready').catch(e=>window.alert(messageOf(e)))},{label:'Sembunyikan dari website',run:()=>void setStatus(list,'draft').catch(e=>window.alert(messageOf(e)))}],
  remove:{verb:'Arsipkan',note:'Yang diarsipkan hilang dari website setelah diterbitkan. Anda bisa menampilkannya lagi kapan saja.',askReason:false,blocked:r=>r.data.status==='archived'?'Sudah diarsipkan.':undefined,run:r=>setStatus([r],'archived')}});
 const f=form?.data,put=(patch:Partial<CatalogProduct>|Partial<CatalogProgram>)=>setForm(old=>old&&{...old,data:{...old.data,...patch} as Item});
 const submit=async()=>{
  if(!form||busy)return;setBusy(true);setError('');
  try{const data={...form.data,rights_confirmed:!!form.data.image,...('benefits' in form.data?{benefits:form.data.benefits.map(b=>b.trim()).filter(Boolean)}:{})} as Item;await store(form.id??slugOf(data.name,all.map(r=>r.id)),data);setForm(null);}catch(e){setError(messageOf(e));}finally{setBusy(false);}
 };
 const photoButton=(r:Row)=>{const d=r.data;return <button type="button" title="Ganti foto" aria-label={'Ganti foto '+d.name} onClick={()=>setPhotoFor(r)} className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-input border border-line bg-canvas hover:border-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">{d.image?<img src={photoSrc(d.image,previews)} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover"/>:<ImagePlus className="h-5 w-5 text-ink-secondary"/>}</button>;};
 const td='px-3 py-2',th='px-3 py-3 text-left font-medium';
 return <div className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-ink-secondary"><span className="sm:hidden">Tekan {word} untuk mengubah isinya.</span><span className="hidden sm:inline">Tekan foto untuk menggantinya. Klik dua kali pada sel untuk mengubah isinya. Klik kanan pada baris untuk pilihan lain.</span></p><Button onClick={()=>open(null,{...blank[kind],sort_order:all.length+1})}><Plus className="h-4 w-4"/> Tambah {word}</Button></div>
  {hidden>0&&<label className="inline-flex items-center gap-2 text-sm text-ink-secondary"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Tampilkan {hidden} {word} di arsip</label>}
  <Card padding="none" className="overflow-x-auto">{tools.bar}{tools.cards(r=>{const d=r.data;return {title:d.name,amount:rupiah(d.price_confirmed?d.price_idr:null),detail:'unit_label' in d?d.unit_label:d.duration,badges:<Badge tone={d.status==='ready'?'success':'neutral'}>{STATUS.find(s=>s.value===d.status)!.label}</Badge>,action:<div className="flex items-center gap-2">{photoButton(r)}<Button size="sm" variant="outline" onClick={()=>setPhotoFor(r)}>Ganti foto</Button></div>};})}<table className="w-full text-sm"><thead className="border-b border-line bg-canvas text-xs text-ink-secondary"><tr>{tools.head}<th className={th}>Foto</th><th className={th}>Nama</th><th className={th}>Harga</th>{product?<><th className={th}>Kemasan</th><th className={th}>Berat (gram)</th><th className={th}>Ketersediaan</th></>:<><th className={th}>Satuan harga</th><th className={th}>Durasi</th><th className={th}>Peserta paling sedikit</th><th className={th}>Peserta paling banyak</th><th className={th}>Jadwal terbuka</th></>}<th className={th}>Di website</th><th className={th}>Kategori</th><th className={th}>Urutan</th>{tools.menuHead}</tr></thead>
   <tbody className="divide-y divide-line">{!rows.length&&<tr><td colSpan={13} className="p-5 text-center text-ink-secondary">Belum ada {word}. Tekan Tambah {word}.</td></tr>}
   {tools.view.map(r=>{const d=r.data;return <tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}
    <td className={td}>{photoButton(r)}</td>
    <td className={td+' min-w-[11rem] font-medium'}><InlineEditableCell label={'Nama '+d.name} value={d.name} editable onSave={cell(r,key('name'))}/></td>
    <td className={td+' tabular-nums'}><InlineEditableCell label={'Harga '+d.name} value={d.price_idr??''} kind="number" min={0} step={1} required={false} editable onSave={cell(r,(x,v)=>withPrice(x,numberOf(v)))}>{rupiah(d.price_confirmed?d.price_idr:null)}{d.price_valid_until&&d.price_valid_until<todayWib()&&<span className="block text-xs text-status-warning">Masa berlaku habis</span>}</InlineEditableCell></td>
    {'unit_label' in d?<><td className={td}><InlineEditableCell label={'Kemasan '+d.name} value={d.unit_label} editable onSave={cell(r,key('unit_label'))}/></td>
     <td className={td+' tabular-nums'}><InlineEditableCell label={'Berat '+d.name} value={d.weight_grams??''} kind="number" min={1} step={1} required={false} editable onSave={cell(r,count('weight_grams'))}/></td>
     <td className={td}><InlineEditableCell label={'Ketersediaan '+d.name} value={d.availability??'ask'} options={STOCK} editable onSave={cell(r,(x,v)=>withStock(x as CatalogProduct,v))}>{d.availability&&d.availability!=='ask'?(d.availability_until!>=todayWib()?STOCK.find(s=>s.value===d.availability)!.label:'Tanya dulu (tanggalnya lewat)'):'Tanya dulu'}</InlineEditableCell></td></>
    :<><td className={td}><InlineEditableCell label={'Satuan harga '+d.name} value={d.price_basis??'ask'} options={BASIS} editable onSave={cell(r,key('price_basis'))}>{BASIS.find(o=>o.value===(d.price_basis??'ask'))?.label}</InlineEditableCell></td><td className={td}><InlineEditableCell label={'Durasi '+d.name} value={d.duration} editable onSave={cell(r,key('duration'))}/></td>
     <td className={td}><InlineEditableCell label={'Peserta paling sedikit '+d.name} value={d.min_participants??''} kind="number" min={1} step={1} required={false} editable onSave={cell(r,count('min_participants'))}/></td><td className={td}><InlineEditableCell label={'Peserta paling banyak '+d.name} value={d.max_participants??''} kind="number" min={1} step={1} required={false} editable onSave={cell(r,count('max_participants'))}/></td>
     <td className={td}>{(d.sessions??[]).filter(s=>!s.closed&&s.deadline>=todayWib()&&s.remaining>0).length||'—'}</td></>}
    <td className={td}><InlineEditableCell label={'Status '+d.name} value={d.status} options={STATUS} editable onSave={cell(r,(x,v)=>({...x,status:v as Item['status']}))}><Badge tone={d.status==='ready'?'success':'neutral'}>{STATUS.find(s=>s.value===d.status)!.label}</Badge></InlineEditableCell></td>
    <td className={td}><InlineEditableCell label={'Kategori '+d.name} value={d.category} options={options(kind)} editable onSave={cell(r,key('category'))}>{options(kind).find(o=>o.value===d.category)?.label}</InlineEditableCell></td>
    <td className={td+' tabular-nums'}><InlineEditableCell label={'Urutan '+d.name} value={d.sort_order??0} kind="number" min={0} max={9999} step={1} editable onSave={cell(r,(x,v)=>({...x,sort_order:numberOf(v)??0}))}/></td>{tools.menuCell(r)}</tr>;})}</tbody></table></Card>
  {tools.overlay}
  <PhotoPicker open={!!photoFor} title={photoFor?'Foto '+photoFor.data.name:undefined} onClose={()=>setPhotoFor(null)} onPick={async(url,label)=>{if(!photoFor)return;const d=now(photoFor);await store(photoFor.id,{...withPhoto(d,url,label||(d.image_alt??'')),rights_confirmed:true});setPhotoFor(null);}}/>
  <Modal open={!!form} onClose={()=>{if(!busy)setForm(null);}} title={(form?.id?'Edit ':'Tambah ')+word} maxWidth="xl">{form&&f&&<form className="space-y-4" onSubmit={e=>{e.preventDefault();void submit();}}>
   <Input label={'Nama '+word} required maxLength={160} placeholder="" value={f.name} onChange={e=>put({name:e.target.value})}/>
   <Textarea label="Deskripsi" required maxLength={2000} rows={4} placeholder="" value={f.description} onChange={e=>put({description:e.target.value})}/>
   <PhotoField value={f.image} alt={f.image_alt??''} onChange={(image,image_alt)=>setForm(old=>old&&{...old,data:withPhoto(old.data,image,image_alt)})}/>
   <div className="grid gap-4 sm:grid-cols-2"><Input label="Harga (Rp)" type="number" min={0} step={1} placeholder="Kosongkan bila harganya ditanyakan dulu" value={f.price_idr??''} onChange={e=>setForm({...form,data:withPrice(f,numberOf(e.target.value))})}/>
    <Select label="Di website" value={f.status} options={STATUS} onChange={e=>put({status:e.target.value as Item['status']})}/>
    <Select label="Kategori" value={f.category} options={options(kind)} onChange={e=>put({category:e.target.value} as Partial<CatalogProduct>)}/>
    <Input label="Urutan" type="number" min={0} max={9999} step={1} value={f.sort_order??0} onChange={e=>put({sort_order:numberOf(e.target.value)??0})}/>
    {'unit_label' in f?<><Input label="Kemasan" required maxLength={80} value={f.unit_label} onChange={e=>put({unit_label:e.target.value})}/><Input label="Berat (gram)" type="number" min={1} step={1} value={f.weight_grams??''} placeholder="" onChange={e=>put({weight_grams:numberOf(e.target.value)})}/>
     <Select label="Ketersediaan" value={f.availability??'ask'} options={STOCK} onChange={e=>setForm({...form,data:withStock(f,e.target.value)})}/>{f.availability&&f.availability!=='ask'&&<Input label="Berlaku sampai" type="date" required min={todayWib()} value={f.availability_until??''} hint="Setelah tanggal ini website kembali menulis tanya dulu." onChange={e=>put({availability_until:e.target.value||null})}/>}</>
    :<><Select label="Satuan harga" value={f.price_basis??'ask'} options={BASIS} onChange={e=>put({price_basis:e.target.value as CatalogProgram['price_basis']})}/><Input label="Untuk siapa" required maxLength={160} value={f.audience} onChange={e=>put({audience:e.target.value})}/><Input label="Durasi" required maxLength={100} value={f.duration} onChange={e=>put({duration:e.target.value})}/><span className="hidden sm:block"/>
     <Input label="Peserta paling sedikit" type="number" min={1} step={1} value={f.min_participants??''} placeholder="" onChange={e=>put({min_participants:numberOf(e.target.value)})}/><Input label="Peserta paling banyak" type="number" min={1} step={1} placeholder="" value={f.max_participants??''} onChange={e=>put({max_participants:numberOf(e.target.value)})}/></>}</div>
   {'benefits' in f&&<><Textarea label="Yang didapat peserta (satu per baris)" rows={5} value={f.benefits.join('\n')} onChange={e=>put({benefits:e.target.value.split('\n')})}/><Sessions value={f.sessions??[]} set={sessions=>put({sessions})}/></>}
   <details className="rounded-input border border-line p-3"><summary className="cursor-pointer text-sm font-medium text-ink">Harga promo dan rincian lain</summary><div className="mt-3 grid gap-4 sm:grid-cols-2">
    <Input label="Harga promo berlaku sampai" type="date" disabled={f.price_idr===null} value={f.price_valid_until??''} hint="Kosongkan bila harganya tetap." onChange={e=>put({price_valid_until:e.target.value||null,until_changed:!e.target.value})}/>
    <Input label="Harga normal (Rp)" type="number" min={0} step={1} placeholder="" value={f.reference_price_idr??''} hint="Tampil dicoret selama masa promo." onChange={e=>put({reference_price_idr:numberOf(e.target.value)})}/>
    {'family' in f||'unit_label' in f?<Input label="Kelompok ukuran" maxLength={64} placeholder="" value={(f as CatalogProduct).family??''} hint="Tulis nama yang sama pada produk yang hanya beda ukuran." onChange={e=>put({family:e.target.value})}/>:null}
    <Textarea label="Catatan untuk tim" maxLength={1000} placeholder="" value={f.review_note} hint="Tidak tampil di website." onChange={e=>put({review_note:e.target.value})}/></div></details>
   {error&&<ErrorBanner message={error}/>}
   <div className="flex justify-end gap-2"><CancelButton disabled={busy} onClick={()=>setForm(null)}>Batal</CancelButton><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan draf'}</Button></div></form>}</Modal>
 </div>;
}
type Session=NonNullable<CatalogProgram['sessions']>[number];
function Sessions({value,set}:{value:Session[];set:(v:Session[])=>void}){
 const edit=(i:number,p:Partial<Session>)=>set(value.map((s,j)=>j===i?{...s,...p}:s));
 return <fieldset className="space-y-3"><legend className="text-[13px] font-medium text-ink">Jadwal terbuka</legend>
  {value.map((s,i)=><div key={i} className="grid grid-cols-2 items-end gap-2 rounded-input border border-line p-3 sm:grid-cols-[1fr_1fr_6rem_auto_auto]"><Input id={'tgl-'+i} label="Tanggal acara" type="date" required value={s.date} onChange={e=>edit(i,{date:e.target.value,deadline:!s.deadline||s.deadline>e.target.value?e.target.value:s.deadline})}/><Input id={'batas-'+i} label="Pendaftaran terakhir" type="date" required max={s.date} value={s.deadline} onChange={e=>edit(i,{deadline:e.target.value})}/><Input id={'kursi-'+i} label="Sisa kursi" type="number" min={0} step={1} value={s.remaining} onChange={e=>edit(i,{remaining:numberOf(e.target.value)??0})}/>
   <label className="flex min-h-[42px] items-center gap-2 text-sm"><input type="checkbox" checked={s.closed} onChange={e=>edit(i,{closed:e.target.checked})}/>Ditutup</label><Button size="sm" variant="ghost" onClick={()=>set(value.filter((_,j)=>j!==i))}>Hapus</Button></div>)}
  <Button size="sm" variant="outline" disabled={value.length>=90} onClick={()=>set([...value,{date:'',deadline:'',remaining:10,closed:false}])}><Plus className="h-4 w-4"/> Tambah jadwal</Button></fieldset>;
}
