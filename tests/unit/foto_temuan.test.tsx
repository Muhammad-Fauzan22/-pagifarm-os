import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {IncidentsPage} from '@/features/incidents/IncidentsPage';
const app=vi.hoisted(()=>({currentUser:{id:'qa',fullName:'QA',isActive:true,role:'OPERATOR'},can:(p:string)=>p!=='incidents.manage',notify:vi.fn(),isOnline:true,dataMode:'demo'}));
const store=vi.hoisted(()=>({addPhotos:vi.fn(async()=>0),listPhotos:vi.fn(async()=>[] as {path:string;url:string}[]),removePhoto:vi.fn(),removeAllPhotos:vi.fn(),photosAvailable:true,MAX_PHOTOS:6}));
const cloud=vi.hoisted(()=>({cloudCommand:vi.fn()}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));vi.mock('@/features/incidents/photos',()=>store);
vi.mock('@/repositories/cloud/client',()=>({isCloud:true,cloudCommand:cloud.cloudCommand,cloudClient:vi.fn()}));
vi.setConfig({testTimeout:60000});URL.createObjectURL=vi.fn(()=>'blob:'+Math.random());URL.revokeObjectURL=vi.fn();
beforeEach(async()=>{for(const t of db.tables)await t.clear();const d=generateDemoDataset();await db.areas.bulkPut(d.areas);await db.staff.bulkPut([{...d.staff[0],...app.currentUser} as never]);
 cloud.cloudCommand.mockImplementation(async(_:string,[v]:[object])=>{await db.incidents.add({...generateDemoDataset().incidents[0],...v,id:'baru',incidentCode:'TMN-9',reporterId:'qa',status:'BARU_DILAPORKAN'} as never);});});
afterEach(()=>{cleanup();vi.clearAllMocks();});
const pick=(box:HTMLElement,n:number)=>fireEvent.change(within(box).getByLabelText(/Tambah foto/),{target:{files:Array.from({length:n},(_,i)=>new File(['x'],i+'.jpg',{type:'image/jpeg'}))}});
const report=async(n:number)=>{
 render(<MemoryRouter><IncidentsPage/></MemoryRouter>);fireEvent.click(await screen.findByRole('button',{name:/Laporkan Temuan/}));const box=await screen.findByRole('dialog');
 expect(within(box).getByLabelText('Area')).toHaveValue('');fireEvent.change(within(box).getByLabelText('Area'),{target:{value:(await db.areas.toArray())[0].id}});
 fireEvent.change(within(box).getByLabelText(/Judul Temuan/),{target:{value:'Daun menguning'}});fireEvent.change(within(box).getByLabelText(/^Deskripsi/),{target:{value:'Di ujung meja'}});pick(box,n);return box;};
it('foto dari formulir terunggah ke temuan yang baru dibuat, paling banyak enam',async()=>{
 const box=await report(8);expect(within(box).getAllByRole('img')).toHaveLength(6);fireEvent.click(within(box).getByRole('button',{name:'Buang foto 1'}));expect(within(box).getAllByRole('img')).toHaveLength(5);
 fireEvent.click(within(box).getByRole('button',{name:'Kirim Laporan'}));await waitFor(()=>expect(store.addPhotos).toHaveBeenCalledWith('baru',expect.objectContaining({length:5})));await waitFor(()=>expect(app.notify).toHaveBeenCalledWith('Temuan tersimpan.'));
});
it('foto yang gagal tidak menghilangkan laporannya',async()=>{
 store.addPhotos.mockResolvedValueOnce(1);const box=await report(1);fireEvent.click(within(box).getByRole('button',{name:'Kirim Laporan'}));
 await waitFor(()=>expect(app.notify).toHaveBeenCalledWith(expect.stringContaining('Temuan tersimpan, tetapi 1 foto gagal'),'error'));expect(await db.incidents.count()).toBe(1);
});
it('detail menampilkan foto, dan hanya yang terlibat bisa menambah',async()=>{
 store.listPhotos.mockResolvedValue([{path:'a/1.webp',url:'https://contoh.id/1'}]);const base=generateDemoDataset().incidents[0];
 await db.incidents.bulkPut([{...base,id:'saya',title:'Milik saya',status:'BARU_DILAPORKAN',reporterId:'qa',responsibleId:'x'},{...base,id:'lain',title:'Milik lain',status:'BARU_DILAPORKAN',reporterId:'x',responsibleId:'x'}]);
 render(<MemoryRouter><IncidentsPage/></MemoryRouter>);fireEvent.click(await screen.findByText('Milik saya'));let box=await screen.findByRole('dialog');await within(box).findByRole('img');expect(within(box).getByLabelText(/Tambah foto/)).toBeTruthy();cleanup();
 render(<MemoryRouter><IncidentsPage/></MemoryRouter>);fireEvent.click(await screen.findByText('Milik lain'));box=await screen.findByRole('dialog');await within(box).findByRole('img');expect(within(box).queryByLabelText(/Tambah foto/)).toBeNull();expect(within(box).queryByRole('button',{name:/Hapus foto/})).toBeNull();
});
