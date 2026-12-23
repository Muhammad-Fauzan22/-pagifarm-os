import {useCallback,useEffect,useMemo,useRef,useState,type HTMLAttributes,type ReactNode} from 'react';
import {ArrowDownAZ,ArrowUpAZ,ClipboardPaste,Copy,CopyPlus,Download,Eraser,Eye,EyeOff,Filter,History,MoreHorizontal,Pencil,Plus,Scissors,Search,Sigma,Trash2,Undo2,X} from 'lucide-react';
import {createPortal} from 'react-dom';
import {useApp} from '@/app/providers/AppContext';
import {normalizeCell,parsePlainNumber,parseTsv,toTsv} from '@/domain/gridData';
import {buildCsv,downloadBlob} from '@/utils/csv';
import {selectableRow} from './selectableRow';
import {RemoveDialog,type RemoveItem,type RemoveVerb} from './RemoveDialog';
import {FloatingMenu,type MenuItem,type MenuState} from './grid/FloatingMenu';
import {CellChangesDialog,ColumnFilterDialog,ColumnStatsDialog,RowHistoryDialog,type CellChange} from './grid/GridDialogs';
import {CELL_SAVED,cellHandle,saveCell,type CellHandle,type CellSaved} from './grid/cellHandles';
import {cellText,dataCells,useGridView,type GridColumn} from './grid/useGridView';

type RemoveConfig<T>={verb?:RemoveVerb;note:string;askReason?:boolean;blocked?:(row:T)=>string|undefined;confirm?:(row:T)=>string|undefined;run:(row:T,reason:string)=>Promise<unknown>;
 /** Urutan proses bila catatan saling bergantung, mis. pengemasan terbaru dahulu. */
 order?:(a:T,b:T)=>number};
export type RowToolsConfig<T>={
 /** Nama tabel, dipakai untuk nama berkas unduhan dan mengingat kolom tersembunyi. */
 name:string;
 /** Baris yang sedang tampil. Aksi massal tidak pernah menyentuh baris yang tersaring. */
 rows:T[];id:(row:T)=>string;label:(row:T)=>string;
 /** Tabel yang hanya memuat satu halaman data: urut, cari, dan filter dimatikan supaya hasilnya tidak menyesatkan. */
 paged?:boolean;
 open?:(row:T)=>void;editable?:(row:T)=>boolean;remove?:RemoveConfig<T>;
 /** Membuka formulir baris baru. */
 create?:()=>void;
 /** Membuka formulir baris baru yang sudah terisi dari baris ini. Belum menyimpan. */
 duplicate?:(row:T)=>void;
 /** Catatan yang riwayatnya ditampilkan, bila berbeda dari id baris. */
 historyId?:(row:T)=>string;
 actions?:(row:T)=>{label:string;icon?:ReactNode;run:()=>void}[];
 /** Tindakan untuk semua baris terpilih sekaligus. */
 bulk?:(rows:T[])=>{label:string;icon?:ReactNode;run:()=>void}[];
};
type Dialog={kind:'filter'|'stats';column:GridColumn}|{kind:'history';id:string;label:string}|{kind:'changes';title:string;note?:string;changes:CellChange[]};
const CONTROL='button,a,input,select,textarea,summary,details,[role="button"]';
const PASTE_LIMIT=300;
const icon=(I:typeof Copy)=><I size={16}/>;
const shownValue=(h:CellHandle,value:string)=>h.options?.find(o=>o.value===value)?.label??value;

