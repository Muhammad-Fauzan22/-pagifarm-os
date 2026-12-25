import {askConfirm} from '@/components/ui/confirm';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {Plus} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {cloudCommand} from '@/repositories/cloud/client';
import {Button,Card,Input,Modal,ErrorBanner,LoadingState,Badge} from '@/components/ui';
import {useRowTools} from '@/components/ui/useRowTools';
import {parseWorkrow,updateWorktable,worktableDefinition,type WorkRow,type WorktableKey} from '@/domain/worktables';
import {formatCurrency,formatDateShort} from '@/utils/format';
import {generateId} from '@/utils/id';
export function WorktablePanel({group}:{group:WorktableKey}){
 const {can,notify,dataMode}=useApp(),def=worktableDefinition(group),editable=can(def.write);
 const settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [draft,setDraft]=useState<{id:string;expectedUpdatedAt:string|null;fields:Record<string,string>}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const rows=(settings?.worktables?.[group]??[]).filter(r=>!r.archivedAt);
 const saveCell=async(r:WorkRow,key:string,raw:string)=>{
  if(!editable||!settings)throw new Error('Akses ditolak.');
  const f=def.fields.find(x=>x.key===key)!;
  const value=f.kind==='money'||f.kind==='number'?(raw.trim()===''?NaN:Number(raw)):raw;
  const p=parseWorkrow({group,id:r.id,expectedUpdatedAt:r.updatedAt,values:{...r.values,[key]:value},archive:false});
  if(dataMode==='supabase')await cloudCommand('saveWorktableRow',[p]);
  else await db.transaction('rw',db.settings,async()=>{const latest=await db.settings.get(settings.id);if(!latest)throw new Error('Pengaturan belum tersedia.');await db.settings.update(settings.id,{worktables:updateWorktable(latest.worktables??{},p,new Date().toISOString())});});
  notify('Sel disimpan.');
 };
 const archiveRow=async(r:WorkRow)=>{
  if(!editable||!settings)throw Error('Akses ditolak.');
  const p=parseWorkrow({group,id:r.id,expectedUpdatedAt:r.updatedAt,values:{},archive:true});
  if(dataMode==='supabase')await cloudCommand('saveWorktableRow',[p]);
  else await db.transaction('rw',db.settings,async()=>{const latest=await db.settings.get(settings.id);if(!latest)throw Error('Pengaturan belum tersedia.');await db.settings.update(settings.id,{worktables:updateWorktable(latest.worktables??{},p,new Date().toISOString())});});
 };
 const edit=(r?:WorkRow)=>{setError('');setDraft({id:r?.id??generateId(),expectedUpdatedAt:r?.updatedAt??null,fields:Object.fromEntries(def.fields.map(f=>[f.key,r?String(r.values[f.key]??''):'']))});};
 const save=async(e?:FormEvent,archive=false)=>{
  e?.preventDefault();if(!draft||!editable||busy||!settings)return;
  if(archive&&!await askConfirm('Arsipkan catatan ini? Riwayat tetap tersimpan.','Arsipkan',true))return;
  setBusy(true);setError('');
  try{
   const values=Object.fromEntries(def.fields.map(f=>[f.key,f.kind==='number'||f.kind==='money'?(draft.fields[f.key].trim()===''?NaN:Number(draft.fields[f.key])):draft.fields[f.key]]));
   const p=parseWorkrow({group,id:draft.id,expectedUpdatedAt:draft.expectedUpdatedAt,values:archive?{}:values,archive});
   if(dataMode==='supabase')await cloudCommand('saveWorktableRow',[p]);else await db.transaction('rw',db.settings,async()=>{const latest=await db.settings.get(settings.id);if(!latest)throw new Error('Pengaturan belum tersedia.');await db.settings.update(settings.id,{worktables:updateWorktable(latest.worktables??{},p,new Date().toISOString())});});
   setDraft(null);notify(archive?'Catatan diarsipkan.':'Perubahan disimpan.');
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan.');}finally{setBusy(false);}
 };
 const dateField=def.fields.find(f=>f.kind==='date')?.key;
 const nameOf=(r:WorkRow)=>String(r.values[def.fields[0].key]??'Catatan');
 const tools=useRowTools<WorkRow>({name:def.title, date:dateField?r=>String(r.values[dateField]??''):undefined,rows,id:r=>r.id,label:nameOf,open:editable?edit:undefined,create:editable?()=>edit():undefined,duplicate:editable?r=>{edit(r);setDraft(d=>d&&{...d,id:generateId(),expectedUpdatedAt:null});}:undefined,
  remove:editable?{askReason:false,note:'Catatan hilang dari daftar dan tidak ikut dihitung lagi. Riwayatnya tetap tersimpan.',run:archiveRow}:undefined});
 if(!can(def.read))return null;
 if(!settings)return <LoadingState/>;
 return <Card className="space-y-3">
  <div className="flex flex-wrap justify-between gap-3 items-start"><div><h2 className="font-semibold">{def.title}</h2><p className="text-xs text-ink-secondary">Klik dua kali sel untuk mengubah, klik kanan baris untuk edit, salin, atau hapus. Catatan ini terpisah dari kas, invoice dan mutasi stok.</p></div><Badge tone="neutral">{dataMode==='supabase'?'Sinkron Supabase':'Mode lokal'}</Badge>{editable&&<Button onClick={()=>edit()}><Plus className="w-4 h-4"/> Tambah</Button>}</div>
  {def.total&&<p className="font-semibold">{def.total.label}: {formatCurrency(tools.dated.reduce((total,r)=>total+def.total!.value(r.values),0))}</p>}
  {!rows.length?<p className="text-sm text-ink-secondary py-5 text-center">Belum ada data. {editable?'Klik Tambah untuk mengisi catatan baru.':''}</p>:<><div className="md:hidden space-y-2">{tools.view.map(r=><div key={r.id} {...tools.rowProps(r)}><div className="border border-line rounded-card p-3 space-y-2"><div className="flex justify-between items-center gap-2"><strong>{String(r.values[def.fields[0].key])}</strong><span className="flex shrink-0">{tools.checkbox(r)}{tools.menuButton(r)}</span></div>{def.fields.map(f=><div key={f.key} className="grid grid-cols-2 items-center gap-2 text-sm"><span className="text-xs text-ink-secondary">{f.label}</span><InlineEditableCell label={f.label+" · "+String(r.values[def.fields[0].key])} value={r.values[f.key]??""} editable={editable} required={!f.optional} kind={f.kind==="money"?"number":f.kind==="long"?"text":f.kind} min={f.min} step={f.step} onSave={raw=>saveCell(r,f.key,raw)}>{f.kind==="money"?formatCurrency(Number(r.values[f.key])):String(r.values[f.key]??"—")}</InlineEditableCell></div>)}</div></div>)}</div><div className="hidden md:block overflow-x-auto">{tools.bar}<table className="w-full text-sm"><thead className="bg-canvas"><tr>{tools.head}{def.fields.map(f=><th key={f.key} className="text-left p-2">{f.label}</th>)}{tools.menuHead}</tr></thead><tbody className="divide-y divide-line">{tools.view.map(r=><tr key={r.id} {...tools.rowProps(r)}>{tools.cell(r)}{def.fields.map(f=><td key={f.key} className="p-2"><InlineEditableCell label={f.label+' · '+String(r.values[def.fields[0].key])} value={r.values[f.key]??''} editable={editable} required={!f.optional} kind={f.kind==='money'?'number':f.kind==='long'?'text':f.kind} min={f.min} step={f.step} onSave={raw=>saveCell(r,f.key,raw)}>{f.kind==='money'?formatCurrency(Number(r.values[f.key])):f.kind==='date'&&r.values[f.key]?formatDateShort(String(r.values[f.key])):String(r.values[f.key]??'—')}</InlineEditableCell></td>)}{tools.menuCell(r)}</tr>)}</tbody></table></div>{tools.overlay}</>}
  <Modal open={!!draft} title={(draft?.expectedUpdatedAt?'Edit ':'Tambah ')+def.title} onClose={()=>{if(!busy)setDraft(null);}}>{draft&&<form className="space-y-3" onSubmit={e=>void save(e)}>{error&&<ErrorBanner message={error}/>}
   {def.fields.map(f=><Input key={f.key} label={f.label} required={!f.optional} type={f.kind==='money'||f.kind==='number'?'number':f.kind} min={f.min} step={f.step} maxLength={f.kind==='text'?200:undefined} value={draft.fields[f.key]} disabled={busy} onChange={e=>setDraft(d=>d?{...d,fields:{...d.fields,[f.key]:e.target.value}}:d)}/>)}
   <div className="flex flex-wrap justify-end gap-2">{draft.expectedUpdatedAt&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void save(undefined,true)}>Arsipkan</Button>}<Button type="button" variant="outline" disabled={busy} onClick={()=>setDraft(null)}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
  </form>}</Modal>
 </Card>;
}
