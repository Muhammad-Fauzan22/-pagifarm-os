type Field=HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement;
const id=(v:string)=>{const n=Number(v);return v.trim()&&Number.isFinite(n)?n.toLocaleString('id-ID',{maximumFractionDigits:6}):v;};
const day=(v:string)=>/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4):v;
/** Alasan sebuah isian ditolak, dalam Bahasa Indonesia. Pesan bawaan browser mengikuti bahasa perangkat. */
export function fieldMessage(el:Field):string{
 const v=el.validity,type=el instanceof HTMLInputElement?el.type:'',dated=type.startsWith('date')||type==='time'||type==='month',bound=(raw:string)=>dated?day(raw):id(raw);
 if(v.valid)return '';
 if(v.badInput)return dated?'Tanggal atau jamnya belum lengkap.':'Isi dengan angka.';
 if(v.valueMissing)return el instanceof HTMLSelectElement?'Pilih salah satu dulu.':type==='checkbox'?'Centang dulu kotak ini.':'Wajib diisi.';
 if(v.customError)return el.validationMessage;
 const limits=el as HTMLInputElement;
 if(v.rangeUnderflow)return (dated?'Paling awal ':'Nilai paling kecil ')+bound(limits.min)+'.';
 if(v.rangeOverflow)return (dated?'Paling akhir ':'Nilai paling besar ')+bound(limits.max)+'.';
 if(v.tooShort)return 'Tulis paling sedikit '+limits.minLength+' huruf.';
 if(v.tooLong)return 'Paling banyak '+limits.maxLength+' huruf.';
 if(v.stepMismatch){const digits=(limits.step.split('.')[1]??'').length;return digits?'Paling banyak '+digits+' angka di belakang koma.':'Gunakan bilangan bulat.';}
 if(v.typeMismatch)return type==='email'?'Tulis alamat email yang lengkap.':'Tulis tautan yang lengkap, diawali https://.';
 return limits.title||'Isian ini belum sesuai.';
}
const firstRejected=(form:HTMLFormElement)=>(Array.from(form.elements) as Field[]).find(e=>'validity' in e&&e.tagName!=='FIELDSET'&&e.willValidate&&!e.validity.valid);
/** Balon bawaan browser diganti pesan di bawah isian, jadi fokusnya juga dipindah sendiri ke isian pertama yang ditolak. */
export function takeInvalid(el:Field):string{
 const message=fieldMessage(el);
 if(!el.form||firstRejected(el.form)===el)requestAnimationFrame(()=>{if(el.isConnected){el.focus({preventScroll:true});el.scrollIntoView?.({block:'center'});}});
 return message;
}
/** Isian yang tidak memakai komponen bersama tetap memakai balon browser, tetapi tulisannya diterjemahkan. */
export function translateNativeMessages(root:Document):()=>void{
 const ours=new WeakSet<Field>();
 const invalid=(e:Event)=>{const el=e.target as Field;if(el.dataset?.pfField!==undefined||!('validity' in el)||el.validity.customError)return;el.setCustomValidity(fieldMessage(el));ours.add(el);};
 const clear=(e:Event)=>{const el=e.target as Field;if(ours.has(el)){ours.delete(el);el.setCustomValidity('');}};
 // Pesan buatan harus dilepas sebelum pemeriksaan berikutnya, juga bila nilainya berubah tanpa diketik.
 const recheck=(e:Event)=>{const form=(e.target as HTMLElement).closest?.('form');if(form)for(const el of Array.from(form.elements) as Field[])if(ours.has(el)){ours.delete(el);el.setCustomValidity('');}};
 root.addEventListener('invalid',invalid,true);root.addEventListener('input',clear,true);root.addEventListener('change',clear,true);root.addEventListener('click',recheck,true);root.addEventListener('keydown',recheck,true);
 return ()=>{root.removeEventListener('invalid',invalid,true);root.removeEventListener('input',clear,true);root.removeEventListener('change',clear,true);root.removeEventListener('click',recheck,true);root.removeEventListener('keydown',recheck,true);};
}
