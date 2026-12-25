import {useState} from 'react';
import {Link} from 'react-router-dom';
import {CheckCircle2,ChevronRight} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {notebookReady} from '@/app/serverReady';
import {RECHECK_DAYS,type DataUpdate} from '@/domain/dataUpdates';
import {saveWorkrow} from '@/features/worktables/saveWorkrow';
import {Button,Card} from '@/components/ui';
import {photoSrc} from '@/features/website/context';
import {getJakartaToday} from '@/utils/format';
import {generateId} from '@/utils/id';
const pick=(u:DataUpdate)=>u.key.startsWith('konten-');
export function DataUpdatesCard({items}:{items:DataUpdate[]}){
 const {currentUser,can,notify}=useApp(),[busy,setBusy]=useState(false);
 const check=async(u:DataUpdate)=>{setBusy(true);try{await saveWorkrow('checks',{id:generateId()},{date:getJakartaToday(),key:u.key,by:currentUser.id},{id:currentUser.id,isOwner:currentUser.role==='OWNER',can});notify(pick(u)?'Ditandai cocok.':'Ditandai sudah dicek. Diingatkan lagi '+RECHECK_DAYS+' hari lagi.');}catch(e){notify(e instanceof Error?e.message:'Gagal menyimpan.','error');}finally{setBusy(false);}};
 return <Card padding="none"><div className="p-4"><h2 className="font-semibold">Data yang perlu diperbarui</h2><p className="text-sm text-ink-secondary">Daftar ini berkurang sendiri setelah datanya diisi.</p></div>
  {!items.length?<p className="flex items-center gap-2 border-t border-line p-4 text-sm text-ink-secondary"><CheckCircle2 className="h-5 w-5 text-status-success"/> Semua data sudah diisi dan dicek.</p>
  :<ul aria-label="Data yang perlu diperbarui" className="divide-y divide-line border-t border-line">{items.map(u=><li key={u.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">{u.image&&<img src={photoSrc(u.image,{})} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-input border border-line object-cover"/>}<div className="min-w-[10rem] flex-1"><p className="text-sm font-medium text-ink [overflow-wrap:anywhere]">{u.title}</p><p className="text-xs text-ink-secondary [overflow-wrap:anywhere]">{u.detail}</p></div>
   <div className="ml-auto flex items-center gap-1">{notebookReady&&<Button size="sm" variant="ghost" disabled={busy} aria-label={(pick(u)?'Cocok: ':'Sudah dicek: ')+u.title} onClick={()=>void check(u)}>{pick(u)?'Cocok':'Sudah dicek'}</Button>}
   <Link to={u.to} aria-label={u.action+': '+u.title} className="inline-flex min-h-[40px] items-center gap-0.5 rounded-input border border-line px-3 text-sm font-medium text-forest">{u.action}<ChevronRight className="h-4 w-4"/></Link></div></li>)}</ul>}
 </Card>;
}
