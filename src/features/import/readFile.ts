import Papa from 'papaparse';
import {unzipSync,strFromU8} from 'fflate';
import {formats,type Kind} from '@/domain/importBatch';
export function readTable(bytes:Uint8Array,xlsx:boolean,kind:Kind){
 if(bytes.length>2000000)throw Error('Maksimal 2 MB.');
 let rows:string[][];
 if(xlsx){
 let size=0;
 const files=unzipSync(bytes,{filter:e=>{
 if(!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(e.name))return false;
 size+=e.originalSize;if(!e.originalSize||size>4000000)throw Error('Lembar Excel terlalu besar.');return true;
 }});
 const sheets=Object.keys(files).filter(k=>k.includes('worksheets/'));
 if(sheets.length!==1)throw Error('Simpan satu lembar per berkas XLSX.');
 function xml(key:string){const s=strFromU8(files[key]);if(/<!DOCTYPE/i.test(s))throw Error('XML tidak didukung.');const doc=new DOMParser().parseFromString(s,'application/xml');if(doc.querySelector('parsererror'))throw Error('Berkas rusak.');return doc;}
 const strings=files['xl/sharedStrings.xml']?Array.from(xml('xl/sharedStrings.xml').querySelectorAll('si'),v=>v.textContent??''):[];
 rows=Array.from(xml(sheets[0]).querySelectorAll('sheetData row'),r=>{
 const out:string[]=[];
 for(const cell of r.querySelectorAll('c')){
 if(cell.querySelector('f')||cell.getAttribute('t')==='e')throw Error('Gunakan nilai saja, tanpa rumus atau galat Excel.');
 const ref=cell.getAttribute('r')||'';if(!/^[A-Z]\d+$/.test(ref))throw Error('Kolom di luar templat.');
 const v=cell.querySelector('v')?.textContent??'',t=cell.getAttribute('t');
 out[ref.charCodeAt(0)-65]=t==='s'?strings[Number(v)]??'':t==='inlineStr'?cell.querySelector('is')?.textContent??'':v;
 }
 return Array.from(out,s=>s??'');
 });
 }else{
 const parsed=Papa.parse<string[]>(new TextDecoder('utf-8',{fatal:true}).decode(bytes),{skipEmptyLines:'greedy',delimitersToGuess:[',',';','\t']});
 if(parsed.errors.length)throw Error('Periksa pemisah dan tanda kutip CSV.');rows=parsed.data;
 }
 rows=rows.filter(r=>r.some(v=>v.trim()));
 if(rows.length<2||rows.length>101)throw Error('Gunakan 1–100 baris data per berkas.');
 const header=rows.shift()!.map(v=>v.trim().toLowerCase().replace(/\s+/g,'_')),keys=formats[kind].headers;
 if(header.length!==keys.length||keys.some(k=>!header.includes(k)))throw Error('Kolom yang diperlukan: '+keys.join(', '));
 if(rows.some(r=>r.length>header.length))throw Error('Terdapat kolom tambahan di luar judul.');
 return rows.map(r=>keys.map(k=>r[header.indexOf(k)]??''));
}
