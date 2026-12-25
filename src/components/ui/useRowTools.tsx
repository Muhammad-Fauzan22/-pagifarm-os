import {usePhone} from './usePhone';
import {useCallback,useEffect,useMemo,useRef,useState,type HTMLAttributes,type ReactNode} from 'react';
import {ArrowDownAZ,ArrowDownToLine,ArrowUpAZ,ClipboardPaste,Copy,CopyPlus,Download,Eraser,Eye,EyeOff,Filter,History,MoreHorizontal,Pencil,Plus,Redo2,Replace,Scissors,Search,Sigma,SlidersHorizontal,Trash2,Undo2,X} from 'lucide-react';
import {createPortal} from 'react-dom';
import {useApp} from '@/app/providers/AppContext';
import {columnStats,normalizeCell,parsePlainNumber,parseTsv,toTsv} from '@/domain/gridData';
import {buildCsv,downloadBlob} from '@/utils/csv';
import {selectableRow} from './selectableRow';
import {RemoveDialog,type Blocked,type RemoveItem,type RemoveVerb} from './RemoveDialog';
import {FloatingMenu,type MenuItem,type MenuState} from './grid/FloatingMenu';
import {CellChangesDialog,ColumnFilterDialog,ColumnStatsDialog,ReplaceDialog,RowHistoryDialog,type CellChange} from './grid/GridDialogs';
import {CELL_MOVE,CELL_SAVED,cellHandle,saveCell,type CellHandle,type CellSaved} from './grid/cellHandles';
import {useCellRange} from './grid/useCellRange';
import {cellText,dataCells,useGridView,type GridColumn} from './grid/useGridView';
import {DateMenu} from './DateMenu';
import {ALL_DATES,dayOf,inDateRange,isAllDates,rangeFromUrl,type DateRange} from '@/domain/dateRange';

type RemoveConfig<T>={verb?:RemoveVerb;note:string;askReason?:boolean;blocked?:(row:T)=>Blocked|undefined;confirm?:(row:T)=>string|undefined;run:(row:T,reason:string)=>Promise<unknown>;
 /** Urutan proses bila catatan saling bergantung, mis. pengemasan terbaru dahulu. */
 order?:(a:T,b:T)=>number};
