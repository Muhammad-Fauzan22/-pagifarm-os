/** "30000" menjadi "30.000". Teks yang bukan bilangan bulat ditampilkan apa adanya. */
export const groupInteger=(raw:string)=>/^-?\d+$/.test(raw)?raw.replace(/\B(?=(\d{3})+(?!\d))/g,'.'):raw;
/** Angka polos dari ketikan atau tempelan. Desimal di belakang seperti "30.000,00" hanya dibuang pada tempelan,
 * karena "30.00" juga muncul sesaat ketika satu angka dari "30.000" dihapus. */
export function cleanInteger(text:string,pasted=false,negative=false):string{
 const body=pasted?text.trim().replace(/[.,]\d{1,2}$/,''):text;
 const digits=body.replace(/\D/g,'').replace(/^0+(?=\d)/,'');
 return (negative&&/^\s*[-\u2212]/.test(text)?'-':'')+digits;
}
/** Langkah pecahan (0.001, any) tetap memakai input angka biasa. */
export const isIntegerField=(type?:string,step?:string|number)=>type==='number'&&(step===undefined||Number.isInteger(Number(step)));
