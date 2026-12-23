import {useSyncExternalStore} from 'react';
import {getUpdateState,subscribeUpdate} from './updateClient';

export function ModalUpdateNotice(){
 const s=useSyncExternalStore(subscribeUpdate,getUpdateState,getUpdateState);
 if(!s.release||(s.deferred&&!s.required))return null;
 return <div role="status" aria-label={s.required?'Pembaruan wajib':'Pembaruan tersedia'} className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 shrink-0">
  <strong>{s.required?'Pembaruan wajib':'Pembaruan aplikasi tersedia'} · {s.release.version}</strong>
  <p>Simpan atau batalkan formulir ini dahulu; pembaruan tersedia setelah dialog ditutup.</p>
 </div>;
}