export function useRowTools<T>({name,rows,id,label,paged,open,editable,remove,create,duplicate,actions,bulk,historyId}:RowToolsConfig<T>){
 const {notify,can}=useApp();
 const [picked,setPicked]=useState<ReadonlySet<string>>(new Set());
 const [menu,setMenu]=useState<MenuState|null>(null);
 const [removing,setRemoving]=useState<T[]|null>(null);
 const [dialog,setDialog]=useState<Dialog|null>(null);
 const [undo,setUndo]=useState<{handle:CellHandle;from:string;to:string}[][]>([]);
 const [undoing,setUndoing]=useState(false);
 const anchor=useRef<string|null>(null),press=useRef<ReturnType<typeof setTimeout>|null>(null),held=useRef(false);
 const idRef=useRef(id);idRef.current=id;
 const stableId=useCallback((r:T)=>idRef.current(r),[]);
 const grid=useGridView(name,rows,stableId);
 const {table,columns}=grid,shown=grid.visible;
 const selected=shown.filter(r=>picked.has(id(r)));
 const closeMenu=useCallback(()=>setMenu(null),[]);
 const clear=()=>setPicked(new Set());
 const toggle=(row:T,range=false)=>{
  const key=id(row),keys=shown.map(id),from=anchor.current?keys.indexOf(anchor.current):-1,to=keys.indexOf(key);
  setPicked(old=>{const next=new Set(old);
   if(range&&from>=0)for(const k of keys.slice(Math.min(from,to),Math.max(from,to)+1))next.add(k);
   else if(next.has(key))next.delete(key);else next.add(key);
   return next;});
  anchor.current=key;
 };
 const all=shown.length>0&&selected.length===shown.length;
 const selectAll=()=>setPicked(all?new Set():new Set(shown.map(id)));

 // Salin, unduh, dan hitung selalu memakai kolom dan baris yang sedang terlihat.
 const visibleColumns=columns.filter(c=>!grid.isHidden(c));
 const matrix=(list:T[])=>{const texts=grid.read();return list.map(r=>{const cells=texts.get(id(r));return cells?visibleColumns.map(c=>cells[c.index]??''):[label(r)];});};
 const copy=async(text:string,message:string)=>{try{await navigator.clipboard.writeText(text);notify(message);}catch{notify('Peramban menolak akses salin. Pilih teks lalu tekan Ctrl+C.','error');}};
 const copyRows=(list:T[],withHeader=false)=>copy(toTsv([...(withHeader?[visibleColumns.map(c=>c.title)]:[]),...matrix(list)]),list.length+' baris disalin. Tempel di Excel atau Google Sheets.');
 const fileName=()=>'PagiFarm-'+name.replace(/[^a-zA-Z0-9]+/g,'-')+'-'+new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
 const downloadCsv=()=>downloadBlob(new Blob([buildCsv(visibleColumns.map(c=>c.title),matrix(selected.length?selected:shown))],{type:'text/csv;charset=utf-8'}),fileName()+'.csv');
 const downloadExcel=async()=>{
  try{
   const {exportToExcel}=await import('@/services/reporting/exportExcel');
   const data=matrix(selected.length?selected:shown);
   await exportToExcel({filename:fileName(),title:name,subtitle:'',sheetName:name,columns:visibleColumns.map((c,i)=>({header:c.title,key:String(i),width:Math.min(45,Math.max(c.title.length,...data.map(r=>(r[i]??'').length))+3)})),
    rows:data.map(r=>Object.fromEntries(r.map((v,i)=>{const n=/^0\d/.test(v)||v.replace(/\D/g,'').length>15?null:parsePlainNumber(v);return [String(i),n??v];})))});
  }catch(e){notify(e instanceof Error?e.message:'Gagal membuat Excel.','error');}
 };

 // Perubahan banyak sel: dihitung dari sel yang bisa diedit di layar, lalu lewat pratinjau.
 const rowElements=()=>Array.from(table?.querySelectorAll<HTMLElement>('tbody>tr[data-row-id]')??[]).filter(r=>!r.hidden);
 const change=(tr:Element,column:GridColumn,raw:string):CellChange|null=>{
  const td=dataCells(tr)[column.index],h=cellHandle(td);
  const rowName=rows.find(r=>id(r)===tr.getAttribute('data-row-id'));const place=(rowName?label(rowName):'Baris')+' · '+column.title;
  if(!h)return td?{handle:{} as CellHandle,place,from:cellText(td),to:raw,shown:raw,error:'Sel ini tidak bisa diedit langsung.'}:null;
  const result=normalizeCell(h.kind,h.options,raw),from=h.value;
  if('error' in result)return {handle:h,place,from,to:raw,shown:raw,error:result.error};
  if(result.value===from)return null;
  return {handle:h,place,from,to:result.value,shown:shownValue(h,result.value),error:h.check(result.value)||undefined};
 };
 const propose=(title:string,changes:CellChange[],note?:string)=>{
  if(!changes.length){notify('Tidak ada sel yang berubah.','info');return;}
  if(changes.length>PASTE_LIMIT){notify('Maksimal '+PASTE_LIMIT+' sel sekali proses.','error');return;}
  if(changes.length===1&&!changes[0].error){changes[0].handle.begin(changes[0].to);return;}
  setDialog({kind:'changes',title,note,changes});
 };
 const columnOf=(el:Element)=>{const td=el.closest('td,th');return td?columns.find(c=>c.child===(td as HTMLTableCellElement).cellIndex+1):undefined;};
 const paste=(target:Element,text:string)=>{
  const tr=target.closest('tr'),column=columnOf(target);if(!tr||!column||!text)return;
  const block=parseTsv(text),trs=rowElements(),single=block.length===1&&block[0].length===1;
  const key=tr.getAttribute('data-row-id');
  if(single&&selected.length>1&&key&&picked.has(key)){fill(column,block[0][0]);return;}
  const from=trs.indexOf(tr as HTMLElement),start=visibleColumns.indexOf(column),changes:CellChange[]=[];
  block.slice(0,trs.length-from).forEach((line,y)=>line.forEach((raw,x)=>{const c=visibleColumns[start+x];if(c&&raw.trim()){const v=change(trs[from+y],c,raw);if(v)changes.push(v);}}));
  const extra=block.length-(trs.length-from);
  propose('Tempel data',changes,extra>0?extra+' baris tidak ditempel karena melewati baris terakhir. Tambahkan barisnya dahulu.':undefined);
 };
 const fill=(column:GridColumn,raw:string)=>{const keys=new Set(selected.map(id));propose('Isi kolom '+column.title,rowElements().filter(r=>keys.has(r.dataset.rowId!)).map(r=>change(r,column,raw)).filter((c):c is CellChange=>!!c));};
 const pasteFromMenu=async(target:Element)=>{let text='';try{text=await navigator.clipboard.readText();}catch{notify('Peramban menolak akses tempel. Klik selnya, lalu tekan Ctrl+V.','error');return;}paste(target,text);};
 const undoLast=async()=>{
  const last=undo[undo.length-1];if(!last||undoing)return;
  setUndoing(true);setUndo(old=>old.slice(0,-1));let ok=0,error='';
  for(const c of last.slice().reverse()){try{if(c.handle.value!==c.to)throw Error('nilai sudah berubah lagi');await saveCell(c.handle,c.from);ok++;}catch(e){error=e instanceof Error?e.message:'gagal disimpan';}}
  setUndoing(false);
  if(error)notify((ok?ok+' sel dikembalikan, sisanya tidak: ':'Tidak bisa diurungkan: ')+error,'error');else notify(ok+' sel dikembalikan ke nilai sebelumnya.');
 };

 const columnItems=(c:GridColumn):MenuItem[]=>[
  ...(paged?[]:[
   {text:'Urutkan A ke Z / kecil ke besar',icon:icon(ArrowDownAZ),run:()=>grid.setSort({column:c.index,direction:1})},
   {text:'Urutkan Z ke A / besar ke kecil',icon:icon(ArrowUpAZ),run:()=>grid.setSort({column:c.index,direction:-1})},
   {text:'Filter kolom…',icon:icon(Filter),run:()=>setDialog({kind:'filter',column:c})}]),
  {text:'Hitung kolom (total, rata-rata)',icon:icon(Sigma),run:()=>setDialog({kind:'stats',column:c})},
  {text:'Sembunyikan kolom',icon:icon(EyeOff),disabled:visibleColumns.length<2,run:()=>grid.toggleColumn(c)},
 ];
 const verb=remove?.verb??'Hapus';
 const show=(row:T,x:number,y:number,target:Element)=>{
  const group=picked.has(id(row))&&selected.length>1?selected:null,td=target.closest('td'),column=td&&!td.matches('.pf-select-cell,.pf-row-actions')?columnOf(td):undefined;
  const h=column?cellHandle(target):undefined,text=column&&td?cellText(td):'',mayEdit=editable?.(row)??true;
  setMenu({x,y,title:group?group.length+' baris terpilih':label(row),groups:[
   [!group&&open&&{text:mayEdit?'Edit semua isian…':'Lihat detail',icon:icon(mayEdit?Pencil:Eye),run:()=>open(row),hint:'Enter'},
    ...(group?bulk?.(group)??[]:actions?.(row)??[]).map(a=>({text:a.label,icon:a.icon,run:a.run}))],
   [h&&{text:'Ubah sel',icon:icon(Pencil),run:()=>h.begin(),hint:'F2'},
    h&&!h.required&&h.value!==''&&{text:'Potong sel',icon:icon(Scissors),run:()=>void copy(text,'Isi sel disalin. Tekan Enter untuk mengosongkan sel.').then(()=>h.begin('')),hint:'Ctrl+X'},
    text&&{text:'Salin sel',icon:icon(Copy),run:()=>void copy(text,'Isi sel disalin.'),hint:'Ctrl+C'},
    h&&{text:'Tempel di sini',icon:icon(ClipboardPaste),run:()=>void pasteFromMenu(target),hint:'Ctrl+V'},
    h&&!h.required&&h.value!==''&&{text:'Kosongkan sel',icon:icon(Eraser),run:()=>h.begin('')},
    h&&group&&column&&{text:'Isi nilai ini ke '+group.length+' baris terpilih',icon:icon(CopyPlus),run:()=>fill(column,h.value)}],
   [{text:group?'Salin '+group.length+' baris':'Salin baris',icon:icon(Copy),run:()=>void copyRows(group??[row])},
    create&&{text:'Tambah baris baru',icon:icon(Plus),run:create},
    !group&&duplicate&&{text:'Duplikat baris',icon:icon(CopyPlus),run:()=>duplicate(row)},
    !group&&can('audit.view')&&{text:'Riwayat perubahan',icon:icon(History),run:()=>setDialog({kind:'history',id:(historyId??id)(row),label:label(row)})}],
   column?[!paged&&{text:'Tampilkan hanya “'+(text||'kosong')+'”',icon:icon(Filter),run:()=>grid.setFilter(column.index,new Set([text]))},...columnItems(column)]:[],
   [{text:'Pilih baris ini',checked:picked.has(id(row)),run:()=>toggle(row)},{text:'Pilih semua baris ('+shown.length+')',checked:all,run:selectAll}],
   [remove&&{text:group?verb+' '+group.length+' baris terpilih':verb+' baris',icon:icon(Trash2),danger:true,run:()=>setRemoving(group??[row]),hint:group?'':'Del'}],
  ]});
 };

 // Pintasan papan ketik dan menu judul kolom dipasang di tabel agar semua halaman berperilaku sama.
 const live=useRef({paste,copy,undoLast,columnItems,columnOf,rowElements,closeMenu});
 live.current={paste,copy,undoLast,columnItems,columnOf,rowElements,closeMenu};
 useEffect(()=>{
  if(!table)return;
  const cellButton=(e:Event)=>{const b=e.target instanceof Element?e.target.closest('[data-cell]>button'):null;return b instanceof HTMLButtonElement?b:null;};
  const keys=(e:KeyboardEvent)=>{
   const button=cellButton(e);if(!button)return;const h=cellHandle(button),mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();if(!h)return;
   const stop=()=>{e.preventDefault();e.stopPropagation();};
   if(mod&&key==='c'&&!window.getSelection()?.toString()){stop();void live.current.copy(cellText(button),'Isi sel disalin.');}
   else if(mod&&key==='x'&&!h.required){stop();void live.current.copy(cellText(button),'Isi sel disalin. Tekan Enter untuk mengosongkan sel.').then(()=>h.begin(''));}
   else if(mod&&key==='z'){stop();void live.current.undoLast();}
   else if(e.key==='F2'){stop();h.begin();}
   else if((e.key==='Delete'||e.key==='Backspace')&&!h.required&&h.value!==''){stop();h.begin('');}
   else if(e.key.length===1&&e.key!==' '&&!mod&&!e.altKey){stop();h.begin(h.kind==='date'||h.options||(h.kind==='number'&&!/[\d-]/.test(e.key))?undefined:e.key);}
   else if(e.key.startsWith('Arrow')){
    stop();const td=button.closest('td'),tr=button.closest('tr');if(!td||!tr)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const list=Array.from(tr.querySelectorAll<HTMLElement>('[data-cell]>button')).filter(b=>getComputedStyle(b.closest('td')!).display!=='none');list[list.indexOf(button)+(e.key==='ArrowRight'?1:-1)]?.focus();}
    else{const list=live.current.rowElements(),step=e.key==='ArrowDown'?1:-1;for(let i=list.indexOf(tr as HTMLElement)+step;i>=0&&i<list.length;i+=step){const next=list[i].children[td.cellIndex]?.querySelector<HTMLElement>('[data-cell]>button');if(next){next.focus();break;}}}
   }
  };
  const onPaste=(e:ClipboardEvent)=>{const button=cellButton(e);if(!button)return;e.preventDefault();live.current.paste(button,e.clipboardData?.getData('text/plain')??'');};
  const saved=(e:Event)=>{const d=(e as CustomEvent<CellSaved>).detail;setUndo(old=>[...old.slice(-19),[d]]);};
  const header=(e:MouseEvent)=>{
   const th=e.target instanceof Element?e.target.closest('thead th'):null;if(!th||e.target instanceof Element&&e.target.closest('input,button,a,label'))return;
   const column=live.current.columnOf(th);if(!column||th.matches('.pf-select-cell,.pf-row-actions'))return;
   e.preventDefault();setMenu({x:e.clientX,y:e.clientY,title:column.title,groups:[live.current.columnItems(column)]});
  };
  table.addEventListener('keydown',keys);table.addEventListener('paste',onPaste);table.addEventListener(CELL_SAVED,saved);
  table.addEventListener('contextmenu',header);table.addEventListener('click',header);
  return()=>{table.removeEventListener('keydown',keys);table.removeEventListener('paste',onPaste);table.removeEventListener(CELL_SAVED,saved);table.removeEventListener('contextmenu',header);table.removeEventListener('click',header);};
 },[table]);
 useEffect(()=>()=>{if(press.current)clearTimeout(press.current);},[]);
 const cancelPress=()=>{if(press.current)clearTimeout(press.current);press.current=null;};

 const rowProps=(row:T):HTMLAttributes<HTMLElement>&{'data-row-id':string}=>{
  const base=selectableRow('Buka '+label(row),()=>open?.(row),!!open),on=picked.has(id(row));
  return {...base,'data-row-id':id(row),hidden:!grid.shows(row)||undefined,'aria-selected':on||undefined,className:(base.className??'')+(on?' pf-row-picked':''),
   onClick:e=>{
    if(held.current){held.current=false;return;}
    if(e.target instanceof Element&&e.target.closest(CONTROL))return;
    if(e.ctrlKey||e.metaKey||e.shiftKey||selected.length){toggle(row,e.shiftKey);return;}
    // Dengan mouse, satu klik hanya memilih posisi seperti spreadsheet. Formulir dibuka lewat klik dua kali atau menu.
    if(window.matchMedia?.('(pointer: coarse)').matches)base.onClick?.(e);
   },
   onDoubleClick:e=>{if(!(e.target instanceof Element&&e.target.closest(CONTROL))&&!e.ctrlKey&&!e.shiftKey)open?.(row);},
   onKeyDown:e=>{if(e.target===e.currentTarget&&e.key==='Delete'&&remove){e.preventDefault();setRemoving([row]);return;}base.onKeyDown?.(e);},
   onContextMenu:e=>{
    if(!(e.target instanceof Element)||e.target.closest('input,select,textarea,a'))return;
    e.preventDefault();cancelPress();
    // Tombol menu pada keyboard tidak membawa posisi kursor.
    const r=e.currentTarget.getBoundingClientRect();show(row,e.clientX||r.left+24,e.clientY||r.top+24,e.target);
   },
   // Safari iPhone tidak mengirim contextmenu, jadi tahan baris setengah detik.
   onTouchStart:e=>{
    held.current=false;const t=e.touches[0],target=e.target;
    if(e.touches.length!==1||!(target instanceof Element)||target.closest('input,select,textarea,a'))return;
    cancelPress();press.current=setTimeout(()=>{held.current=true;show(row,t.clientX,t.clientY,target);},500);
   },
   // Klik susulan setelah menu terbuka tidak boleh ikut membuka editor sel.
   onClickCapture:e=>{if(held.current&&e.target instanceof Element&&e.target.closest(CONTROL)){held.current=false;e.preventDefault();e.stopPropagation();}},
   onTouchMove:cancelPress,onTouchEnd:cancelPress,onTouchCancel:cancelPress,
  };
 };
 const checkbox=(row:T)=><label className="inline-flex items-center justify-center h-9 w-9 cursor-pointer" onClick={e=>e.stopPropagation()}><input type="checkbox" className="h-4 w-4 accent-[var(--pf-brand)]" aria-label={'Pilih '+label(row)} checked={picked.has(id(row))} onChange={e=>toggle(row,!!(e.nativeEvent as MouseEvent).shiftKey)}/></label>;
 const head=<th ref={grid.headRef} className="pf-select-cell"><label className="inline-flex items-center justify-center h-9 w-9 cursor-pointer"><input type="checkbox" className="h-4 w-4 accent-[var(--pf-brand)]" aria-label="Pilih semua baris" disabled={!shown.length} checked={all} ref={el=>{if(el)el.indeterminate=selected.length>0&&!all;}} onChange={selectAll}/></label></th>;
 const cell=(row:T)=><td className="pf-select-cell" onClick={e=>e.stopPropagation()}>{checkbox(row)}</td>;
 const menuHead=<th className="pf-row-actions"><span className="sr-only">Aksi</span></th>;
 const menuButton=(row:T)=><button type="button" aria-haspopup="menu" aria-label={'Menu '+label(row)} title="Edit, salin, hapus" className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-input text-ink-secondary hover:bg-forest-surface hover:text-ink" onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();show(row,r.right-288,r.bottom+4,e.currentTarget);}}><MoreHorizontal size={18}/></button>;
 const menuCell=(row:T)=><td className="pf-row-actions" onClick={e=>e.stopPropagation()}>{menuButton(row)}</td>;

 const scope=selected.length?selected.length+' baris terpilih':paged?shown.length+' baris di halaman ini':shown.length+' baris';
 const bars:[string,()=>MenuState['groups']][]=[
  ['Edit',()=>[[{text:'Urungkan perubahan sel',icon:icon(Undo2),hint:'Ctrl+Z',disabled:!undo.length||undoing,run:()=>void undoLast()}],
   [{text:'Salin '+scope,icon:icon(Copy),disabled:!shown.length,run:()=>void copyRows(selected.length?selected:shown,true)},{text:'Pilih semua baris',checked:all,disabled:!shown.length,run:selectAll}],
   [remove&&{text:verb+' baris terpilih',icon:icon(Trash2),danger:true,disabled:!selected.length,run:()=>setRemoving(selected)}]]],
  ...(create?[['Sisipkan',()=>[[{text:'Tambah baris baru',icon:icon(Plus),run:create},duplicate&&{text:'Duplikat baris terpilih',icon:icon(CopyPlus),disabled:selected.length!==1,run:()=>duplicate(selected[0])}]]] as [string,()=>MenuState['groups']]]:[]),
  ['Lihat',()=>[[{text:'Baris rapat',checked:grid.prefs.compact,run:()=>grid.updatePrefs({compact:!grid.prefs.compact})},{text:'Bekukan kolom pertama',checked:grid.prefs.freeze,run:()=>grid.updatePrefs({freeze:!grid.prefs.freeze})}],
   columns.map(c=>({text:'Kolom '+c.title,checked:!grid.isHidden(c),disabled:!grid.isHidden(c)&&visibleColumns.length<2,run:()=>grid.toggleColumn(c)}))]],
  ['Data',()=>[paged?[]:visibleColumns.map(c=>({text:'Urutkan & filter '+c.title,icon:icon(Filter),run:()=>{const r=table?.getBoundingClientRect();setMenu({x:r?.left??8,y:Math.max(8,r?.top??8),title:c.title,groups:[columnItems(c)]});}})),
   paged?visibleColumns.map(c=>({text:'Hitung '+c.title,icon:icon(Sigma),run:()=>setDialog({kind:'stats',column:c})})):[{text:'Hapus urutan dan filter',icon:icon(X),disabled:!grid.active,run:grid.reset}]]],
  ['Unduh',()=>[[{text:'Excel (.xlsx), '+scope,icon:icon(Download),disabled:!shown.length,run:()=>void downloadExcel()},{text:'CSV, '+scope,icon:icon(Download),disabled:!shown.length,run:downloadCsv}]]],
 ];
 const chip=(key:string,text:string,action:string,run:()=>void)=><button key={key} type="button" aria-label={action} title={action} onClick={run} className="inline-flex max-w-[16rem] items-center gap-1 rounded-full border border-line px-2.5 min-h-[32px] text-xs"><span className="truncate">{text}</span><X size={13} className="shrink-0"/></button>;
 const hiddenCount=columns.length-visibleColumns.length;
 const bar=<div role="toolbar" aria-label={'Menu tabel '+name} className="pf-grid-bar sticky left-0 flex max-w-full flex-wrap items-center gap-x-1 gap-y-1.5 border-b border-line px-2 py-1.5 text-sm no-print">
  <style>{grid.css}</style>
  {bars.map(([text,groups])=><button key={text} type="button" aria-haspopup="menu" className="rounded-input px-2.5 min-h-[40px] sm:min-h-[32px] hover:bg-forest-surface" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();setMenu({x:r.left,y:r.bottom+2,title:text,groups:groups()});}}>{text}</button>)}
  {!paged&&<label className="ml-auto inline-flex items-center gap-1.5 rounded-input border border-line px-2 min-h-[36px] sm:min-h-[32px]"><Search size={14} className="shrink-0 text-ink-muted"/><input type="search" aria-label={'Cari di tabel '+name} placeholder="Cari di tabel" className="w-32 min-w-0 bg-transparent text-sm outline-none" value={grid.query} onChange={e=>grid.setQuery(e.target.value)}/></label>}
  {(grid.active||hiddenCount>0)&&<div className="flex w-full flex-wrap items-center gap-1.5">
   {grid.active&&<span role="status" className="text-xs text-ink-secondary">{shown.length} dari {rows.length} baris</span>}
   {grid.sort&&chip('sort','Urut: '+(columns[grid.sort.column]?.title??'')+(grid.sort.direction===1?' ↑':' ↓'),'Hapus urutan',()=>grid.setSort(null))}
   {[...grid.filters].map(([i,v])=>chip('f'+i,(columns[i]?.title??'')+': '+(v.size===1?[...v][0]||'(kosong)':v.size+' nilai'),'Hapus filter '+(columns[i]?.title??''),()=>grid.setFilter(i,null)))}
   {hiddenCount>0&&chip('hidden',hiddenCount+' kolom disembunyikan','Tampilkan semua kolom',()=>grid.updatePrefs({hidden:[]}))}
  </div>}
 </div>;

 const items=(list:T[]):RemoveItem[]=>(remove?.order?list.slice().sort(remove.order):list).map(r=>({id:id(r),label:label(r),blocked:remove!.blocked?.(r),confirm:remove!.confirm?.(r),run:reason=>remove!.run(r,reason)}));
 const columnTexts=(c:GridColumn,list:T[])=>{const t=grid.read();return list.map(r=>t.get(id(r))?.[c.index]??'');};
 const values=useMemo(()=>dialog?.kind==='filter'?[...new Set(rows.map(r=>grid.read().get(id(r))?.[dialog.column.index]??''))].sort((a,b)=>a.localeCompare(b,'id',{numeric:true})):[],[dialog]); // eslint-disable-line react-hooks/exhaustive-deps -- daftar nilai dibekukan saat dialog dibuka
 const overlay=<>
  {menu&&<FloatingMenu menu={menu} onClose={closeMenu}/>}
  {selected.length>0&&createPortal(<div role="toolbar" aria-label="Aksi baris terpilih" className="fixed z-40 left-1/2 -translate-x-1/2 bottom-24 lg:bottom-6 flex max-w-[calc(100vw-16px)] items-center gap-1 rounded-full border border-line-strong bg-surface px-2 py-1.5 shadow-xl text-sm no-print">
   <span role="status" className="px-2 font-semibold whitespace-nowrap">{selected.length} dipilih</span>
   <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] hover:bg-canvas" onClick={()=>void copyRows(selected)}><Copy size={16}/>Salin</button>
   {bulk?.(selected).map(a=><button key={a.label} type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] font-semibold hover:bg-canvas" onClick={a.run}>{a.icon}{a.label}</button>)}
   {remove&&<button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] font-semibold text-status-danger hover:bg-canvas" onClick={()=>setRemoving(selected)}><Trash2 size={16}/>{verb}</button>}
   <button type="button" aria-label="Batalkan pilihan" className="inline-flex items-center justify-center rounded-full min-h-[40px] min-w-[40px] hover:bg-canvas" onClick={clear}><X size={16}/></button>
  </div>,document.body)}
  {removing&&remove&&<RemoveDialog items={items(removing)} verb={verb} note={remove.note} askReason={remove.askReason} onClose={()=>setRemoving(null)} onDone={message=>{notify(message);clear();}}/>}
  {dialog?.kind==='filter'&&<ColumnFilterDialog title={dialog.column.title} values={values} allowed={grid.filters.get(dialog.column.index)} onClose={()=>setDialog(null)} onApply={v=>{grid.setFilter(dialog.column.index,v);setDialog(null);}}/>}
  {dialog?.kind==='stats'&&<ColumnStatsDialog title={dialog.column.title} texts={columnTexts(dialog.column,selected.length?selected:shown)} scope={'Dari '+scope+'.'} onClose={()=>setDialog(null)}/>}
  {dialog?.kind==='history'&&<RowHistoryDialog title={dialog.label} entityId={dialog.id} onClose={()=>setDialog(null)}/>}
  {dialog?.kind==='changes'&&<CellChangesDialog title={dialog.title} note={dialog.note} changes={dialog.changes} onClose={()=>setDialog(null)} onDone={saved=>{if(!saved.length)return;notify(saved.length+' sel disimpan.');setUndo(old=>[...old.slice(-19),saved.map(({handle,from,to})=>({handle,from,to}))]);}}/>}
 </>;
 return {head,cell,checkbox,menuHead,menuCell,menuButton,rowProps,overlay,bar,view:grid.view,selected};
}
