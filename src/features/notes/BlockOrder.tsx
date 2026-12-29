import { useState } from 'react';
import { Button } from '@/components/ui';
import { moveBlock } from '@/domain/workPreferences';
export function BlockOrder({text,change}:{text:string;change:(text:string)=>void}){
 const [at,setAt]=useState(0)
 const lines=text.split('\n')
 if(lines.length<2)return null
 const index=Math.min(at,lines.length-1)
 function move(step:-1|1){change(moveBlock(text,index,step));setAt(index+step)}
 return <div className="my-2 space-y-2 border-t border-line pt-2">
 <label className="block">Atur urutan blok
 <select aria-label="Pilih blok" className="block min-h-11 w-full min-w-0 max-w-full rounded-input border border-line bg-surface px-2" value={index} onChange={e=>setAt(Number(e.target.value))}>
 {lines.map((line,i)=><option key={i} value={i}>{i+1}. {line.slice(0,64)||'Baris kosong'}</option>)}
 </select></label>
 <div className="flex flex-wrap gap-2">
 <Button size="sm" variant="outline" disabled={!index} onClick={()=>move(-1)}>Naikkan</Button>
 <Button size="sm" variant="outline" disabled={index===lines.length-1} onClick={()=>move(1)}>Turunkan</Button>
 </div></div>
}
