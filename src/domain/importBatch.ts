import {z} from 'zod';
import {customerSchema} from './validation';
import {cashV2Schema} from './commerceV2';
import type {Permission} from './policies';
export const formats={
 customers:{title:'Pelanggan',permission:'customers.manage',headers:['nama','kategori','kontak','telepon','termin_hari']},
 areas:{title:'Area tanam',permission:'areas.manage',headers:['kode','nama','zona','tipe','kapasitas']},
 inventory:{title:'Barang gudang',permission:'inventory.manage',headers:['sku','nama','kategori','satuan','minimum','lokasi']},
 cash:{title:'Kas masuk / keluar',permission:'finance.manage',headers:['tanggal','jenis','kategori','deskripsi','nominal','akun','metode']}
} satisfies Record<string,{title:string;permission:Permission;headers:string[]}>;
export type Kind=keyof typeof formats;
export const batchSchema=z.strictObject({kind:z.enum(['customers','areas','inventory','cash']),rows:z.array(z.array(z.string().max(300)).max(7)).min(1).max(100)});
export type Existing={name?:string;code?:string;sku?:string;transactionDate?:string;type?:string;category?:string;description?:string;amountIdr?:number;accountId?:string};
export type Account={id:string;name:string;isActive:boolean};
function identity(k:Kind,r:Existing){
 return JSON.stringify(k==='cash'?[r.transactionDate,r.type,r.category,r.description,r.amountIdr,r.accountId]:[k==='areas'?r.code:k==='inventory'?r.sku:r.name]).toLowerCase().replace(/\s+/g,' ');
}
export function validateBatch(kind:Kind,rows:string[][],existing:Existing[],accounts:Account[]){
 const seen=new Set(existing.map(r=>identity(kind,r)));
 return rows.map(raw=>{
 try{
 const [a,b,c,d,e,f,g]=raw.map(v=>v.trim());
 if(raw.length!==formats[kind].headers.length||raw.some(v=>v.length>300)||!a||!b||!e)throw Error('Jumlah kolom atau isian wajib tidak sesuai.');
 const integer=(s:string)=>{if(!/^\d+$/.test(s)||!Number.isSafeInteger(+s))throw Error('Gunakan angka bulat tanpa pemisah ribuan.');return +s;};
 function parse(){
 if(kind==='customers')return customerSchema.parse({name:a,category:b.toUpperCase(),contactPerson:c,phone:d,paymentTermsDays:integer(e)});
 if(kind==='areas')return z.object({code:z.string().max(30),name:z.string().max(120),zone:z.string().min(1).max(20),installationType:z.enum(['NFT','DFT','FLOATING_RAFT','WICK','NURSERY','OTHER']),capacityHoles:z.number().int().positive().max(10000000),verificationStatus:z.literal('unverified')}).parse({code:a.toUpperCase(),name:b,zone:c,installationType:d.toUpperCase(),capacityHoles:integer(e),verificationStatus:'unverified'});
 if(kind==='inventory')return z.object({sku:z.string().max(40),name:z.string().min(2).max(120),category:z.enum(['BENIH','NUTRISI_A','NUTRISI_B','ROCKWOOL','NET_POT','KEMASAN','KEBERSIHAN','POMPA','SUKU_CADANG','PERALATAN','BAHAN_PERAWATAN','HASIL_PANEN']),unit:z.enum(['gram','kg','ml','liter','pcs','pack','lembar','botol','roll','slab']),minStock:z.number().max(1000000),storageLocation:z.string().max(120)}).parse({sku:a.toUpperCase(),name:b,category:c.toUpperCase(),unit:d.toLowerCase(),minStock:integer(e),storageLocation:f});
 const match=accounts.filter(x=>x.isActive&&x.name.trim().toLowerCase()===f.toLowerCase());
 if(match.length!==1)throw Error('Nama akun harus cocok dengan satu akun kas aktif.');
 if(!['PEMASUKAN','PENGELUARAN'].includes(b.toUpperCase()))throw Error('Jenis harus PEMASUKAN atau PENGELUARAN.');
 return cashV2Schema.parse({requestId:crypto.randomUUID(),transactionDate:a.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/,'$3-$2-$1'),type:b.toUpperCase(),category:c,description:d,amountIdr:integer(e),accountId:match[0].id,destinationAccountId:null,paymentMethod:g.toUpperCase()});
 }
 const record=parse(),id=identity(kind,record);
 if(seen.has(id))throw Error('Duplikat di berkas atau database.');
 seen.add(id);return {record,error:''};
 }catch(err){return {record:null,error:err instanceof z.ZodError?'Periksa kolom '+err.issues[0].path.join('.')+' dan format nilainya.':(err as Error).message};}
 });
}
