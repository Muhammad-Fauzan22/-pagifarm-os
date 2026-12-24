import {db} from './local/db';
import {cloudCommand,isCloud} from './cloud/client';
import {checkAgenda,type AgendaInput} from '@/domain/agenda';
import {generateId} from '@/utils/id';

export async function cancelAgenda(id:string){
 if(isCloud)await cloudCommand('cancelAgenda',[id]);else await db.agendaEvents.update(id,{cancelledAt:new Date().toISOString()});
}
/** Menyimpan agenda. Server hanya mengenal tambah dan batalkan, jadi perubahan disimpan sebagai agenda baru lebih dulu,
 * baru yang lama dilepas. Bila langkah kedua gagal, tidak ada isi yang hilang: yang lama tinggal dibatalkan. */
export async function saveAgenda(input:AgendaInput,userId:string,oldId?:string){
 const r=checkAgenda(input);
 if(!isCloud){await db.transaction('rw',db.agendaEvents,async()=>{await db.agendaEvents.add({...r,id:generateId(),creatorId:userId});if(oldId)await cancelAgenda(oldId);});return;}
 await cloudCommand('saveAgenda',[r]);
 if(oldId)try{await cancelAgenda(oldId);}catch{throw new Error('Perubahan sudah tersimpan, tetapi agenda yang lama masih ada. Batalkan yang lama saat internet kembali.');}
}
