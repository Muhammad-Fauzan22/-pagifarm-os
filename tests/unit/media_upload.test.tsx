import {it,vi,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {WebsiteImageUpload} from '@/features/website/WebsiteImageUpload';
import {useMediaUpload} from '@/features/website/uploadState';
const upload=vi.hoisted(()=>vi.fn());
vi.mock('@/repositories/cloud/client',()=>({cloudCommand:async()=>({url:'https://example.invalid/media',path:'test.jpg',token:'fixture'}),cloudClient:()=>({storage:{from:()=>({uploadToSignedUrl:upload})}})}));
afterEach(cleanup);
it('prevents saving while an upload runs, preserves retry after failure and only attaches successful images',async()=>{
 const attach=vi.fn();
 function Form(){
 const uploading=useMediaUpload();
 return <fieldset disabled={uploading}><WebsiteImageUpload onUploaded={attach}/><button>Simpan draf</button></fieldset>;
 }
 let release!:()=>void;
 upload.mockImplementationOnce(()=>new Promise(resolve=>{release=()=>resolve({error:true});})).mockResolvedValueOnce({error:null});
 render(<Form/>);
 const pick=screen.getByLabelText(/Unggah gambar draf/);
 const file={name:'test.jpg',type:'image/jpeg',size:12,slice:()=>({arrayBuffer:async()=>new Uint8Array([255,216,255]).buffer})};
 fireEvent.change(pick,{target:{files:[file]}});
 fireEvent.click(screen.getByRole('checkbox'));
 const start=screen.getByRole('button',{name:/Unggah & gunakan/});
 const save=screen.getByText('Simpan draf');
 fireEvent.click(start);
 await waitFor(()=>expect(upload).toHaveBeenCalledTimes(1));
 expect(save.matches(':disabled')).toBe(true);
 release();await screen.findByText(/Gagal mengunggah/);
 expect(attach).not.toHaveBeenCalled();
 fireEvent.click(start);
 await screen.findByText(/Gambar telah diunggah/);
 expect(attach).toHaveBeenCalledWith('https://example.invalid/media');
 expect(save.matches(':disabled')).toBe(false);
});
