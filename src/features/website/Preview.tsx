import {useEffect,useRef,useState} from 'react';
import {ExternalLink,Monitor,Smartphone} from 'lucide-react';
import {sitePayload,withPhotos,type Groups} from '@/domain/websiteDraft';
import {SITE_URL} from './api';
import {useSite} from './context';
/** Website sungguhan di dalam bingkai, diisi draf yang sedang diketik. Tidak ada yang tersimpan atau terbit dari sini. */
export function Preview({groups,path,section,onSection}:{groups:Groups;path:string;section?:string;onSection?:(id:string,path:string)=>void}){
 const {previews}=useSite();
 const frame=useRef<HTMLIFrameElement>(null),box=useRef<HTMLDivElement>(null),[ready,setReady]=useState(false),[late,setLate]=useState(false),[error,setError]=useState(''),[wide,setWide]=useState(false),[size,setSize]=useState({w:360,h:640});
 const [src]=useState(()=>SITE_URL+path+'?pratinjau=1'),pick=useRef(onSection);useEffect(()=>{pick.current=onSection;});
 useEffect(()=>{
  const hear=(e:MessageEvent)=>{
   if(e.source!==frame.current?.contentWindow||e.origin!==new URL(SITE_URL).origin||!e.data)return;const m=e.data as {type?:string;message?:string;section?:string;path?:string};
   if(m.type==='pagifarm:ready')setReady(true);if(m.type==='pagifarm:shown')setError('');
   if(m.type==='pagifarm:error')setError('Hasil belum bisa ditampilkan karena ada isian yang belum lengkap.');
   if(m.type==='pagifarm:section'&&m.section)pick.current?.(m.section,m.path??'');
  };
  window.addEventListener('message',hear);const wait=setTimeout(()=>setLate(true),10000);return()=>{window.removeEventListener('message',hear);clearTimeout(wait);};
 },[]);
 useEffect(()=>{if(!ready)return;const id=setTimeout(()=>frame.current?.contentWindow?.postMessage({type:'pagifarm:draft',payload:withPhotos(sitePayload(groups),previews),path,section},SITE_URL),200);return()=>clearTimeout(id);},[ready,groups,previews,path,section]);
 useEffect(()=>{const el=box.current;if(!el||typeof ResizeObserver==='undefined')return;const o=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));o.observe(el);return()=>o.disconnect();},[]);
 const width=wide?1280:390,scale=Math.min(1,size.w/width);
 const tab=(on:boolean)=>'inline-flex h-11 items-center gap-1.5 rounded-input px-3 text-xs font-medium sm:h-9 '+(on?'bg-forest-surface text-forest':'text-ink-secondary hover:bg-canvas');
 return <section aria-label="Hasil di website" className="flex h-full min-h-0 flex-col rounded-card border border-line bg-surface">
  <div className="flex items-center gap-1 border-b border-line p-1.5"><button type="button" className={tab(!wide)} aria-pressed={!wide} onClick={()=>setWide(false)}><Smartphone className="h-4 w-4"/>HP</button><button type="button" className={tab(wide)} aria-pressed={wide} onClick={()=>setWide(true)}><Monitor className="h-4 w-4"/>Laptop</button>
   <a className={tab(false)+' ml-auto'} href={SITE_URL+path} target="_blank" rel="noopener noreferrer">Yang sedang tayang<ExternalLink className="h-3.5 w-3.5"/></a></div>
  {(error||(late&&!ready))&&<p role="status" className="border-b border-line bg-amber-50 px-3 py-2 text-xs text-status-warning">{error||'Tampilan website belum terbuka. Anda tetap bisa mengubah dan menyimpan.'}</p>}
  <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-canvas"><iframe ref={frame} title="Hasil di website" src={src} sandbox="allow-scripts allow-same-origin" className="absolute left-1/2 top-0 origin-top border-0 bg-white" style={{width,height:size.h/scale,transform:`translateX(-50%) scale(${scale})`}}/>
   {!ready&&!late&&<p role="status" className="absolute inset-0 flex items-center justify-center bg-surface text-sm text-ink-secondary">Membuka website…</p>}</div>
 </section>;
}
