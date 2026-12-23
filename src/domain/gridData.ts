/** Fungsi murni untuk tabel: membaca angka/tanggal format Indonesia, mengurutkan, menempel, menghitung. */
export type CellKind='text'|'number'|'date';
export type CellOption={value:string;label:string};
const MONTHS:Record<string,number>={jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,agt:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
const isBlank=(s:string)=>/^[\s—–-]*$/.test(s);
const iso=(y:number,m:number,d:number)=>{const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):null;};

/** "Rp 1.250.000", "12,5", "6.5", "-3". Titik diikuti tepat tiga angka dibaca sebagai pemisah ribuan. */
export function parsePlainNumber(text:string):number|null{
 const s=text.replace(/\u2212/g,'-').replace(/\s+/g,'').replace(/^(-?)Rp\.?(-?)/i,'$1$2');
 if(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))return Number(s.replace(/\./g,'').replace(',','.'));
 if(/^-?\d+([.,]\d+)?$/.test(s))return Number(s.replace(',','.'));
 return null;
}
/** Seperti parsePlainNumber, tetapi menerima satuan pendek di belakang angka: "12,5 kg", "80%". */
export function parseNumber(text:string):number|null{
 const m=text.trim().match(/^((?:-\s*)?(?:Rp\.?\s*)?-?\d[\d.,]*)\s*(%|[a-zA-Z²³°/ ]{0,16})$/);
 return m?parsePlainNumber(m[1]):null;
}
export function parseDate(text:string):string|null{
 const s=text.trim();
 let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return iso(+m[1],+m[2],+m[3]);
 m=s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);if(m)return iso(+m[3],+m[2],+m[1]);
 m=s.match(/^(\d{1,2})\s+([a-zA-Z]{3})[a-zA-Z]*\.?\s+(\d{4})/);const month=m&&MONTHS[m[2].toLowerCase()];
 return m&&month?iso(+m[3],month,+m[1]):null;
}
/** Urutan naik; sel kosong selalu di bawah pada kedua arah. */
export function compareCells(a:string,b:string,direction:1|-1=1):number{
 const ea=isBlank(a),eb=isBlank(b);if(ea||eb)return ea&&eb?0:ea?1:-1;
 const da=parseDate(a),dbb=parseDate(b);if(da&&dbb)return da.localeCompare(dbb)*direction;
 const na=parseNumber(a),nb=parseNumber(b);if(na!==null&&nb!==null)return (na-nb)*direction;
 return a.localeCompare(b,'id',{numeric:true,sensitivity:'base'})*direction;
}
export function columnStats(texts:string[]){
 const filled=texts.filter(t=>!isBlank(t)),numbers=filled.map(t=>parseDate(t)?null:parseNumber(t)).filter((n):n is number=>n!==null);
 const sum=numbers.reduce((n,x)=>n+x,0);
 return {rows:texts.length,filled:filled.length,unique:new Set(filled).size,
  numeric:numbers.length>0&&numbers.length===filled.length?{sum,average:sum/numbers.length,min:numbers.reduce((a,b)=>Math.min(a,b)),max:numbers.reduce((a,b)=>Math.max(a,b)),money:filled.every(t=>/Rp/i.test(t))}:null};
}
const quote=(s:string)=>/[\t\r\n"]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
export const toTsv=(rows:string[][])=>rows.map(r=>r.map(quote).join('\t')).join('\n');
/** Isi papan klip dari Excel atau Google Sheets. */
export function parseTsv(text:string):string[][]{
 const rows:string[][]=[[]];let cell='',quoted=false;
 const s=text.replace(/\r\n?/g,'\n').replace(/\n$/,'');
 for(let i=0;i<s.length;i++){const c=s[i];
  if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
  else if(c==='"'&&cell==='')quoted=true;
  else if(c==='\t'){rows[rows.length-1].push(cell);cell='';}
  else if(c==='\n'){rows[rows.length-1].push(cell);cell='';rows.push([]);}
  else cell+=c;
 }
 rows[rows.length-1].push(cell);return rows;
}
/** Menyesuaikan teks tempelan dengan jenis sel. Tidak menebak bila formatnya tidak dikenali. */
export function normalizeCell(kind:CellKind,options:CellOption[]|undefined,raw:string):{value:string}|{error:string}{
 const text=raw.trim();if(!text)return {value:''};
 if(options){const hit=options.find(o=>o.value===text)??options.find(o=>o.label.trim().toLowerCase()===text.toLowerCase());return hit?{value:hit.value}:{error:'Pilihan tidak tersedia.'};}
 if(kind==='number'){const n=parseNumber(text);return n===null?{error:'Bukan angka.'}:{value:String(n)};}
 if(kind==='date'){const d=parseDate(text);return d?{value:d}:{error:'Tanggal tidak dikenali.'};}
 return {value:text};
}
