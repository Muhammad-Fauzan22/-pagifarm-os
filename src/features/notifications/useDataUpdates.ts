import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {useApp} from '@/app/providers/AppContext';
import {useCanVisit} from '@/app/router/useVisit';
import {notebookReady} from '@/app/serverReady';
import {checkedUntilNow,dataUpdates,type DataUpdate} from '@/domain/dataUpdates';
import {CONTENT_PICKS} from '@/features/website/isi/pilihanKonten';
import {getJakartaToday} from '@/utils/format';
/** Data yang masih perlu diisi atau dicek oleh akun ini. */
export function useDataUpdates():DataUpdate[]{
 const {can}=useApp(),allowed=useCanVisit(),today=getJakartaToday();
 const d=useLiveQuery(async()=>({settings:await db.settings.toCollection().first(),crops:await db.crops.toArray(),customers:await db.customers.toArray(),areas:await db.areas.toArray(),items:await db.inventoryItems.toArray()}),[]);
 if(!d?.settings)return [];
 const done=checkedUntilNow(d.settings.worktables?.checks,today);
 return dataUpdates({...d,settings:d.settings,today,pricesReady:notebookReady,picks:notebookReady?CONTENT_PICKS:[]},can).filter(u=>!done.has(u.key)&&allowed(u.to));
}
