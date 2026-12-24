import {useNavigate} from 'react-router-dom';
import {useApp} from '@/app/providers/AppContext';
import {ROUTE_PERMISSIONS} from './routePermissions';

/** Halaman mana yang boleh dibuka peran ini, supaya tidak ada tautan yang berujung "Akses Dibatasi". */
export function useCanVisit(){
 const {can}=useApp();
 return (to:string)=>{const need=ROUTE_PERMISSIONS[to.split(/[?#]/)[0]];return !need||can(need);};
}
/** Aksi klik menuju halaman, atau undefined bila peran ini tidak boleh membukanya. */
export function useVisit(){
 const navigate=useNavigate(),allowed=useCanVisit();
 return (to:string)=>allowed(to)?()=>navigate(to):undefined;
}
