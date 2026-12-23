import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {useState} from 'react';
import {useRowTools} from '@/components/ui/useRowTools';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';

const notify=vi.fn();
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>({can:()=>true,notify})}));
type Row={id:string;name:string;qty:number;note:string};
const seed:Row[]=[{id:'1',name:'Bayam',qty:9,note:''},{id:'2',name:'Kale',qty:10,note:'x'},{id:'3',name:'Selada',qty:2,note:''}];
const removed=vi.fn(),opened=vi.fn(),bulk=vi.fn();
function Table({failOn}:{failOn?:string}){
 const [rows,setRows]=useState(seed);
 const tools=useRowTools<Row>({name:'Uji',rows,id:r=>r.id,label:r=>r.name,open:opened,create:()=>{},bulk:l=>[{label:'Gabung',run:()=>bulk(l.map(r=>r.id))}],
  remove:{note:'Catatan',blocked:r=>r.id==='2'?'Sedang dipakai.':undefined,run:async(r,reason)=>{if(r.id===failOn)throw Error('Data berubah.');removed(r.id,reason);setRows(old=>old.filter(x=>x.id!==r.id));}}});
 const save=(r:Row,k:keyof Row)=>async(v:string)=>{setRows(old=>old.map(x=>x.id===r.id?{...x,[k]:k==='qty'?Number(v):v}:x));};
 return <div>{tools.bar}<table><thead><tr>{tools.head}<th>Nama</th><th>Jumlah</th><th>Catatan</th>{tools.menuHead}</tr></thead><tbody>{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}<td>{r.name}</td><td><InlineEditableCell label={'Jumlah '+r.name} kind="number" min={1} step={1} value={r.qty} editable onSave={save(r,'qty')}/></td><td><InlineEditableCell label={'Catatan '+r.name} required={false} value={r.note} editable onSave={save(r,'note')}/></td>{tools.menuCell(r)}</tr>)}</tbody></table>{tools.overlay}</div>;
}
const order=()=>Array.from(document.querySelectorAll<HTMLElement>('tbody tr')).filter(r=>!r.hidden).map(r=>r.children[1].textContent);
const cell=(name:string)=>screen.getByRole('button',{name:'Ubah sel '+name});
const paste=(el:Element,text:string)=>{const e=new Event('paste',{bubbles:true,cancelable:true});Object.assign(e,{clipboardData:{getData:()=>text}});act(()=>{el.dispatchEvent(e);});};
beforeEach(()=>{localStorage.clear();});
afterEach(()=>{cleanup();vi.clearAllMocks();});

