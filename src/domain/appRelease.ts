import policy from '../../release-policy.json';

export type ReleasePolicy={version:string;minimumVersion:string;notes:string[]};
export type WorkerRelease=ReleasePolicy&{revision:string};
export const CURRENT_RELEASE:ReleasePolicy=policy;
const versionPattern=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function validVersion(v:unknown):v is string{return typeof v==='string'&&versionPattern.test(v);}
export function compareVersions(a:string,b:string):number{
 if(!validVersion(a)||!validVersion(b))throw new Error('Versi aplikasi tidak valid.');
 const x=a.split('.').map(Number),y=b.split('.').map(Number);
 for(let i=0;i<3;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);
 return 0;
}
export function parseRelease(raw:unknown):WorkerRelease|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Partial<WorkerRelease>;
 if(!validVersion(r.version)||!validVersion(r.minimumVersion)||compareVersions(r.minimumVersion,r.version)>0||
  typeof r.revision!=='string'||!/^[a-f0-9]{20}$/.test(r.revision)||
  !Array.isArray(r.notes)||r.notes.length>8||!r.notes.every(n=>typeof n==='string'&&n.trim().length>0&&n.length<=240))return null;
 return {version:r.version,minimumVersion:r.minimumVersion,revision:r.revision,notes:[...r.notes]};
}
export function requiresUpdate(current:string,next:ReleasePolicy):boolean{return compareVersions(current,next.minimumVersion)<0;}
/** Compatibility gate, not authorization. Unversioned clients may read but cannot mutate when enabled. */
const readOnly=new Set(['snapshot','cmsRead','cmsHistory','moduleHistory','excelArchiveCatalog','excelArchiveRows']);
export function clientVersionAllowed(command:string,version:unknown,minimum:string|undefined):boolean{
 if(!minimum)return true;
 if(!validVersion(minimum))throw new Error('Konfigurasi versi minimum server tidak valid.');
 if(readOnly.has(command))return true;
 return validVersion(version)&&compareVersions(version,minimum)>=0;
}