export type RowToolsConfig<T>={
 /** Nama tabel, dipakai untuk nama berkas unduhan dan mengingat kolom tersembunyi. */
 name:string;
 /** Baris yang sedang tampil. Aksi massal tidak pernah menyentuh baris yang tersaring. */
 rows:T[];id:(row:T)=>string;label:(row:T)=>string;
 /** Tabel yang hanya memuat satu halaman data: urut, cari, dan filter dimatikan supaya hasilnya tidak menyesatkan. */
 paged?:boolean;
 /** Tanggal catatan. Bila diisi, menu tabel punya pilihan tanggal sendiri. */
 date?:(row:T)=>string|null|undefined;
 /** Tabel berisi tanggal yang akan datang, misalnya perkiraan panen atau jatuh tempo. */
 future?:boolean;
 /** Pilihan tanggal yang diatur halaman, untuk tabel yang datanya dihitung atau dipotong per halaman. */
 period?:{value:DateRange;onChange:(range:DateRange)=>void};
 open?:(row:T)=>void;
 /** Klik dua kali membuka baris. Hanya untuk tabel ringkasan yang barisnya memang tautan. */
 openOnDouble?:boolean;
 /** Judul kolom yang awalnya disembunyikan di layar laptop supaya tabel tidak perlu digeser. */
 hiddenAtFirst?:string[];
 /** Alasan sebuah kolom tidak bisa diketik, dalam bahasa sehari-hari. */
 locked?:(row:T,column:string)=>string|undefined;
 editable?:(row:T)=>boolean;remove?:RemoveConfig<T>;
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
type Dialog={kind:'filter'|'stats';column:GridColumn}|{kind:'replace'}|{kind:'history';id:string;label:string}|{kind:'changes';title:string;note?:string;changes:CellChange[]};
const CONTROL='button,a,input,select,textarea,summary,details,[role="button"]';
const PASTE_LIMIT=300;
/** Jumlah kartu sekali tampil di HP, supaya halaman tidak menjadi sangat panjang. */
const CARD_PAGE=15;
const icon=(I:typeof Copy)=><I size={16}/>;
const shownValue=(h:CellHandle,value:string)=>h.options?.find(o=>o.value===value)?.label??value;

export function useRowTools<T>({name,rows:allRows,date,future,period,id,label,paged,open,openOnDouble,locked,editable,remove,create,duplicate,actions,bulk,historyId,hiddenAtFirst}:RowToolsConfig<T>){
 const {notify,can}=useApp();
 const [picked,setPicked]=useState<ReadonlySet<string>>(new Set());
 const [menu,setMenu]=useState<MenuState|null>(null);
 const [removing,setRemoving]=useState<T[]|null>(null);
 const [dialog,setDialog]=useState<Dialog|null>(null);
 const [undo,setUndo]=useState<{handle:CellHandle;from:string;to:string}[][]>([]);
 const [redo,setRedo]=useState<{handle:CellHandle;from:string;to:string}[][]>([]);
 const [undoing,setUndoing]=useState(false);
 const anchor=useRef<string|null>(null),press=useRef<ReturnType<typeof setTimeout>|null>(null),held=useRef(false);
 const hasCards=useRef(false),idRef=useRef(id);idRef.current=id;
 const stableId=useCallback((r:T)=>idRef.current(r),[]);
 const [ownPeriod,setOwnPeriod]=useState<DateRange>(()=>rangeFromUrl()??ALL_DATES);
 const dated=date&&!period&&!isAllDates(ownPeriod),rows=dated?allRows.filter(r=>inDateRange(dayOf(date(r)),ownPeriod)):allRows;
 const grid=useGridView(name,rows,stableId,hiddenAtFirst),phone=usePhone(),[asTable,setAsTable]=useState(false);
 const [limit,setLimit]=useState(CARD_PAGE),[withCards,setWithCards]=useState(false);
 useEffect(()=>{if(hasCards.current&&!withCards)setWithCards(true);}); // eslint-disable-line react-hooks/exhaustive-deps -- kartu baru diketahui setelah halaman selesai memuat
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
 // Klik dua kali tidak pernah membuka formulir: sel dibuka di tempat, atau alasannya dijelaskan.
 const editOrExplain=(row:T,target:Element)=>{
  const h=cellHandle(target);if(h){h.begin();return;}
  const column=columnOf(target);if(!column)return;
  notify(locked?.(row,column.title)??((editable?.(row)??true)?'Kolom “'+column.title+'” tidak diketik di tabel.'+(open?' Isian lain ada di klik kanan, lalu Edit semua isian.':''):'Baris ini tidak bisa diubah, karena sudah terkait catatan lain atau akun Anda tidak berhak.'),'info');
 };
 const explainAt=(target:Element)=>{const key=target.closest('tr')?.getAttribute('data-row-id'),row=rows.find(r=>id(r)===key);if(row)editOrExplain(row,target);};
 // Blok sel: salin, kosongkan, dan isi ke bawah tetap lewat validasi dan pratinjau yang sama.
 const range=useCellRange({table,columns:visibleColumns,rows:()=>rowElements()});
 const block=range.cells(),blockSize=block.reduce((n,r)=>n+r.length,0),many=blockSize>1;
 const found=(list:(CellChange|null)[])=>list.filter((c):c is CellChange=>!!c);
 const copyBlock=()=>{const b=range.cells();void copy(toTsv(b.map(r=>r.map(c=>cellText(c.td)))),b.reduce((n,r)=>n+r.length,0)+' sel disalin. Tempel di Excel atau Google Sheets.');};
 const clearBlock=()=>propose('Kosongkan sel',found(range.cells().flat().map(c=>cellHandle(c.td)?change(c.tr,c.column,''):null)));
 const fillDown=()=>{const [first,...rest]=range.cells();if(!first||!rest.length){notify('Pilih beberapa baris dulu. Isi sel teratas akan disalin ke bawah.','info');return;}
  propose('Isi ke bawah',found(rest.flatMap(r=>r.map((c,x)=>{const h=cellHandle(first[x].td);return h?change(c.tr,c.column,h.value):null;}))));};
 const replaceAll=(find:string,replacement:string,only:number|null)=>{
  setDialog(null);const needle=find.trim().toLowerCase(),changes:CellChange[]=[];
  for(const tr of rowElements())for(const c of visibleColumns){
   if(only!==null&&c.index!==only)continue;const h=cellHandle(dataCells(tr)[c.index]);if(!h)continue;
   const whole=h.kind!=='text'||!!h.options,text=shownValue(h,h.value),wanted=normalizeCell(h.kind,h.options,find);
   if(whole?!(text.toLowerCase()===needle||'value' in wanted&&wanted.value===h.value&&h.value!==''):!text.toLowerCase().includes(needle))continue;
   const v=change(tr,c,whole?replacement:text.replace(new RegExp(find.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),()=>replacement));if(v)changes.push(v);
  }
  propose('Cari dan ganti',changes);
 };
 const columnOf=(el:Element)=>{const td=el.closest('td,th');return td?columns.find(c=>c.child===(td as HTMLTableCellElement).cellIndex+1):undefined;};
 const paste=(target:Element,text:string)=>{
  const tr=target.closest('tr'),column=columnOf(target);if(!tr||!column||!text)return;
  const block=parseTsv(text),trs=rowElements(),single=block.length===1&&block[0].length===1,area=range.cells().flat();
  if(single&&area.length>1&&area.some(c=>c.td.contains(target))){propose('Isi blok sel',found(area.map(c=>change(c.tr,c.column,block[0][0]))));return;}
  const key=tr.getAttribute('data-row-id');
  if(single&&selected.length>1&&key&&picked.has(key)){fill(column,block[0][0]);return;}
  const from=trs.indexOf(tr as HTMLElement),start=visibleColumns.indexOf(column),changes:CellChange[]=[];
  block.slice(0,trs.length-from).forEach((line,y)=>line.forEach((raw,x)=>{const c=visibleColumns[start+x];if(c&&raw.trim()){const v=change(trs[from+y],c,raw);if(v)changes.push(v);}}));
  const extra=block.length-(trs.length-from);
  propose('Tempel data',changes,extra>0?extra+' baris tidak ditempel karena melewati baris terakhir. Tambahkan barisnya dahulu.':undefined);
 };
 const fill=(column:GridColumn,raw:string)=>{const keys=new Set(selected.map(id));propose('Isi kolom '+column.title,rowElements().filter(r=>keys.has(r.dataset.rowId!)).map(r=>change(r,column,raw)).filter((c):c is CellChange=>!!c));};
 const pasteFromMenu=async(target:Element)=>{let text='';try{text=await navigator.clipboard.readText();}catch{notify('Peramban menolak akses tempel. Klik selnya, lalu tekan Ctrl+V.','error');return;}paste(target,text);};
 const replay=async(back:boolean)=>{
  const stack=back?undo:redo,last=stack[stack.length-1];if(!last||undoing)return;
  setUndoing(true);(back?setUndo:setRedo)(old=>old.slice(0,-1));let ok=0,error='';const done:typeof last=[];
  for(const c of back?last.slice().reverse():last){try{if(c.handle.value!==(back?c.to:c.from))throw Error('nilai sudah berubah lagi');await saveCell(c.handle,back?c.from:c.to);ok++;done.push(c);}catch(e){error=e instanceof Error?e.message:'gagal disimpan';}}
  if(done.length)(back?setRedo:setUndo)(old=>[...old.slice(-19),back?done.reverse():done]);
  setUndoing(false);
  if(error)notify((ok?ok+' sel berhasil, sisanya tidak: ':back?'Tidak bisa diurungkan: ':'Tidak bisa diulangi: ')+error,'error');else notify(ok+(back?' sel dikembalikan ke nilai sebelumnya.':' sel diubah lagi.'));
 };
 const undoLast=()=>replay(true),redoLast=()=>replay(false);

 const columnItems=(c:GridColumn):(MenuItem|false)[]=>[
  ...(paged?[]:[
   {text:'Urutkan A ke Z / kecil ke besar',icon:icon(ArrowDownAZ),run:()=>grid.setSort({column:c.index,direction:1})},
   {text:'Urutkan Z ke A / besar ke kecil',icon:icon(ArrowUpAZ),run:()=>grid.setSort({column:c.index,direction:-1})},
   {text:'Filter kolom…',icon:icon(Filter),run:()=>setDialog({kind:'filter',column:c})}]),
  {text:'Hitung kolom (total, rata-rata)',icon:icon(Sigma),run:()=>setDialog({kind:'stats',column:c})},
  !!grid.prefs.widths[c.title]&&{text:'Kembalikan lebar kolom',icon:icon(X),run:()=>grid.setWidth(c,null)},
  {text:'Sembunyikan kolom',icon:icon(EyeOff),disabled:visibleColumns.length<2,run:()=>grid.toggleColumn(c)},
 ];
 const verb=remove?.verb??'Hapus';
 const show=(row:T,x:number,y:number,target:Element)=>{
  const group=picked.has(id(row))&&selected.length>1?selected:null,td=target.closest('td'),column=td&&!td.matches('.pf-select-cell,.pf-row-actions')?columnOf(td):undefined;
  const h=column?cellHandle(target):undefined,text=column&&td?cellText(td):'',mayEdit=editable?.(row)??true;
  setMenu({x,y,title:group?group.length+' baris terpilih':label(row),groups:[
   [!group&&open&&{text:mayEdit?'Edit semua isian…':'Lihat detail',icon:icon(mayEdit?Pencil:Eye),run:()=>open(row)},
    ...(group?bulk?.(group)??[]:actions?.(row)??[]).map(a=>({text:a.label,icon:a.icon,run:a.run}))],
   many&&block.flat().some(c=>c.td===td)?[{text:'Salin '+blockSize+' sel',icon:icon(Copy),run:copyBlock,hint:'Ctrl+C'},{text:'Isi ke bawah',icon:icon(ArrowDownToLine),disabled:block.length<2,run:fillDown,hint:'Ctrl+D'},{text:'Kosongkan '+blockSize+' sel',icon:icon(Eraser),run:clearBlock}]:[],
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
 const tools={explainAt,paste,copy,undoLast,redoLast,columnItems,columnOf,closeMenu,copyBlock,clearBlock,fillDown,step:range.step,clearRange:range.clear,many,setWidth:grid.setWidth,openReplace:()=>setDialog({kind:'replace'})};
 const live=useRef(tools);live.current=tools;
 useEffect(()=>{
  if(!table)return;
  const cellButton=(e:Event)=>{const b=e.target instanceof Element?e.target.closest('[data-cell]>button'):null;return b instanceof HTMLButtonElement?b:null;};
  const keys=(e:KeyboardEvent)=>{
   const button=cellButton(e),plain=e.target instanceof HTMLTableCellElement&&!e.target.matches('.pf-select-cell,.pf-row-actions')?e.target:null;if(!button&&!plain)return;
   const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase(),now=live.current;
   const stop=()=>{e.preventDefault();e.stopPropagation();};
   const arrow=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]} as Record<string,[number,number]>)[e.key];
   if(arrow&&!mod&&!e.altKey){stop();now.step(e.target,arrow[0],arrow[1],e.shiftKey);return;}
   if(e.key==='Tab'&&!mod){if(now.step(e.target,e.shiftKey?-1:1,0))stop();return;}
   if(e.key==='Escape'&&now.many){stop();now.clearRange();return;}
   if(mod&&key==='z'){stop();void (e.shiftKey?now.redoLast():now.undoLast());return;}
   if(mod&&key==='y'){stop();void now.redoLast();return;}
   if(mod&&key==='h'){stop();now.openReplace();return;}
   if(mod&&key==='d'){stop();now.fillDown();return;}
   if(mod&&key==='c'&&(now.many||plain)&&!window.getSelection()?.toString()){stop();now.copyBlock();return;}
   if((e.key==='Delete'||e.key==='Backspace')&&now.many){stop();now.clearBlock();return;}
   if(plain&&(e.key==='Enter'||e.key==='F2')){stop();now.explainAt(plain);return;}
   const h=button?cellHandle(button):undefined;if(!button||!h)return;
   if(mod&&key==='c'&&!window.getSelection()?.toString()){stop();void live.current.copy(cellText(button),'Isi sel disalin.');}
   else if(mod&&key==='x'&&!h.required){stop();void live.current.copy(cellText(button),'Isi sel disalin. Tekan Enter untuk mengosongkan sel.').then(()=>h.begin(''));}
   else if(e.key==='F2'){stop();h.begin();}
   else if((e.key==='Delete'||e.key==='Backspace')&&!h.required&&h.value!==''){stop();h.begin('');}
   else if(e.key.length===1&&e.key!==' '&&!mod&&!e.altKey){stop();h.begin(h.kind==='date'||h.options||(h.kind==='number'&&!/[\d-]/.test(e.key))?undefined:e.key);}
  };
  const onPaste=(e:ClipboardEvent)=>{const button=cellButton(e);if(!button)return;e.preventDefault();live.current.paste(button,e.clipboardData?.getData('text/plain')??'');};
  const saved=(e:Event)=>{const d=(e as CustomEvent<CellSaved>).detail;setRedo([]);setUndo(old=>[...old.slice(-19),[d]]);};
  const move=(e:Event)=>{const d=(e as CustomEvent<{dx:number;dy:number}>).detail;live.current.step(e.target,d.dx,d.dy);};
  // Tarik tepi kanan judul kolom untuk mengubah lebarnya; klik dua kali untuk mengembalikan.
  let resized=false;
  const edge=(e:MouseEvent)=>{const th=e.target instanceof Element?e.target.closest<HTMLElement>('thead th:not(.pf-select-cell):not(.pf-row-actions)'):null;return th&&th.getBoundingClientRect().right-e.clientX<7?th:null;};
  const hover=(e:PointerEvent)=>{if(e.target instanceof Element){const th=e.target.closest<HTMLElement>('thead th');if(th)th.style.cursor=edge(e)?'col-resize':'';}};
  const grab=(e:PointerEvent)=>{
   resized=false;const th=e.button===0&&e.pointerType!=='touch'?edge(e):null,column=th&&live.current.columnOf(th);if(!th||!column)return;
   e.preventDefault();resized=true;const start=e.clientX,width=th.getBoundingClientRect().width;let next=width;
   const drag=(m:PointerEvent)=>{next=Math.max(48,width+m.clientX-start);th.style.minWidth=th.style.width=next+'px';};
   const end=()=>{document.removeEventListener('pointermove',drag);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',end);th.style.minWidth=th.style.width='';if(Math.abs(next-width)>2)live.current.setWidth(column,next);};
   document.addEventListener('pointermove',drag);document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
  };
  const autoWidth=(e:MouseEvent)=>{const th=edge(e),column=th&&live.current.columnOf(th);if(column)live.current.setWidth(column,null);};
  const header=(e:MouseEvent)=>{
   if(resized&&e.type==='click'){resized=false;return;}
   const th=e.target instanceof Element?e.target.closest('thead th'):null;if(!th||e.target instanceof Element&&e.target.closest('input,button,a,label'))return;
   const column=live.current.columnOf(th);if(!column||th.matches('.pf-select-cell,.pf-row-actions'))return;
   e.preventDefault();setMenu({x:e.clientX,y:e.clientY,title:column.title,groups:[live.current.columnItems(column)]});
  };
  table.addEventListener('keydown',keys);table.addEventListener('paste',onPaste);table.addEventListener(CELL_SAVED,saved);table.addEventListener(CELL_MOVE,move);
  table.addEventListener('pointermove',hover);table.addEventListener('pointerdown',grab);table.addEventListener('dblclick',autoWidth);
  table.addEventListener('contextmenu',header);table.addEventListener('click',header);
  return()=>{table.removeEventListener('keydown',keys);table.removeEventListener('paste',onPaste);table.removeEventListener(CELL_SAVED,saved);table.removeEventListener(CELL_MOVE,move);table.removeEventListener('pointermove',hover);table.removeEventListener('pointerdown',grab);table.removeEventListener('dblclick',autoWidth);table.removeEventListener('contextmenu',header);table.removeEventListener('click',header);};
 },[table]);
 useEffect(()=>()=>{if(press.current)clearTimeout(press.current);},[]);
 const cancelPress=()=>{if(press.current)clearTimeout(press.current);press.current=null;};

 const rowProps=(row:T):HTMLAttributes<HTMLElement>&{'data-row-id':string}=>{
  const base=selectableRow('Buka '+label(row),()=>open?.(row),!!open),on=picked.has(id(row));
  return {...base,'data-row-id':id(row),hidden:!grid.shows(row)||undefined,'aria-selected':on||undefined,className:(base.className??'')+(on?' pf-row-picked':''),
   onClick:e=>{
    if(held.current){held.current=false;return;}
    if(e.target instanceof Element&&e.target.closest(CONTROL))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey)return; // Shift+klik memperluas blok sel; rentang baris lewat kotak centang.
    if(e.ctrlKey||e.metaKey||selected.length){toggle(row,e.shiftKey);return;}
    // Dengan mouse, satu klik hanya memilih posisi seperti spreadsheet. Di layar sentuh, ketukan sama dengan klik dua kali.
    if(window.matchMedia?.('(pointer: coarse)').matches&&e.target instanceof Element){if(openOnDouble)open?.(row);else editOrExplain(row,e.target);}
   },
   onDoubleClick:e=>{if(!(e.target instanceof Element&&e.target.closest(CONTROL))&&!e.ctrlKey&&!e.shiftKey){if(openOnDouble)open?.(row);else editOrExplain(row,e.target as Element);}},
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
  ['Edit',()=>[[{text:'Urungkan perubahan sel',icon:icon(Undo2),hint:'Ctrl+Z',disabled:!undo.length||undoing,run:()=>void undoLast()},{text:'Ulangi perubahan sel',icon:icon(Redo2),hint:'Ctrl+Y',disabled:!redo.length||undoing,run:()=>void redoLast()}],
   [{text:'Cari dan ganti…',icon:icon(Replace),hint:'Ctrl+H',disabled:!shown.length,run:()=>setDialog({kind:'replace'})},{text:'Isi ke bawah',icon:icon(ArrowDownToLine),hint:'Ctrl+D',disabled:block.length<2,run:fillDown}],
   [{text:'Salin '+scope,icon:icon(Copy),disabled:!shown.length,run:()=>void copyRows(selected.length?selected:shown,true)},{text:'Pilih semua baris',checked:all,disabled:!shown.length,run:selectAll}],
   [remove&&{text:verb+' baris terpilih',icon:icon(Trash2),danger:true,disabled:!selected.length,run:()=>setRemoving(selected)}]]],
  ...(create?[['Sisipkan',()=>[[{text:'Tambah baris baru',icon:icon(Plus),run:create},duplicate&&{text:'Duplikat baris terpilih',icon:icon(CopyPlus),disabled:selected.length!==1,run:()=>duplicate(selected[0])}]]] as [string,()=>MenuState['groups']]]:[]),
  ['Lihat',()=>[phone&&hasCards.current?[{text:'Tampilkan sebagai tabel',checked:asTable,run:()=>setAsTable(!asTable)}]:[],[{text:'Baris rapat',checked:grid.prefs.compact,run:()=>grid.updatePrefs({compact:!grid.prefs.compact})},{text:'Bekukan kolom pertama',checked:grid.prefs.freeze,run:()=>grid.updatePrefs({freeze:!grid.prefs.freeze})}],
   columns.map(c=>({text:'Kolom '+c.title,checked:!grid.isHidden(c),disabled:!grid.isHidden(c)&&visibleColumns.length<2,run:()=>grid.toggleColumn(c)}))]],
  ['Data',()=>[paged?[]:visibleColumns.map(c=>({text:'Urutkan & filter '+c.title,icon:icon(Filter),run:()=>{const r=table?.getBoundingClientRect();setMenu({x:r?.left??8,y:Math.max(8,r?.top??8),title:c.title,groups:[columnItems(c)]});}})),
   paged?visibleColumns.map(c=>({text:'Hitung '+c.title,icon:icon(Sigma),run:()=>setDialog({kind:'stats',column:c})})):[{text:'Hapus urutan dan filter',icon:icon(X),disabled:!grid.active,run:grid.reset}]]],
  ['Unduh',()=>[[{text:'Excel (.xlsx), '+scope,icon:icon(Download),disabled:!shown.length,run:()=>void downloadExcel()},{text:'CSV, '+scope,icon:icon(Download),disabled:!shown.length,run:downloadCsv}]]],
 ];
 const chip=(key:string,text:string,action:string,run:()=>void)=><button key={key} type="button" aria-label={action} title={action} onClick={run} className="inline-flex max-w-[16rem] items-center gap-1 rounded-full border border-line px-2.5 min-h-[32px] text-xs"><span className="truncate">{text}</span><X size={13} className="shrink-0"/></button>;
 const hiddenCount=columns.length-visibleColumns.length;
 // Di HP cukup satu tombol; pencarian mendapat tempat paling lebar.
 const compactBar=phone&&withCards&&!asTable;
 const openBars=(at:DOMRect)=>setMenu({x:at.right-288,y:at.bottom+4,title:'Menu tabel',groups:[bars.map(([text,groups])=>({text,run:()=>setMenu({x:at.right-288,y:at.bottom+4,title:text,groups:groups()})}))]});
 const bar=<div ref={grid.barRef} className="pf-grid-bar sticky left-0 top-0 max-w-full border-b border-line px-2 py-1 text-sm no-print">
  <style>{grid.css}</style>
  <div role="toolbar" aria-label={'Menu tabel '+name} className="flex items-center gap-x-1 overflow-x-auto">
  {!compactBar&&bars.map(([text,groups])=><button key={text} type="button" aria-haspopup="menu" className="shrink-0 rounded-input px-2.5 min-h-[44px] sm:min-h-[32px] hover:bg-forest-surface" onClick={e=>{const r=e.currentTarget.getBoundingClientRect();setMenu({x:r.left,y:r.bottom+2,title:text,groups:groups()});}}>{text}</button>)}
  <span className="ml-auto"/>
  {compactBar&&<button type="button" aria-haspopup="menu" aria-label={'Menu tabel '+name+': edit, urutkan, unduh'} className="order-last inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-input border border-line text-ink-secondary" onClick={e=>openBars(e.currentTarget.getBoundingClientRect())}><SlidersHorizontal size={18}/></button>}
  {(date||period)&&<span className="order-first shrink-0 sm:order-none"><DateMenu name={name} value={period?.value??ownPeriod} onChange={period?.onChange??setOwnPeriod} future={future}/></span>}
  {!paged&&<label className={'inline-flex items-center gap-1.5 rounded-input border border-line px-2 min-h-[36px] sm:min-h-[32px] '+(compactBar?'min-w-0 flex-1':'shrink-0')}><Search size={14} className="shrink-0 text-ink-muted"/><input type="search" aria-label={'Cari di tabel '+name} placeholder={compactBar?'Cari':'Cari di tabel'} className={(compactBar?'w-full':'w-32')+' min-w-0 bg-transparent text-sm outline-none'} value={grid.query} onChange={e=>grid.setQuery(e.target.value)}/></label>}
  </div>
  {(grid.active||hiddenCount>0||dated)&&<div className="flex w-full flex-wrap items-center gap-1.5 py-1">
   {(grid.active||dated)&&<span role="status" className="text-xs text-ink-secondary">{shown.length} dari {allRows.length} baris</span>}
   {grid.sort&&chip('sort','Urut: '+(columns[grid.sort.column]?.title??'')+(grid.sort.direction===1?' ↑':' ↓'),'Hapus urutan',()=>grid.setSort(null))}
   {[...grid.filters].map(([i,v])=>chip('f'+i,(columns[i]?.title??'')+': '+(v.size===1?[...v][0]||'(kosong)':v.size+' nilai'),'Hapus filter '+(columns[i]?.title??''),()=>grid.setFilter(i,null)))}
   {hiddenCount>0&&chip('hidden',hiddenCount+' kolom disembunyikan','Tampilkan semua kolom',()=>grid.updatePrefs({hidden:[]}))}
  </div>}
 </div>;

 const items=(list:T[]):RemoveItem[]=>(remove?.order?list.slice().sort(remove.order):list).map(r=>({id:id(r),label:label(r),blocked:remove!.blocked?.(r),confirm:remove!.confirm?.(r),run:reason=>remove!.run(r,reason)}));
 const columnTexts=(c:GridColumn,list:T[])=>{const t=grid.read();return list.map(r=>t.get(id(r))?.[c.index]??'');};
 const values=useMemo(()=>dialog?.kind==='filter'?[...new Set(rows.map(r=>grid.read().get(id(r))?.[dialog.column.index]??''))].sort((a,b)=>a.localeCompare(b,'id',{numeric:true})):[],[dialog]); // eslint-disable-line react-hooks/exhaustive-deps -- daftar nilai dibekukan saat dialog dibuka
 const blockStats=many?columnStats(block.flat().map(c=>cellText(c.td))).numeric:null,amount=(n:number)=>(blockStats?.money?'Rp ':'')+n.toLocaleString('id-ID',{maximumFractionDigits:2});
 const blockText=blockSize+' sel'+(blockStats?' · Total '+amount(blockStats.sum)+' · Rata-rata '+amount(blockStats.average):'');
 const overlay=<>
  {menu&&<FloatingMenu menu={menu} onClose={closeMenu}/>}
  {many&&!selected.length&&createPortal(<div role="toolbar" aria-label="Aksi blok sel" className="fixed z-40 left-1/2 -translate-x-1/2 bottom-24 lg:bottom-6 flex max-w-[calc(100vw-16px)] items-center gap-1 rounded-full border border-line-strong bg-surface px-2 py-1.5 shadow-xl text-sm no-print">
   <span role="status" className="px-2 whitespace-nowrap">{blockText}</span>
   <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] hover:bg-canvas" onClick={copyBlock}><Copy size={16}/>Salin</button>
   <button type="button" aria-label="Tutup blok sel" className="inline-flex items-center justify-center rounded-full min-h-[40px] min-w-[40px] hover:bg-canvas" onClick={range.clear}><X size={16}/></button>
  </div>,document.body)}
  {selected.length>0&&createPortal(<div role="toolbar" aria-label="Aksi baris terpilih" className="fixed z-40 left-1/2 -translate-x-1/2 bottom-24 lg:bottom-6 flex max-w-[calc(100vw-16px)] items-center gap-1 rounded-full border border-line-strong bg-surface px-2 py-1.5 shadow-xl text-sm no-print">
   <span role="status" className="px-2 font-semibold whitespace-nowrap">{selected.length} dipilih</span>
   <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] hover:bg-canvas" onClick={()=>void copyRows(selected)}><Copy size={16}/>Salin</button>
   {bulk?.(selected).map(a=><button key={a.label} type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] font-semibold hover:bg-canvas" onClick={a.run}>{a.icon}{a.label}</button>)}
   {remove&&<button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[40px] font-semibold text-status-danger hover:bg-canvas" onClick={()=>setRemoving(selected)}><Trash2 size={16}/>{verb}</button>}
   <button type="button" aria-label="Batalkan pilihan" className="inline-flex items-center justify-center rounded-full min-h-[40px] min-w-[40px] hover:bg-canvas" onClick={clear}><X size={16}/></button>
  </div>,document.body)}
  {removing&&remove&&<RemoveDialog items={items(removing)} verb={verb} note={remove.note} askReason={remove.askReason} onClose={()=>setRemoving(null)} onDone={message=>{notify(message);clear();}}/>}
  {dialog?.kind==='replace'&&<ReplaceDialog columns={visibleColumns} onClose={()=>setDialog(null)} onApply={replaceAll}/>}
  {dialog?.kind==='filter'&&<ColumnFilterDialog title={dialog.column.title} values={values} allowed={grid.filters.get(dialog.column.index)} onClose={()=>setDialog(null)} onApply={v=>{grid.setFilter(dialog.column.index,v);setDialog(null);}}/>}
  {dialog?.kind==='stats'&&<ColumnStatsDialog title={dialog.column.title} texts={columnTexts(dialog.column,selected.length?selected:shown)} scope={'Dari '+scope+'.'} onClose={()=>setDialog(null)}/>}
  {dialog?.kind==='history'&&<RowHistoryDialog title={dialog.label} entityId={dialog.id} onClose={()=>setDialog(null)}/>}
  {dialog?.kind==='changes'&&<CellChangesDialog title={dialog.title} note={dialog.note} changes={dialog.changes} onClose={()=>setDialog(null)} onDone={saved=>{if(!saved.length)return;notify(saved.length+' sel disimpan.');setRedo([]);setUndo(old=>[...old.slice(-19),saved.map(({handle,from,to})=>({handle,from,to}))]);}}/>}
 </>;
 /** Di HP, baris tampil sebagai kartu supaya nama, total, dan status terbaca tanpa menggeser. Dipasang tepat setelah bar. */
 const cards=(render:(row:T)=>{title:ReactNode;detail?:ReactNode;amount?:ReactNode;badges?:ReactNode;action?:ReactNode})=>{
  hasCards.current=true;if(!phone||asTable)return null;
  return <ul aria-label={'Kartu '+name} className="pf-cards sticky left-0 divide-y divide-line">{shown.slice(0,limit).map(row=>{const c=render(row),text=<><span className="flex items-start justify-between gap-2"><span className="font-semibold text-ink [overflow-wrap:anywhere]">{c.title}</span>{c.amount&&<span className="shrink-0 font-semibold tabular-nums text-ink">{c.amount}</span>}</span>{c.detail&&<span className="mt-0.5 block text-xs text-ink-secondary [overflow-wrap:anywhere]">{c.detail}</span>}</>;
   return <li key={id(row)} className={'flex items-start gap-1 px-1 py-2 '+(picked.has(id(row))?'bg-forest-surface':'')}>{checkbox(row)}<div className="min-w-0 flex-1 py-1">{open?<button type="button" className="block w-full text-left" aria-label={'Buka '+label(row)} onClick={()=>open(row)}>{text}</button>:text}{(c.badges||c.action)&&<div className={'mt-1.5 flex flex-wrap items-center gap-1.5 '+(c.detail&&c.action?'-mr-10':'')}>{c.badges}{c.action&&<div className="ml-auto">{c.action}</div>}</div>}</div>{menuButton(row)}</li>;})}
   {shown.length>limit&&<li><button type="button" className="min-h-[48px] w-full text-sm font-medium text-forest" onClick={()=>setLimit(limit+CARD_PAGE*2)}>Tampilkan lebih banyak ({shown.length-limit} lagi)</button></li>}
   {!shown.length&&<li className="p-4 text-sm text-ink-secondary">{allRows.length?'Tidak ada yang cocok dengan pilihan tanggal, pencarian, atau filter.':'Belum ada data.'}</li>}</ul>;
 };
 return {cards,head,cell,checkbox,menuHead,menuCell,menuButton,rowProps,overlay,bar,view:grid.view,dated:rows,query:grid.query,selected};
}
