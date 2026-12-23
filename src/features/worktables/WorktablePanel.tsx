import {Trash2} from 'lucide-react';
import { InlineEditableCell } from '@/components/ui/InlineEditableCell';
import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {Plus} from 'lucide-react';
import {useApp} from '@/app/providers/AppContext';
import {db} from '@/repositories/local/db';
import {cloudCommand} from '@/repositories/cloud/client';
import {Button,Card,Input,Modal,ErrorBanner,LoadingState,Badge} from '@/components/ui';
import {selectableRow} from '@/components/ui/selectableRow';
import {RowActionButton} from '@/components/ui/RowActionButton';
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
 const archiveRow=async(r:WorkRow)=>{if(!editable||busy||!settings||!window.confirm('Hapus catatan ini dari daftar? Riwayat tetap tersimpan.'))return;setBusy(true);try{const p=parseWorkrow({group,id:r.id,expectedUpdatedAt:r.updatedAt,values:{},archive:true});if(dataMode==='supabase')await cloudCommand('saveWorktableRow',[p]);else await db.transaction('rw',db.settings,async()=>{const latest=await db.settings.get(settings.id);if(!latest)throw Error('Pengaturan belum tersedia.');await db.settings.update(settings.id,{worktables:updateWorktable(latest.worktables??{},p,new Date().toISOString())});});notify('Catatan diarsipkan.');}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}};
 const edit=(r?:WorkRow)=>{setError('');setDraft({id:r?.id??generateId(),expectedUpdatedAt:r?.updatedAt??null,fields:Object.fromEntries(def.fields.map(f=>[f.key,r?String(r.values[f.key]??''):'']))});};
 const save=async(e?:FormEvent,archive=false)=>{
  e?.preventDefault();if(!draft||!editable||busy||!settings)return;
  if(archive&&!window.confirm('Arsipkan catatan ini? Riwayat tetap tersimpan.'))return;
  setBusy(true);setError('');
  try{
   const values=Object.fromEntries(def.fields.map(f=>[f.key,f.kind==='number'||f.kind==='money'?(draft.fields[f.key].trim()===''?NaN:Number(draft.fields[f.key])):draft.fields[f.key]]));
   const p=parseWorkrow({group,id:draft.id,expectedUpdatedAt:draft.expectedUpdatedAt,values:archive?{}:values,archive});
   if(dataMode==='supabase')await cloudCommand('saveWorktableRow',[p]);else await db.transaction('rw',db.settings,async()=>{const latest=await db.settings.get(settings.id);if(!latest)throw new Error('Pengaturan belum tersedia.');await db.settings.update(settings.id,{worktables:updateWorktable(latest.worktables??{},p,new Date().toISOString())});});
   setDraft(null);notify(archive?'Catatan diarsipkan.':'Perubahan disimpan.');
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan.');}finally{setBusy(false);}
 };
 if(!can(def.read))return null;
 if(!settings)return <LoadingState/>;
 return <Card className="space-y-3">
  <div className="flex flex-wrap justify-between gap-3 items-start"><div><h2 className="font-semibold">{def.title}</h2><p className="text-xs text-ink-secondary">Klik dua kali sel atau ikon pensil untuk edit. Catatan ini terpisah dari kas, invoice dan mutasi stok.</p></div><Badge tone="neutral">{dataMode==='supabase'?'Sinkron Supabase':'Mode lokal'}</Badge>{editable&&<Button onClick={()=>edit()}><Plus className="w-4 h-4"/> Tambah</Button>}</div>
  {def.total&&<p className="font-semibold">{def.total.label}: {formatCurrency(rows.reduce((total,r)=>total+def.total!.value(r.values),0))}</p>}
  {!rows.length?<p className="text-sm text-ink-secondary py-5 text-center">Belum ada data. {editable?'Klik Tambah untuk mengisi catatan baru.':''}</p>:<><div className="md:hidden space-y-2">{rows.map(r=><div key={r.id} className="border border-line rounded-card p-3 space-y-2"><div className="flex justify-between items-center gap-2"><strong>{String(r.values[def.fields[0].key])}</strong>{editable&&<><RowActionButton label={String(r.values[def.fields[0].key])} onClick={()=>edit(r)}/><Button variant="ghost" size="sm" disabled={busy} onClick={()=>void archiveRow(r)}><Trash2 size={16}/> Hapus</Button></>}</div>{def.fields.map(f=><div key={f.key} className="grid grid-cols-2 items-center gap-2 text-sm"><span className="text-xs text-ink-secondary">{f.label}</span><InlineEditableCell label={f.label+" · "+String(r.values[def.fields[0].key])} value={r.values[f.key]??""} editable={editable} required={!f.optional} kind={f.kind==="money"?"number":f.kind} min={f.min} step={f.step} onSave={raw=>saveCell(r,f.key,raw)}>{f.kind==="money"?formatCurrency(Number(r.values[f.key])):String(r.values[f.key]??"—")}</InlineEditableCell></div>)}</div>)}</div><div className="hidden md:block overflow-x-auto"><table className="w-full text-sm"><thead className="bg-canvas"><tr>{def.fields.map(f=><th key={f.key} className="text-left p-2">{f.label}</th>)}{editable&&<th className="text-left p-2">Aksi</th>}</tr></thead><tbody className="divide-y divide-line">{rows.map(r=><tr key={r.id} {...selectableRow('Edit '+String(r.values[def.fields[0].key]),()=>edit(r),editable)}>{def.fields.map(f=><td key={f.key} className="p-2"><InlineEditableCell label={f.label+' · '+String(r.values[def.fields[0].key])} value={r.values[f.key]??''} editable={editable} required={!f.optional} kind={f.kind==='money'?'number':f.kind} min={f.min} step={f.step} onSave={raw=>saveCell(r,f.key,raw)}>{f.kind==='money'?formatCurrency(Number(r.values[f.key])):f.kind==='date'&&r.values[f.key]?formatDateShort(String(r.values[f.key])):String(r.values[f.key]??'—')}</InlineEditableCell></td>)}{editable&&<td className="pf-row-actions p-2"><><RowActionButton label={String(r.values[def.fields[0].key])} onClick={()=>edit(r)}/><Button variant="ghost" size="sm" disabled={busy} onClick={()=>void archiveRow(r)}><Trash2 size={16}/> Hapus</Button></></td>}</tr>)}</tbody></table></div></>}
  <Modal open={!!draft} title={(draft?.expectedUpdatedAt?'Edit ':'Tambah ')+def.title} onClose={()=>{if(!busy)setDraft(null);}}>{draft&&<form className="space-y-3" onSubmit={e=>void save(e)}>{error&&<ErrorBanner message={error}/>}
   {def.fields.map(f=><Input key={f.key} label={f.label} required={!f.optional} type={f.kind==='money'||f.kind==='number'?'number':f.kind} min={f.min} step={f.step} maxLength={f.kind==='text'?200:undefined} value={draft.fields[f.key]} disabled={busy} onChange={e=>setDraft(d=>d?{...d,fields:{...d.fields,[f.key]:e.target.value}}:d)}/>)}
   <div className="flex flex-wrap justify-end gap-2">{draft.expectedUpdatedAt&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void save(undefined,true)}>Arsipkan</Button>}<Button type="button" variant="outline" disabled={busy} onClick={()=>setDraft(null)}>Batal</Button><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan'}</Button></div>
  </form>}</Modal>
 </Card>;
}
