export interface Question {text:string;yes:string;danger:boolean;answer:(ok:boolean)=>void}
let show:((q:Question)=>void)|undefined;
/** Pertanyaan ya atau tidak dengan tampilan aplikasi. Bila wadahnya belum terpasang, kotak bawaan browser tetap menjaga. */
export const askConfirm=(text:string,yes='Lanjutkan',danger=false):Promise<boolean>=>show?new Promise(answer=>show!({text,yes,danger,answer})):Promise.resolve(window.confirm(text));
export const hostConfirm=(open:(q:Question)=>void)=>{show=open;return ()=>{if(show===open)show=undefined;};};
