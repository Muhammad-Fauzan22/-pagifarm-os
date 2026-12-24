import {db} from '@/repositories/local/db';
import {CURRENT_RELEASE} from '@/domain/appRelease';

/** Tabel perangkat, bukan data kebun: sesi masuk dan antrean tidak pernah ikut dicadangkan. */
const DEVICE_TABLES=['authSessions','loginAttempts','syncQueue'];
type Rows=Record<string,Record<string,unknown>[]>;
export interface BackupFile{format:'pagifarm-cadangan';formatVersion:1;takenAt:string;appVersion:string;checksum:string;data:Rows}
export interface BackupSummary{takenAt:string;tables:number;records:number}

async function sha256(text:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function createBackup():Promise<BackupFile>{
 const tables=db.tables.filter(t=>!DEVICE_TABLES.includes(t.name)),data:Rows={};
 await db.transaction('r',tables,async()=>{for(const t of tables)data[t.name]=await t.toArray();});
 // Sidik kata sandi mode demo tidak boleh keluar dari perangkat.
 data.staff=(data.staff??[]).map(row=>Object.fromEntries(Object.entries(row).filter(([key])=>!/password(hash|salt)|^salt$/i.test(key))));
 const clean=JSON.parse(JSON.stringify(data)) as Rows;
 return {format:'pagifarm-cadangan',formatVersion:1,takenAt:new Date().toISOString(),appVersion:CURRENT_RELEASE.version,checksum:await sha256(JSON.stringify(clean)),data:clean};
}
/** Membuka kembali isi file dan memastikan tidak ada yang berubah. Tidak menulis apa pun ke aplikasi. */
export async function inspectBackup(text:string):Promise<BackupSummary>{
 let file:BackupFile;
 try{file=JSON.parse(text);}catch{throw new Error('File ini rusak atau bukan cadangan PagiFarm.');}
 if(file?.format!=='pagifarm-cadangan'||file.formatVersion!==1||!file.data||typeof file.data!=='object'||!Object.values(file.data).every(Array.isArray))throw new Error('File ini bukan cadangan PagiFarm.');
 if(await sha256(JSON.stringify(file.data))!==file.checksum)throw new Error('Isi file berubah atau terpotong. Unduh cadangan baru.');
 const rows=Object.values(file.data);
 return {takenAt:file.takenAt,tables:rows.filter(r=>r.length).length,records:rows.reduce((n,r)=>n+r.length,0)};
}
export interface ServerBackup{total:number;oldestDay:string|null;latest:{takenAt:string;verifiedAt:string|null;records:number}|null}
/** Lebih dari 36 jam berarti jadwal harian terlewat. */
export const isStale=(takenAt:string,now=Date.now())=>now-Date.parse(takenAt)>36*3600000;
