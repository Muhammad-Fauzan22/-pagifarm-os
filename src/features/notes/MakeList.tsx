import { useState } from 'react';
import { agendaDraft } from '@/domain/workPreferences';
import { BODY_LIMIT } from '@/domain/noteCard';
import type { Entry } from '@/domain/workspace';
import { Button } from '@/components/ui';
import type {Seed} from './WorkForm';

export function MakeList({rows,create}:{rows:Entry[];create:(seed:Seed,after:()=>void)=>void}){
 const [selected,select]=useState<string[]>([]);
 const picked=rows.filter(r=>selected.includes(r.key));
 const body=agendaDraft(picked);
 return <details className="rounded-input border border-line px-3">
 <summary className="cursor-pointer py-3 font-medium text-forest">Buat daftar dari beberapa pekerjaan</summary>
 <p className="text-xs text-ink-secondary">Hanya judul dan tenggat yang disalin ke draf pribadi. Periksa sebelum berbagi. Centang di salinan tidak mengubah pekerjaan asli.</p>
 <div className="my-2 flex flex-wrap items-center gap-2">
 <Button size="sm" variant="outline" onClick={()=>select(rows.slice(0,20).map(x=>x.key))}>{rows.length>20?'Pilih 20 teratas':'Pilih semua'}</Button>
 <Button size="sm" variant="ghost" onClick={()=>select([])}>Kosongkan pilihan</Button>
 </div>
 <div className="max-h-60 overflow-auto">{rows.map(e=>
  <label key={e.key} className="flex min-h-11 items-center gap-2 border-b border-line py-1">
   <input type="checkbox" className="h-4 w-4 shrink-0" checked={selected.includes(e.key)} disabled={picked.length>=20&&!selected.includes(e.key)} onChange={evt=>select(evt.target.checked?[...selected,e.key]:selected.filter(k=>k!==e.key))}/>
   <span className="min-w-0 [overflow-wrap:anywhere]">{e.title}<span className="block text-xs text-ink-secondary">{e.kind} · {e.scope} · {e.due||'Tanpa tenggat'}</span></span>
  </label>)}</div>
 {body.length>BODY_LIMIT&&<p role="alert">Pilih lebih sedikit pekerjaan agar judul muat.</p>}
 <div className="my-3"><Button size="sm" disabled={!picked.length||body.length>BODY_LIMIT} onClick={()=>create({title:'Daftar tindak lanjut',body,due:''},()=>select([]))}>Tinjau daftar ({picked.length})</Button></div>
 </details>
}
