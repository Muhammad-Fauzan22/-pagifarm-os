import {startMediaUpload} from './uploadState';
import { beginCriticalWork } from '@/features/updates/criticalWork';
import { useState } from 'react';
import { cloudCommand, cloudClient } from '@/repositories/cloud/client';
import { Button, ErrorBanner } from '@/components/ui';

export function WebsiteImageUpload({onUploaded,disabled=false}:{onUploaded:(url:string)=>void;disabled?:boolean}){
  const [uploaded,setUploaded]=useState(false);
  const [file,setFile]=useState<File|null>(null),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const upload=async()=>{
    if(!file||!consent||busy)return;setBusy(true);setError('');
    let unlock:(()=>void)|undefined;
    let done:(()=>void)|undefined;
    try{
      done=beginCriticalWork();unlock=startMediaUpload();setUploaded(false);
      const types=['image/jpeg','image/png','image/webp'];
      if(!types.includes(file.type)||file.size>5*1024*1024||!file.size)throw new Error('Pilih JPG, PNG, atau WebP maksimal 5 MB.');
      // Validate common file signatures before requesting a signed upload.
      const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
      const jpg=b[0]===255&&b[1]===216&&b[2]===255;
      const png=[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
      const webp=String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';
      if(!(file.type==='image/jpeg'&&jpg||file.type==='image/png'&&png||file.type==='image/webp'&&webp))throw new Error('Isi file tidak sesuai format gambar.');
      const info=await cloudCommand<{path:string;token:string;url:string}>('cmsPrepareImage',[file.type,file.size,true]);
      const {error:uploadError}=await cloudClient().storage.from('pf-website-media').uploadToSignedUrl(info.path,info.token,file,{contentType:file.type,cacheControl:'3600'});
      if(uploadError)throw new Error('Gagal mengunggah gambar. Coba kembali.');
      onUploaded(info.url);setUploaded(true);setFile(null);setConsent(false);
    }catch(e){setError(e instanceof Error?e.message:'Gagal unggah.');}finally{unlock?.();done?.();setBusy(false);}
  };
  return <div className="space-y-2 rounded-lg border border-line p-3">
    <label className="block text-xs font-semibold">Unggah gambar draf (opsional)
      <input type="file" accept="image/jpeg,image/png,image/webp" className="block max-w-full mt-2 text-xs" disabled={busy||disabled} onChange={e=>{setUploaded(false);setFile(e.target.files?.[0]??null);}}/>
    </label>
    <label className="flex gap-2 items-start text-xs"><input type="checkbox" disabled={busy||disabled} checked={consent} onChange={e=>setConsent(e.target.checked)}/>Saya memiliki izin memakai gambar ini. Gambar disimpan privat sampai konten diterbitkan oleh Owner.</label>
    {uploaded&&<p role="status" className="text-sm text-forest">Gambar telah diunggah. Simpan draf untuk mengaitkannya dengan konten.</p>}
    {error&&<ErrorBanner message={error}/>}
    <Button type="button" variant="outline" disabled={busy||disabled||!file||!consent} onClick={upload}>{busy?'Mengunggah…':'Unggah & gunakan URL'}</Button>
  </div>;
}
