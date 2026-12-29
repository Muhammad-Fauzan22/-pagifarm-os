import { useLocation, Link } from 'react-router-dom';
import { PanelsTopLeft } from 'lucide-react';
import { panels } from '@/domain/workspace';
import { sections } from '@/domain/workPreferences';

export function WorkNav({close}:{close?:()=>void}){
 const route=useLocation(),p=new URLSearchParams(route.search)
 const active=route.pathname==='/catatan'&&p.get('bagian')==='ruang'
 return <details className={'border-t border-line pt-1 '+(active?'bg-forest-surface':'')}>
  <summary className="cursor-pointer rounded-input px-2 py-3 text-sm font-semibold text-forest"><PanelsTopLeft size={15} className="mx-1 inline"/> Ruang kerja</summary>
  <div className="ml-3 border-l border-line pl-1">
  {sections.map((s,i)=><Link key={s} to={'/catatan?bagian=ruang&menu='+s} onClick={close}

   className="block rounded-input px-3 py-2.5 text-sm text-ink-secondary hover:bg-canvas aria-[current=page]:bg-forest-surface">{panels[i]}</Link>)}
  </div></details>
}
