import {useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {setInvoiceProfileTx} from '@/repositories/local/store';
import {useApp} from '@/app/providers/AppContext';
import {INVOICE_PAYMENT,invoiceProfileSchema,type InvoiceProfile} from '@/domain/invoicePayment';
import {Button,CancelButton,Card,ErrorBanner,Input} from '@/components/ui';

export function InvoiceProfileSettings(){
 const {currentUser,notify}=useApp(),settings=useLiveQuery(()=>db.settings.toCollection().first(),[]);
 const [draft,setDraft]=useState<InvoiceProfile|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 if(currentUser.role!=='OWNER'||!settings)return null;
 const saved=settings.invoiceProfile??INVOICE_PAYMENT,form=draft??saved,set=(patch:Partial<InvoiceProfile>)=>setDraft({...form,...patch});
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();const parsed=invoiceProfileSchema.safeParse(form);if(!parsed.success){setError(parsed.error.issues[0].message);return;}
  setBusy(true);setError('');
  try{await setInvoiceProfileTx({expectedUpdatedAt:settings.updatedAt,profile:parsed.data},currentUser);setDraft(null);notify('Rekening invoice disimpan. Semua invoice yang diunduh mulai sekarang memakai data ini.');}
  catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan.');}finally{setBusy(false);}
 };
 return <Card><form className="space-y-3" onSubmit={save}>
  <div><h2 className="text-base font-semibold text-ink">Rekening dan tanda tangan invoice</h2><p className="text-sm text-ink-secondary">Dicetak di semua invoice penjualan dan pelatihan.</p></div>
  {error&&<ErrorBanner message={error}/>}
  <div className="grid gap-3 sm:grid-cols-2">
   <Input label="Nama bank" required value={form.bankName} disabled={busy} onChange={e=>set({bankName:e.target.value})}/>
   <Input label="Nomor rekening" required inputMode="numeric" value={form.accountNumber} disabled={busy} onChange={e=>set({accountNumber:e.target.value})}/>
   <Input label="Atas nama" required value={form.accountHolder} disabled={busy} onChange={e=>set({accountHolder:e.target.value})}/>
   <Input label="Penanda tangan" required value={form.signer} disabled={busy} onChange={e=>set({signer:e.target.value})}/>
   <Input label="WhatsApp admin (opsional)" inputMode="tel" value={form.contactPhone} disabled={busy} onChange={e=>set({contactPhone:e.target.value})}/>
  </div>
  <div className="flex gap-2 justify-end">{draft&&<CancelButton disabled={busy} onClick={()=>{setDraft(null);setError('');}}>Batal</CancelButton>}<Button type="submit" disabled={busy||!draft}>Simpan</Button></div>
 </form></Card>;
}
