import {it,vi,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {UploadPhoto} from '@/features/website/Photo';
import {SiteContext,type Site} from '@/features/website/context';
import {useMediaUpload} from '@/features/website/uploadState';
const upload=vi.hoisted(()=>vi.fn());
vi.mock('@/features/website/api',()=>({uploadPhoto:upload,SITE_URL:'https://example.invalid'}));
afterEach(cleanup);
it('unggahan yang berjalan terlihat aplikasi, kegagalan bisa diulang, dan hanya foto yang berhasil dipakai',async()=>{
 const done=vi.fn(),shown=vi.fn();
 function Busy(){return <output>{useMediaUpload()?'mengunggah':'selesai'}</output>;}
 render(<SiteContext.Provider value={{addPreview:shown} as unknown as Site}><Busy/><UploadPhoto onDone={done}/></SiteContext.Provider>);
 let stop!:(e:Error)=>void;upload.mockImplementationOnce(()=>new Promise((_,no)=>{stop=no;})).mockResolvedValueOnce({url:'https://example.invalid/foto',preview:'https://example.invalid/sementara'});
 const pick=screen.getByLabelText(/Unggah foto/),file=new File(['x'],'a.jpg',{type:'image/jpeg'});
 fireEvent.change(pick,{target:{files:[file]}});
 await waitFor(()=>expect(screen.getByText('mengunggah')).toBeTruthy());expect((pick as HTMLInputElement).disabled).toBe(true);
 stop(new Error('Foto gagal diunggah.'));await screen.findByText('Foto gagal diunggah.');expect(done).not.toHaveBeenCalled();expect(screen.getByText('selesai')).toBeTruthy();
 fireEvent.change(pick,{target:{files:[file]}});await waitFor(()=>expect(done).toHaveBeenCalledWith('https://example.invalid/foto'));expect(shown).toHaveBeenCalledWith('https://example.invalid/foto','https://example.invalid/sementara');expect(screen.queryByText('Foto gagal diunggah.')).toBeNull();
});
