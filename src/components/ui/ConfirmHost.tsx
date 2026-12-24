import {useEffect,useState} from 'react';
import {Button,Modal} from './index';
import {hostConfirm,type Question} from './confirm';

export function ConfirmHost(){
 const [q,setQ]=useState<Question|null>(null);
 useEffect(()=>hostConfirm(next=>setQ(old=>{old?.answer(false);return next;})),[]);
 if(!q)return null;
 const done=(ok:boolean)=>{q.answer(ok);setQ(null);};
 return <Modal open title="Konfirmasi" maxWidth="sm" onClose={()=>done(false)}><p className="text-sm text-ink whitespace-pre-line">{q.text}</p>
  <div className="mt-4 flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={()=>done(false)}>Batal</Button><Button variant={q.danger?'danger':'primary'} onClick={()=>done(true)}>{q.yes}</Button></div></Modal>;
}
