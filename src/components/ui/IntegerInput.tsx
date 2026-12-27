import React,{useImperativeHandle,useLayoutEffect,useRef} from 'react';
import {cleanInteger,groupInteger} from '@/domain/integerText';

type Props=React.InputHTMLAttributes<HTMLInputElement>;
/** Bilangan bulat dengan pemisah ribuan. Input angka bawaan browser membaca 30.000 sebagai 30.
 * Tanda minus tidak dibuang diam-diam: nilainya tetap negatif lalu ditolak dengan pesan bila di bawah batas.
 * onChange tetap menerima e.target.value berisi angka polos, misalnya "30000". */
export const IntegerInput=React.forwardRef<HTMLInputElement,Props>(({value,min,max,onChange,type:_type,step:_step,...props},ref)=>{
 const field=useRef<HTMLInputElement>(null),right=useRef<number|null>(null);
 useImperativeHandle(ref,()=>field.current as HTMLInputElement,[]);
 const raw=String(value??''),shown=groupInteger(raw),negative=min===undefined||Number(min)<0;
 useLayoutEffect(()=>{
  const el=field.current;if(!el)return;
  if(right.current!==null&&document.activeElement===el){
   let at=el.value.length;for(let n=right.current;at>0&&n>0;at--)if(/\d/.test(el.value[at-1]))n--;
   el.setSelectionRange(at,at);
  }
  right.current=null;
  const n=Number(raw);
  el.setCustomValidity(!raw?'':!Number.isSafeInteger(n)?'Isi dengan bilangan bulat.':min!==undefined&&min!==''&&n<Number(min)?'Nilai paling kecil '+groupInteger(String(min))+'.':max!==undefined&&max!==''&&n>Number(max)?'Nilai paling besar '+groupInteger(String(max))+'.':'');
 });
 return <input {...props} ref={field} type="text" inputMode={negative?'text':'numeric'} autoComplete={props.autoComplete??'off'} value={shown} onChange={e=>{
  const el=e.target,caret=el.selectionStart??el.value.length;
  right.current=el.value.slice(caret).replace(/\D/g,'').length;
  el.value=cleanInteger(el.value,(e.nativeEvent as InputEvent).inputType!=='insertText'&&!(e.nativeEvent as InputEvent).inputType?.startsWith('delete'),true);
  onChange?.(e);
 }}/>;
});
IntegerInput.displayName='IntegerInput';
