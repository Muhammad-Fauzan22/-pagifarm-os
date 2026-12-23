import {useApp} from '@/app/providers/AppContext';
import {cloudCommand,isCloud} from '@/repositories/cloud/client';
import {removeOperationalRowTx,type RemoveOperationalInput} from '@/repositories/local/removeOperationalEngine';
import {Trash2} from 'lucide-react';
export function RemoveOperationalButton({kind,id,expectedUpdatedAt}:{kind:RemoveOperationalInput['kind'];id:string;expectedUpdatedAt:string}){
 const {currentUser,notify}=useApp();
 return <button type="button" className="inline-flex gap-1 items-center text-red-700 border border-line rounded-input px-2 py-1 min-h-[36px] whitespace-nowrap" aria-label="Hapus catatan" onClick={async()=>{const reason=window.prompt('Alasan penghapusan (minimal 5 karakter):');if(!reason||!window.confirm('Hapus catatan ini? Riwayat asli disimpan di audit.'))return;try{const v={kind,id,expectedUpdatedAt,reason};if(isCloud)await cloudCommand('removeOperationalRowTx',[v]);else await removeOperationalRowTx(v,currentUser);notify('Catatan dihapus.');}catch(e){notify((e as Error).message,'error');}}}><Trash2 className="w-4 h-4"/> Hapus</button>;
}
