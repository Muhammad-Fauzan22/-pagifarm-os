import {useEffect,useLayoutEffect,useRef,type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export type MenuItem={text:string;icon?:ReactNode;run:()=>void;danger?:boolean;hint?:string;checked?:boolean;disabled?:boolean};
export type MenuState={x:number;y:number;title:string;groups:(MenuItem|false|null|undefined|'')[][]};

/** Menu klik kanan dan menu bar. Panah untuk pindah, Escape untuk menutup. */
export function FloatingMenu({menu,onClose}:{menu:MenuState;onClose:()=>void}){
 const box=useRef<HTMLDivElement>(null),back=useRef(document.activeElement);
 useLayoutEffect(()=>{
  const el=box.current;if(!el)return;const r=el.getBoundingClientRect();
  el.style.left=Math.max(8,Math.min(menu.x,window.innerWidth-r.width-8))+'px';
  el.style.top=Math.max(8,Math.min(menu.y,window.innerHeight-r.height-8))+'px';
  el.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)')?.focus({preventScroll:true});
 },[menu]);
 useEffect(()=>{
  const outside=(e:Event)=>{if(!(e.target instanceof Node&&box.current?.contains(e.target)))onClose();};
  document.addEventListener('pointerdown',outside,true);window.addEventListener('scroll',outside,true);window.addEventListener('resize',onClose);
  return()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('scroll',outside,true);window.removeEventListener('resize',onClose);};
 },[onClose]);
 const restore=()=>{if(back.current instanceof HTMLElement)back.current.focus({preventScroll:true});};
 const groups=menu.groups.map(g=>g.filter((i):i is MenuItem=>!!i)).filter(g=>g.length);
 return createPortal(<div ref={box} role="menu" aria-label={'Menu '+menu.title} className="fixed z-[60] w-72 max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-y-auto rounded-card border border-line bg-surface py-1 shadow-xl" style={{left:menu.x,top:menu.y}} onContextMenu={e=>e.preventDefault()}
  onKeyDown={e=>{
   if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();onClose();restore();return;}
   const step=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;if(!step)return;e.preventDefault();
   const list=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')),at=list.indexOf(document.activeElement as HTMLElement);list[(at+step+list.length)%list.length]?.focus();
  }}>
  <div className="px-3 py-1.5 text-xs font-semibold text-ink-muted truncate">{menu.title}</div>
  {groups.map((g,i)=><div key={i} role="group" className={i?'mt-1 border-t border-line pt-1':''}>{g.map(item=><button key={item.text} type="button" role={item.checked===undefined?'menuitem':'menuitemcheckbox'} aria-checked={item.checked} tabIndex={-1} disabled={item.disabled} onClick={()=>{onClose();restore();item.run();}}
   className={'flex w-full items-center gap-2.5 px-3 py-1.5 min-h-[44px] sm:min-h-[32px] text-left text-sm hover:bg-forest-surface focus:bg-forest-surface focus:outline-none disabled:opacity-45 '+(item.danger?'text-status-danger':'text-ink')}>
   <span className="inline-flex w-4 shrink-0 justify-center">{item.checked===undefined?item.icon:item.checked?'✓':''}</span><span className="flex-1 min-w-0 truncate">{item.text}</span>{item.hint&&<kbd className="text-xs text-ink-muted font-sans">{item.hint}</kbd>}</button>)}</div>)}
 </div>,document.body);
}