it('klik dua kali mengedit di sel atau menjelaskan alasannya, dan tidak pernah membuka formulir',()=>{
 render(<Table/>);const name=screen.getByText('Bayam');fireEvent.click(name);fireEvent.doubleClick(name);
 expect(opened).not.toHaveBeenCalled();expect(notify).toHaveBeenCalledWith(expect.stringContaining('Kolom “Nama”'),'info');
 fireEvent.doubleClick(cell('Jumlah Bayam').closest('td')!);expect(screen.getByLabelText('Jumlah Bayam')).toHaveValue('9');
 fireEvent.contextMenu(name);fireEvent.click(screen.getByRole('menuitem',{name:/Edit semua isian/}));expect(opened).toHaveBeenCalledTimes(1);
});
it('klik kanan membuka menu sel, baris, dan kolom',()=>{
 render(<Table/>);fireEvent.contextMenu(cell('Jumlah Bayam'));const menu=screen.getByRole('menu',{name:'Menu Bayam'});
 for(const text of [/Ubah sel/,/Salin sel/,/Tempel di sini/,/Tambah baris baru/,/Riwayat perubahan/,/Urutkan A ke Z/,/Filter kolom/,/Sembunyikan kolom/,/Hapus baris/])expect(within(menu).getByRole('menuitem',{name:text})).toBeEnabled();
 fireEvent.keyDown(menu,{key:'Escape'});expect(screen.queryByRole('menu')).toBeNull();
});
it('urut, cari, dan filter hanya mengubah tampilan, dan pilih semua mengabaikan baris tersaring',async()=>{
 render(<Table/>);fireEvent.contextMenu(screen.getByText('Jumlah'));fireEvent.click(screen.getByRole('menuitem',{name:/Urutkan A ke Z/}));
 expect(order()).toEqual(['Selada','Bayam','Kale']);
 fireEvent.change(screen.getByLabelText('Cari di tabel Uji'),{target:{value:'ba'}});expect(order()).toEqual(['Bayam']);
 fireEvent.click(screen.getByLabelText('Pilih semua baris'));fireEvent.click(screen.getByText('Gabung'));expect(bulk).toHaveBeenCalledWith(['1']);
 fireEvent.change(screen.getByLabelText('Cari di tabel Uji'),{target:{value:''}});expect(order()).toHaveLength(3);
});
it('hapus massal melewati baris yang diblokir dan melaporkan yang gagal',async()=>{
 render(<Table failOn="3"/>);fireEvent.click(screen.getByLabelText('Pilih semua baris'));fireEvent.contextMenu(screen.getByText('Bayam'));
 fireEvent.click(screen.getByRole('menuitem',{name:/Hapus 3 baris terpilih/}));expect(screen.getByText('Sedang dipakai.')).toBeInTheDocument();
 fireEvent.click(screen.getByText('Ya, hapus 2 baris'));expect(await screen.findByText('Data berubah.')).toBeInTheDocument();
 expect(removed.mock.calls).toEqual([['1','Salah input']]);expect(order()).toEqual(['Kale','Selada']);
});
it('tempel banyak sel lewat pratinjau, melewati nilai salah, dan bisa diurungkan',async()=>{
 render(<Table/>);paste(cell('Jumlah Bayam'),'5\ta\nsalah\tb\n7\tc\n8\td');
 const dialog=screen.getByRole('dialog',{name:'Tempel data'});expect(within(dialog).getByText('Bukan angka.')).toBeInTheDocument();expect(within(dialog).getByText(/1 baris tidak ditempel/)).toBeInTheDocument();
 expect(cell('Jumlah Bayam')).toHaveTextContent('9');
 fireEvent.click(within(dialog).getByText('Simpan 5 sel'));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect([cell('Jumlah Bayam'),cell('Jumlah Kale'),cell('Jumlah Selada'),cell('Catatan Selada')].map(b=>b.textContent)).toEqual(['5','10','7','c']);
 fireEvent.keyDown(cell('Jumlah Bayam'),{key:'z',ctrlKey:true});
 await waitFor(()=>expect(cell('Catatan Selada')).toHaveTextContent('—'));await waitFor(()=>expect(cell('Jumlah Bayam')).toHaveTextContent('9'));
});
it('mengetik langsung mengganti isi sel, Enter menyimpan, dan nilai salah ditolak',async()=>{
 render(<Table/>);fireEvent.keyDown(cell('Jumlah Kale'),{key:'4'});const input=screen.getByLabelText('Jumlah Kale');expect(input).toHaveValue('4');
 fireEvent.change(input,{target:{value:'0'}});fireEvent.keyDown(input,{key:'Enter'});expect(screen.getByText('Angka di luar batas.')).toBeInTheDocument();
 fireEvent.change(input,{target:{value:'44'}});fireEvent.keyDown(input,{key:'Enter'});await waitFor(()=>expect(cell('Jumlah Kale')).toHaveTextContent('44'));
});
it('kolom tersembunyi diingat dan bisa ditampilkan kembali',()=>{
 const page=render(<Table/>);fireEvent.contextMenu(screen.getByText('Catatan'));fireEvent.click(screen.getByRole('menuitem',{name:/Sembunyikan kolom/}));
 expect(document.querySelector('style')!.textContent).toContain(':nth-child(4)');page.unmount();render(<Table/>);
 fireEvent.click(screen.getByLabelText('Tampilkan semua kolom'));expect(document.querySelector('style')!.textContent).not.toContain(':nth-child(4)');
});
const press=(el:Element,type:string,init:MouseEventInit={})=>act(()=>{el.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,button:0,...init}));});
const td=(name:string)=>cell(name).closest('td')!;
it('menyeret memilih blok sel, menampilkan total, menyalin, dan mengosongkannya',async()=>{
 const writeText=vi.fn().mockResolvedValue(undefined);vi.stubGlobal('navigator',Object.assign(Object.create(navigator),{clipboard:{writeText}}));
 render(<Table/>);press(td('Jumlah Bayam'),'pointerdown');press(td('Jumlah Selada'),'pointerover');press(document.body,'pointerup');
 expect(screen.getByText('3 sel · Total 21 · Rata-rata 7')).toBeInTheDocument();
 fireEvent.keyDown(cell('Jumlah Bayam'),{key:'c',ctrlKey:true});await waitFor(()=>expect(writeText).toHaveBeenCalledWith('9\n10\n2'));
 press(td('Catatan Selada'),'pointerdown',{shiftKey:true});expect(document.querySelectorAll('td[data-in-range]')).toHaveLength(6);
 vi.unstubAllGlobals();
});
it('Ctrl+D mengisi ke bawah, lalu bisa diurungkan dan diulangi',async()=>{
 render(<Table/>);cell('Jumlah Bayam').focus();press(td('Jumlah Bayam'),'pointerdown');press(document.body,'pointerup');
 fireEvent.keyDown(cell('Jumlah Bayam'),{key:'ArrowDown',shiftKey:true});fireEvent.keyDown(cell('Jumlah Bayam'),{key:'ArrowDown',shiftKey:true});
 fireEvent.keyDown(cell('Jumlah Bayam'),{key:'d',ctrlKey:true});fireEvent.click(within(screen.getByRole('dialog',{name:'Isi ke bawah'})).getByText('Simpan 2 sel'));
 await waitFor(()=>expect(cell('Jumlah Selada')).toHaveTextContent('9'));await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 fireEvent.keyDown(cell('Jumlah Bayam'),{key:'z',ctrlKey:true});await waitFor(()=>expect(cell('Jumlah Kale')).toHaveTextContent('10'));await waitFor(()=>expect(cell('Jumlah Selada')).toHaveTextContent('2'));
 await waitFor(()=>{fireEvent.keyDown(cell('Jumlah Bayam'),{key:'y',ctrlKey:true});expect(cell('Jumlah Selada')).toHaveTextContent('9');});
});
it('Enter menyimpan lalu turun satu sel, dan Tab pindah ke kanan',async()=>{
 render(<Table/>);fireEvent.keyDown(cell('Jumlah Bayam'),{key:'F2'});const input=screen.getByLabelText('Jumlah Bayam');fireEvent.change(input,{target:{value:'8'}});fireEvent.keyDown(input,{key:'Enter'});
 await waitFor(()=>expect(cell('Jumlah Kale')).toHaveFocus());expect(cell('Jumlah Bayam')).toHaveTextContent('8');
 fireEvent.keyDown(cell('Jumlah Kale'),{key:'Tab'});expect(cell('Catatan Kale')).toHaveFocus();
});
it('cari dan ganti hanya mengubah sel yang cocok lewat pratinjau',async()=>{
 render(<Table/>);fireEvent.keyDown(cell('Jumlah Bayam'),{key:'h',ctrlKey:true});
 fireEvent.change(screen.getByLabelText('Cari'),{target:{value:'x'}});fireEvent.change(screen.getByLabelText('Ganti dengan'),{target:{value:'segar'}});fireEvent.click(screen.getByText('Lihat hasil'));
 const input=await screen.findByLabelText('Catatan Kale');expect(input).toHaveValue('segar');expect(cell('Catatan Bayam')).toHaveTextContent('—');
});
