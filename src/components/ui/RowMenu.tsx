import {useCallback,useState} from 'react';
import {MoreHorizontal,Trash2} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {removeManagedRowTx} from '@/repositories/local/store';
import type {ManagedRemoval} from '@/repositories/local/removeManagedRowEngine';
import {FloatingMenu,type MenuItem,type MenuState} from './grid/FloatingMenu';
import {RemoveDialog} from './RemoveDialog';

/** Menu titik tiga untuk daftar yang bukan tabel, bentuknya sama dengan menu baris tabel. */
export function RowMenu({label,items,remove}:{label:string;items:MenuItem[];remove?:{kind:ManagedRemoval['kind'];id:string;expectedUpdatedAt:string;blocked?:string;onRemoved?:()=>Promise<void>}}){
 const {currentUser,notify}=useApp(),[menu,setMenu]=useState<MenuState|null>(null),[removing,setRemoving]=useState(false),close=useCallback(()=>setMenu(null),[]);
 return <><button type="button" aria-haspopup="menu" aria-label={'Menu '+label} title={remove?'Buka, hapus':'Buka'} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-secondary hover:bg-forest-surface hover:text-ink sm:h-9 sm:w-9" onClick={e=>{e.stopPropagation();const r=e.currentTarget.getBoundingClientRect();setMenu({x:r.right-288,y:r.bottom+4,title:label,groups:[items,[remove&&{text:'Hapus…',icon:<Trash2 size={16}/>,danger:true,run:()=>setRemoving(true)}]]});}}><MoreHorizontal size={18}/></button>
 {menu&&<FloatingMenu menu={menu} onClose={close}/>}
 {removing&&remove&&<RemoveDialog items={[{id:remove.id,label,blocked:remove.blocked,run:async reason=>{await removeManagedRowTx({kind:remove.kind,id:remove.id,expectedUpdatedAt:remove.expectedUpdatedAt,reason},currentUser);await remove.onRemoved?.().catch(()=>undefined);}}]} note="Catatan hilang dari daftar aktif. Riwayat audit tetap tersimpan." onClose={()=>setRemoving(false)} onDone={notify}/>}</>;
}
