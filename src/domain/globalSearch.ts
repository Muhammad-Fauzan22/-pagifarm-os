export interface SearchEntry {id:string;kind:string;title:string;detail?:string;/** Teks lain yang ikut dicari, misalnya nomor HP. */words?:string;to:string}
export interface SearchGroup {kind:string;items:SearchEntry[];more:number}
const plain=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const digits=(s:string)=>s.replace(/\D/g,'').replace(/^(62|0)/,'');

/** Salah ketik ringan: satu huruf kurang, lebih, tertukar, atau berbeda. Hanya untuk kata tanpa angka supaya kode dan nomor tetap persis. */
function near(word:string,other:string){
 if(word===other)return true;
 if(word.length<4||/\d/.test(word)||Math.abs(word.length-other.length)>1)return false;
 let i=0;while(i<word.length&&word[i]===other[i])i++;
 const a=word.slice(i),b=other.slice(i);
 return a.slice(1)===b||a===b.slice(1)||a.slice(1)===b.slice(1)||(a[0]===b[1]&&a[1]===b[0]&&a.slice(2)===b.slice(2));
}
/** Cari persis dulu. Bila tidak ada satu pun, coba lagi dengan toleransi salah ketik. */
export function searchEntries(entries:SearchEntry[],query:string,perKind=5):SearchGroup[]{
 const exact=match(entries,query,perKind,false);
 return exact.length?exact:match(entries,query,perKind,true);
}
/** Semua kata harus ada. Judul yang cocok di awal didahulukan; urutan kelompok mengikuti hasil terbaiknya. */
function match(entries:SearchEntry[],query:string,perKind:number,loose:boolean):SearchGroup[]{
 const q=plain(query);if(!q)return [];
 const words=q.split(' '),phone=/^[+\d][\d\s-]{4,}$/.test(q)?digits(q):'',groups=new Map<string,{best:number;hits:{e:SearchEntry;score:number}[]}>();
 for(const e of entries){
  const title=plain(e.title),all=title+' '+plain(e.kind+' '+(e.detail??'')+' '+(e.words??''));
  const parts=loose?all.split(/[^\p{L}\p{N}]+/u):[];
  if(!words.every(w=>all.includes(w)||parts.some(p=>near(w,p)))&&!(phone&&digits(e.words??'').includes(phone)))continue;
  const score=title===q?0:title.startsWith(q)?1:title.split(/[^\p{L}\p{N}]+/u).some(w=>w.startsWith(words[0]))?2:title.includes(q)?3:4;
  const g=groups.get(e.kind)??{best:9,hits:[]};g.best=Math.min(g.best,score);g.hits.push({e,score});groups.set(e.kind,g);
 }
 return [...groups].map(([kind,g],i)=>({kind,g,i})).sort((a,b)=>a.g.best-b.g.best||a.i-b.i).map(({kind,g})=>{
  const sorted=g.hits.map((h,i)=>({...h,i})).sort((a,b)=>a.score-b.score||a.i-b.i).map(h=>h.e);
  return {kind,items:sorted.slice(0,perKind),more:Math.max(0,sorted.length-perKind)};
 });
}
