import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {removeManagedRowTx} from '@/repositories/local/store';
import type {ManagedRemoval} from '@/repositories/local/removeManagedRowEngine';
import {RemoveDialog} from './RemoveDialog';
export function ManagedRemoveButton({kind,id,expectedUpdatedAt,label,blocked}:{kind:ManagedRemoval['kind'];id:string;expectedUpdatedAt:string;label:string;blocked?:string}){
 const {currentUser,notify}=useApp(),[open,setOpen]=useState(false);
 return <><button type="button" className="inline-flex items-center gap-1 whitespace-nowrap rounded-input border border-line px-2 py-1 text-status-danger min-h-[44px] sm:min-h-[34px] text-xs font-medium" aria-label={'Hapus '+label} title={blocked??'Hapus '+label} onClick={()=>setOpen(true)}><Trash2 size={16}/>Hapus</button>
 {open&&<RemoveDialog items={[{id,label,blocked,run:reason=>removeManagedRowTx({kind,id,expectedUpdatedAt,reason},currentUser)}]} note="Catatan hilang dari daftar aktif. Riwayat audit tetap tersimpan." onClose={()=>setOpen(false)} onDone={notify}/>}</>;
}
