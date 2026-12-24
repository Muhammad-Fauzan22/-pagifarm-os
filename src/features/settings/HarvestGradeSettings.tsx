import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { useApp } from '@/app/providers/AppContext';
import { gradeDisposition, gradeLabels, harvestGrades, type GradeDisposition } from '@/domain/productionV2';
import { setHarvestGradeDispositionTx } from '@/repositories/local/store';
import { Button, Card, ErrorBanner, Select } from '@/components/ui';

export function HarvestGradeSettings(){
  const {currentUser,notify}=useApp();
  const settings=useLiveQuery(()=>db.settings.toArray(),[]);
  const [draft,setDraft]=useState<GradeDisposition|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  if(currentUser.role!=='OWNER'||!settings?.length)return null;
  const value=draft??gradeDisposition(settings[0].harvestGradeDisposition);
  return <Card className="space-y-3">
    <h2 className="text-base font-semibold">Klasifikasi hasil panen</h2>
    <p className="text-sm text-ink-secondary">Pemilihan menentukan neraca massa dan stok hasil panen untuk catatan berikutnya. Catatan lama tidak berubah.</p>
    {error&&<ErrorBanner message={error}/>}
    <form className="space-y-3" onSubmit={async e=>{
      e.preventDefault();if(busy)return;setBusy(true);setError('');
      try{await setHarvestGradeDispositionTx(value,currentUser);setDraft(null);notify('Klasifikasi panen tersimpan.');}
      catch(err){setError(err instanceof Error?err.message:'Gagal menyimpan.');}finally{setBusy(false);}
    }}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{harvestGrades.map(k=><Select key={k} label={gradeLabels[k]} disabled={busy} value={value[k]} options={[{value:'saleable',label:'Layak jual'},{value:'reject',label:'Tidak layak'},{value:'loss',label:'Susut'}]} onChange={e=>setDraft({...value,[k]:e.target.value as GradeDisposition[typeof k]})}/>)}</div>
      <Button type="submit" disabled={busy||!draft}>{busy?'Menyimpan…':'Simpan Klasifikasi'}</Button>
    </form>
  </Card>;
}
