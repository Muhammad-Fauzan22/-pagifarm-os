import type {HTMLAttributes} from 'react';
/** Keep native table semantics. Keyboard and pointer users can open the selected record. */
export function selectableRow(label:string,open:()=>void,enabled:boolean):HTMLAttributes<HTMLElement>{
 if(!enabled)return {className:'hover:bg-canvas/70'};
 return {className:'cursor-pointer hover:bg-forest-surface/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest',tabIndex:0,'aria-label':label,onClick:e=>{
  const target=e.target;if(target instanceof Element&&target.closest('button,a,input,select,textarea,summary,details,[role="button"]'))return;open();
 },onKeyDown:e=>{if(e.target!==e.currentTarget)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}}};
}
