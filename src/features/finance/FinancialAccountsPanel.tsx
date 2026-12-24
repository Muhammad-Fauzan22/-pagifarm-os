import {useState,type FormEvent} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {saveFinancialAccount} from '@/repositories/local/financialAccountEngine';
import {cloudCommand} from '@/repositories/cloud/client';
import {useApp} from '@/app/providers/AppContext';
import {financialAccountSchema} from '@/domain/financialAccounts';
import type {FinancialAccount} from '@/types/entities';
import {generateId} from '@/utils/id';
import {formatCurrency} from '@/utils/format';
import {Button,Card,ErrorBanner,Input,Modal,Select,Badge} from '@/components/ui';
import {InlineEditableCell} from '@/components/ui/InlineEditableCell';
import {useRowTools} from '@/components/ui/useRowTools';
const types=[{value:'KAS_TUNAI',label:'Kas tunai'},{value:'REKENING_BANK',label:'Rekening bank'},{value:'EWALLET',label:'Dompet digital'}];
const expected=(a:FinancialAccount)=>({name:a.name,type:a.type,openingBalanceIdr:a.openingBalanceIdr,isActive:a.isActive});
export function FinancialAccountsPanel(){
 const {can,currentUser,dataMode,notify}=useApp(),editable=can('finance.manage');
 const list=useLiveQuery(()=>db.financialAccounts.toArray(),[])??[];
 const [draft,setDraft]=useState<{original:FinancialAccount|null;id:string;name:string;type:FinancialAccount['type'];balance:string;isActive:boolean}|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const edit=(a?:FinancialAccount)=>{setError('');setDraft({original:a??null,id:a?.id??generateId(),name:a?.name??'',type:a?.type??'KAS_TUNAI',balance:String(a?.openingBalanceIdr??0),isActive:a?.isActive??true});};
 const persist=async(payload:unknown)=>{const data=financialAccountSchema.parse(payload);if(dataMode==='supabase')await cloudCommand('saveFinancialAccount',[data]);else await saveFinancialAccount(data,currentUser);notify('Akun kas tersimpan.');};
 const onSave=async(e:FormEvent)=>{e.preventDefault();if(!draft||busy)return;setBusy(true);setError('');try{await persist({id:draft.id,expected:draft.original?expected(draft.original):null,name:draft.name,type:draft.type,openingBalanceIdr:Number(draft.balance),isActive:draft.isActive});setDraft(null);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const tools=useRowTools<FinancialAccount>({name:'Akun kas',rows:list,id:a=>a.id,label:a=>a.name,open:editable?edit:undefined,create:editable?()=>edit():undefined,
  remove:editable?{verb:'Arsipkan',askReason:false,note:'Akun kas dinonaktifkan dan tidak bisa dipilih lagi. Riwayat dan saldonya tetap tercatat.',blocked:a=>a.isActive?undefined:'Sudah nonaktif.',run:a=>persist({id:a.id,expected:expected(a),...expected(a),isActive:false})}:undefined});
 return <Card className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Akun kas</h2><p className="text-xs text-ink-secondary">Buat akun sebelum mencatat pemasukan, pengeluaran, atau pembayaran. Tidak ada saldo yang dibuat otomatis.</p></div>{editable&&<Button onClick={()=>edit()}>Tambah akun kas</Button>}</div>
 {!list.length?<p className="text-sm text-ink-secondary py-3">Belum ada akun kas.</p>:<div className="overflow-auto">{tools.bar}{tools.cards(a=>({title:a.name,amount:formatCurrency(a.openingBalanceIdr),detail:(types.find(t=>t.value===a.type)?.label??'')+' · saldo awal',badges:!a.isActive&&<Badge tone="neutral">Nonaktif</Badge>}))}<table className="w-full text-sm"><thead><tr>{tools.head}<th className="text-left p-2">Nama akun</th><th className="text-left p-2">Jenis</th><th className="text-left p-2">Saldo awal</th><th className="text-left p-2">Status</th>{tools.menuHead}</tr></thead><tbody className="divide-y divide-line">{tools.view.map(a=><tr key={a.id} {...tools.rowProps(a)}>{tools.cell(a)}<td className="p-2"><InlineEditableCell label={'Nama '+a.name} value={a.name} editable={editable} onSave={v=>persist({id:a.id,expected:expected(a),...expected(a),name:v})}/></td><td className="p-2"><InlineEditableCell label={'Jenis '+a.name} options={types} value={a.type} editable={editable} onSave={v=>persist({id:a.id,expected:expected(a),...expected(a),type:v})}>{types.find(t=>t.value===a.type)?.label}</InlineEditableCell></td><td className="p-2"><InlineEditableCell label={'Saldo awal '+a.name} kind="number" min={0} step={1} value={a.openingBalanceIdr} editable={editable} onSave={v=>persist({id:a.id,expected:expected(a),...expected(a),openingBalanceIdr:Number(v)})}>{formatCurrency(a.openingBalanceIdr)}</InlineEditableCell></td><td className="p-2"><InlineEditableCell label={'Status '+a.name} options={[{value:'1',label:'Aktif'},{value:'0',label:'Nonaktif'}]} value={a.isActive?'1':'0'} editable={editable} onSave={v=>persist({id:a.id,expected:expected(a),...expected(a),isActive:v==='1'})}><Badge tone={a.isActive?'success':'neutral'}>{a.isActive?'Aktif':'Nonaktif'}</Badge></InlineEditableCell></td>{tools.menuCell(a)}</tr>)}</tbody></table>{tools.overlay}</div>}
 <Modal open={!!draft} onClose={()=>{if(!busy)setDraft(null);}} title={draft?.original?'Edit akun kas':'Tambah akun kas'}>{draft&&<form className="space-y-3" onSubmit={onSave}>{error&&<ErrorBanner message={error}/>}<Input required label="Nama akun kas" value={draft.name} disabled={busy} onChange={e=>setDraft({...draft,name:e.target.value})}/><Select label="Jenis akun" options={types} value={draft.type} disabled={busy} onChange={e=>setDraft({...draft,type:e.target.value as FinancialAccount['type']})}/><Input required type="number" min="0" step="1" label="Saldo awal aktual (Rp)" value={draft.balance} disabled={busy} onChange={e=>setDraft({...draft,balance:e.target.value})}/><label className="flex gap-2 text-sm"><input type="checkbox" checked={draft.isActive} disabled={busy} onChange={e=>setDraft({...draft,isActive:e.target.checked})}/> Aktif</label><Button type="submit" disabled={busy}>{busy?'Menyimpan…':'Simpan akun kas'}</Button></form>}</Modal>
 </Card>;
}
