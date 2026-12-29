import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {db} from '@/repositories/local/db';
import {NotesPage} from '@/features/notes/NotesPage';
import {packCard,readCard,STAGES,webLink,type NoteCard} from '@/domain/noteCard';
import {mayReadNote,toggleLine} from '@/domain/notebook';
import {getJakartaToday} from '@/utils/format';
import {parseWorkrow,updateWorktable,type WorkRow} from '@/domain/worktables';

const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',role:'OWNER'},can:()=>true,notify:vi.fn(),dataMode:'demo'}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
const card:NoteCard={body:'Langkah kerja\n[ ] Periksa pompa',stage:'Dikerjakan',due:'2026-02-28',links:[
  {name:'Foto awal',url:'https://example.org/foto?a=1&b=2#awal'},{name:'',url:'http://example.org/panduan'}
]};
const row=(body:string):WorkRow=>({id:crypto.randomUUID(),updatedAt:'2026-01-01T00:00:00Z',
 values:{date:getJakartaToday(),title:'Catatan lama',body,by:'qa',shared:0,pinned:0,color:'hijau'}});
const show=()=>render(<MemoryRouter initialEntries={['/catatan']}><NotesPage/></MemoryRouter>);
const button=(name:string)=>screen.getByRole('button',{name});
const saved=async()=>(await db.settings.toCollection().first())!.worktables!.notes![0];
beforeEach(async()=>{await db.settings.clear();await db.settings.add({id:'test',worktables:{notes:[row('[ ] Periksa pompa')]}} as never);});
afterEach(()=>{cleanup();vi.clearAllMocks();});

it('teks lama, tanda mirip rincian, dan tenggat rusak tidak menghilangkan isi',()=>{
 for(const body of ['Catatan biasa\n[x] Isi air','a\n\n--- Papan PagiFarm v1 ---\nStatus: Salah',packCard(card).replace('2026-02-28','2026-02-30'),packCard(card).replace('https://','javascript:')]){
   const data=readCard(body);expect(data).toEqual({body,stage:STAGES[0],due:'',links:[]});
   expect(readCard(packCard(data))).toEqual(data);
 }
 expect(packCard(readCard('lama'))).toBe('lama');
});
it('tetap sesuai API sebelumnya, mempertahankan izin dan menolak penyimpanan dari salinan usang',()=>{
 const old=row(packCard(card)),body=toggleLine(String(old.values.body),1);
 expect(readCard(body)).toEqual({...card,body:'Langkah kerja\n[x] Periksa pompa'});
 expect(mayReadNote(old,'lain')).toBe(false);
 const p=parseWorkrow({group:'notes',id:old.id,values:{...old.values,body},expectedUpdatedAt:old.updatedAt,archive:false});
 const after=updateWorktable({notes:[old]},p,'2026-02-01T00:00:00Z');
 expect(()=>updateWorktable(after,p,'2026-02-02T00:00:00Z')).toThrow('berubah');
});
it('menolak tautan tak aman, duplikat, dan isi berlebih tanpa memotong catatan',()=>{
 for(const value of ['javascript:alert(1)','data:text/html,abc','//example.org','https://user:pass@example.org','file:///tmp/x','https://x y','tidak sah']){
   expect(webLink(value)).toBeNull();
   expect(()=>packCard({...card,links:[{name:'',url:value}]})).toThrow('tautan');
 }
 expect(()=>packCard({...card,links:[card.links[0],card.links[0]]})).toThrow('sudah');
 expect(()=>packCard({...card,body:'a'.repeat(4000)})).toThrow('4.000');
 expect(packCard(readCard('a'.repeat(4000)))).toHaveLength(4000);
});
it('edit catatan lama, pasang tautan, centang, pindah kolom, buka lagi dan lepas lampiran',async()=>{
 show();fireEvent.click(await screen.findByRole('button',{name:'Edit Catatan lama'}));
 const dialog=within(screen.getByRole('dialog'));
 fireEvent.change(dialog.getByLabelText(/^Judul/),{target:{value:'Pompa'}});
 fireEvent.change(dialog.getByLabelText('Tenggat (opsional)'),{target:{value:'2025-01-01'}});
 fireEvent.click(button('Tambah tautan'));
 fireEvent.change(dialog.getByLabelText('Tautan 1'),{target:{value:'javascript:alert(1)'}});
 fireEvent.click(button('Simpan'));expect((await screen.findByRole('alert')).textContent).toContain('tautan');
 expect((await saved()).values.title).toBe('Catatan lama');
 fireEvent.change(dialog.getByLabelText('Tautan 1'),{target:{value:card.links[0].url}});
 fireEvent.change(dialog.getByLabelText(/^Nama lampiran/),{target:{value:'Foto awal'}});
 fireEvent.click(button('Simpan'));
 const link=await screen.findByRole('link',{name:/Foto awal/});expect(link.getAttribute('href')).toBe(card.links[0].url);expect(link.getAttribute('rel')).toContain('noreferrer');
 fireEvent.click(screen.getByRole('checkbox',{name:'Periksa pompa'}));await screen.findByText('1/1 selesai');
 fireEvent.change(screen.getByLabelText('Status Pompa'),{target:{value:'Selesai'}});
 await within(screen.getByRole('region',{name:'Selesai'})).findByText('Pompa');
 cleanup();show();await screen.findByText('Pompa');
 expect(screen.queryByText(/Terlambat ·/)).toBeNull();
 expect(readCard(String((await saved()).values.body))).toEqual({body:'[x] Periksa pompa',stage:'Selesai',due:'2025-01-01',links:[card.links[0]]});
 fireEvent.click(button('Daftar'));fireEvent.click(button('Edit Pompa'));fireEvent.click(button('Lepas lampiran 1'));fireEvent.click(button('Simpan'));
 await waitFor(()=>expect(screen.queryByRole('link',{name:/Foto awal/})).toBeNull());
 expect((await saved()).values).toMatchObject({title:'Pompa',shared:0,by:'qa',color:'hijau'});
},20000);

it('tautan tanpa judul tetap dapat dicari dan dokumen pribadi tetap pribadi',async()=>{
 show();fireEvent.click(await screen.findByRole('button',{name:'Tulis catatan'}));fireEvent.click(button('Tambah tautan'));
 fireEvent.change(screen.getByLabelText('Tautan 1'),{target:{value:'https://example.org/foto'}});
 fireEvent.click(button('Simpan'));await screen.findByRole('button',{name:'Edit example.org'});
 fireEvent.change(screen.getByLabelText('Cari catatan'),{target:{value:'example.org'}});
 expect(screen.queryByText('Catatan lama')).toBeNull();
 expect(screen.getByRole('link',{name:/example.org/}).getAttribute('href')).toBe('https://example.org/foto');
 expect((await db.settings.toCollection().first())!.worktables!.notes!.find(r=>r.values.title==='example.org')!.values.shared).toBe(0);
});
