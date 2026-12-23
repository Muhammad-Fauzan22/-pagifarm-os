import {useState} from 'react';
import {Trash2} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {cloudCommand,isCloud} from '@/repositories/cloud/client';
import {removeManagedRowTx,type ManagedRemoval} from '@/repositories/local/removeManagedRowEngine';
export function ManagedRemoveButton({kind,id,expectedUpdatedAt,label,blocked}:{kind:ManagedRemoval['kind'];id:string;expectedUpdatedAt:string;label:string;blocked?:string}){
 const {currentUser,notify}=useApp(),[busy,setBusy]=useState(false);
 return <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap rounded-input border border-line px-2 py-1 text-status-danger min-h-[44px] disabled:opacity-50" disabled={busy} aria-label={'Hapus '+label} title={blocked??'Hapus '+label} onClick={async()=>{if(blocked){notify(blocked,'error');return;}const reason=window.prompt('Alasan hapus / arsip '+label+' (minimal 5 karakter):');if(!reason)return;if(reason.trim().length<5){notify('Alasan minimal 5 karakter.','error');return;}if(!window.confirm('Hapus dari daftar aktif: '+label+'? Riwayat audit tetap tersimpan.'))return;setBusy(true);try{const v={kind,id,expectedUpdatedAt,reason};if(isCloud)await cloudCommand('removeManagedRowTx',[v]);else await removeManagedRowTx(v,currentUser);notify('Catatan dihapus dari daftar aktif.');}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}}}><Trash2 size={16}/>{busy?'Menghapus…':'Hapus'}</button>;
}
