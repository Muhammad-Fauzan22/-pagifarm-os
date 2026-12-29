import { useState } from 'react';
import { blueprint, choices, cleanBlueprint, type Blueprint } from '@/domain/workPreferences';
import { useApp } from '@/app/providers/AppContext';
import { Button, Input, Select } from '@/components/ui';
import { shift, templates } from '@/domain/workspace';
import type { NoteColor } from '@/domain/notebook';
import { BODY_LIMIT } from '@/domain/noteCard';
import { hint } from './WorkViews';
export type Seed = { title: string; body: string; due: string; color?: NoteColor; pinned?: boolean };
export function WorkForm({ today, storageKey, create }: { storageKey:string;today: string; create: (s: Seed) => void }) {
  const {notify}=useApp()
 const [personal,setPersonal]=useState<Blueprint[]>(()=>{
  try{const data:unknown=JSON.parse(localStorage.getItem(storageKey)??'[]');return Array.isArray(data)?data.filter(blueprint).map(cleanBlueprint).slice(0,12):[]}catch{return []}
 })
 const blank=(label:string)=>({label,type:'text',choices:'',required:false})
 const defaults:Blueprint[]=templates.map(t=>({...t,fields:t.fields.map(blank),offset:'',rule:''}))
 const catalog=[...defaults,...personal]
 const [index,setIndex]=useState(0),template=catalog[index]
 const [fields,setFields]=useState(()=>template.fields.map(f=>({...f,value:''})))
  const [title, setTitle] = useState(template.title),
    [step, setStep] = useState(''),
    [steps, setSteps] = useState(template.steps),
    [rule, setRule] = useState(''),
    [offset, setOffset] = useState('');
  const update = (i: number, change: Partial<(typeof fields)[number]>) =>
    setFields(fields.map((x, k) => (i === k ? { ...x, ...change } : x)));
  const seed: Seed = {
    title,
    body: [
      ...fields.filter((f) => f.label.trim()).map((f) => f.label.trim() + ': ' + f.value.trim()),
      ...steps.filter((s) => s.trim()).map((s) => '[ ] ' + s.trim()),
    ].join('\n'),
    due: offset ? shift(today, Number(offset)) : '',
    pinned: rule === 'pin',
    color: rule === 'warn' ? 'kuning' : 'putih',
  };
  const pick = (n: number) => {
    const t = catalog[n];
    setIndex(n);
    setTitle(t.title);
    setSteps(t.steps);
    setStep('');
    setFields(t.fields.map(f=>({...f,value:''})));setOffset(t.offset);setRule(t.rule);
  };
  const definition=cleanBlueprint({title,fields,steps,rule,offset})
 const ready=blueprint(definition)
 function persist(next:Blueprint[]){
  try{localStorage.setItem(storageKey,JSON.stringify(next));setPersonal(next);return true}
  catch{notify('Templat belum disimpan. Periksa penyimpanan perangkat.','error');return false}
 }
 function saveTemplate(){
  if(!ready||step.trim())return
  const same=personal.findIndex(t=>t.title.toLowerCase()===definition.title.toLowerCase())
  if(same===-1&&personal.length>=12){notify('Maksimal 12 templat pada perangkat ini.','error');return}
  if(same!==-1&&!window.confirm('Perbarui templat pribadi “'+personal[same].title+'” di perangkat ini?'))return
  const next=same===-1?[...personal,definition]:personal.map((v,i)=>i===same?definition:v)
  if(persist(next)){
   setIndex(defaults.length+(same===-1?next.length-1:same));notify('Struktur templat tersimpan tanpa jawaban.')
  }
 }
 return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if(ready&&!step.trim()&&seed.body.length<=BODY_LIMIT)create(seed);
      }}
    >
      <p className={hint}>
        Pilih templat, sesuaikan isian, lalu periksa kartu sebelum menyimpan. Data masuk ke Catatan saja.
        Mengganti templat mengatur ulang isian.
      </p>
      <Select
        label="Templat kebun"
        value={String(index)}
        options={catalog.map((t, i) => ({ label: (i>=defaults.length?'Pribadi · ':'')+t.title, value: String(i) }))}
        onChange={(e) => {if(!fields.some(f=>f.value.trim())&&!step.trim()&&JSON.stringify(cleanBlueprint(template))===JSON.stringify(definition)||window.confirm('Ganti templat dan kosongkan isian saat ini?'))pick(Number(e.target.value))}}
      />
      <Input
        label="Nama pekerjaan"
        required
        maxLength={200}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      {fields.map((f, i) => (
        <div
          className="grid items-end gap-2 rounded-input bg-canvas p-2 sm:grid-cols-[1fr_8rem_1fr_auto]"
          key={i}
        >
          <Input
            label={'Nama kolom ' + (i + 1)}
            required
            maxLength={60}
            value={f.label}
            onChange={(e) => update(i, { label: e.target.value })}
          />
          <Select
            label="Jenis"
            value={f.type}
            options={[
              { value: 'text', label: 'Teks' },
              { value: 'number', label: 'Angka' },
              { value: 'date', label: 'Tanggal' },{value:'choice',label:'Pilihan'},
            ]}
            onChange={(e) => update(i, { type: e.target.value, value: '' })}
          />
          {f.type==='choice'?<Select label={f.label||'Nilai'} required={f.required} value={f.value} onChange={e=>update(i,{value:e.target.value})} options={[{value:'',label:'Pilih…'},...choices(f.choices).map(x=>({label:x,value:x}))]}/>:<Input
            required={f.required} label={f.label || 'Nilai'}
            type={f.type}
            maxLength={300}
            step={f.type === 'number' ? 'any' : undefined}
            value={f.value}
            onChange={(e) => update(i, { value: e.target.value })}
          />}
          <Button
            variant="ghost"
            aria-label={'Hapus kolom ' + (i + 1)}
            onClick={() => setFields(fields.filter((_, k) => k !== i))}
          >
            Hapus
          </Button>
 <div className="col-span-full flex flex-wrap items-center gap-3">
 <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={f.required} onChange={e=>update(i,{required:e.target.checked})}/>Wajib diisi</label>
 {f.type==='choice'&&<div className="min-w-0 flex-1 basis-48"><Input label={'Pilihan kolom '+(i+1)} placeholder="Baik | Perlu diperiksa" hint="Pisahkan dua pilihan atau lebih dengan tanda |" maxLength={300} value={f.choices} onChange={e=>update(i,{choices:e.target.value,value:''})}/></div>}</div>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        disabled={fields.length >= 12}
        onClick={() => setFields([...fields, {...blank(''),value:''}])}
      >
        + Kolom
      </Button>
      <h3 className="font-semibold">Langkah kerja</h3>
      {steps.map((s, i) => (
        <div className="flex items-center gap-2" key={i}>
          <input
            aria-label={'Langkah ' + (i + 1)}
            className="min-h-11 min-w-0 flex-1 rounded-input border border-line bg-surface px-2"
            value={s}
            maxLength={200}
            onChange={(e) => setSteps(steps.map((v, k) => (k === i ? e.target.value : v)))}
          />
          <Button
            variant="ghost"
            aria-label={'Hapus langkah ' + (i + 1)}
            onClick={() => setSteps(steps.filter((_, k) => k !== i))}
          >
            Hapus
          </Button>
        </div>
      ))}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input label="Langkah baru" value={step} maxLength={200} onChange={(e) => setStep(e.target.value)} />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!step.trim()||steps.length>=30}
          onClick={() => {
            setSteps([...steps, step]);
            setStep('');
          }}
        >
          Tambah langkah
        </Button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Select
          label="Tenggat otomatis"
          value={offset}
          onChange={(e) => setOffset(e.target.value)}
          options={[
            { value: '', label: 'Tanpa tenggat' },
            { value: '0', label: 'Hari ini' },
            { value: '1', label: 'Besok' },
            { value: '7', label: '7 hari lagi' },
          ]}
        />
        <Select
          label="Saat membuat kartu"
          value={rule}
          onChange={(e) => setRule(e.target.value)}
          options={[
            { value: '', label: 'Tanpa aturan' },
            { value: 'pin', label: 'Sematkan otomatis' },
            { value: 'warn', label: 'Tandai kuning' },
          ]}
        />
      </div>
      <div className="rounded-input border border-line p-3">
 <p className={hint}>Templat pribadi menyimpan nama pekerjaan, kolom, pilihan, langkah dan aturan pada perangkat ini. Jawaban tidak ikut. Hindari informasi pribadi dalam struktur.</p>
 <div className="mt-2 flex flex-wrap gap-2">
 <Button size="sm" variant="outline" disabled={!ready||!!step.trim()} onClick={saveTemplate}>Simpan templat pribadi</Button>
 {index>=defaults.length&&<Button size="sm" variant="ghost" onClick={()=>{if(window.confirm('Lupakan templat pribadi ini? Kartu yang pernah dibuat tetap tersimpan.')&&persist(personal.filter(t=>t!==template)))setIndex(defaults.length-1)}}>Lupakan templat</Button>}
 </div></div>
 {!ready&&<p role="alert">Isi nama pekerjaan dan setiap langkah. Gunakan nama kolom berbeda dan setidaknya dua opsi untuk kolom pilihan.</p>}
 {seed.body.length > BODY_LIMIT && <p role="alert">Kurangi isi sampai di bawah 4.000 karakter.</p>}
      {!!step.trim() && <p className={hint}>Tekan Tambah langkah untuk memasukkannya.</p>}
      <Button
        type="submit"
        disabled={
          !ready||!!step.trim() || !title.trim() || seed.body.length > BODY_LIMIT || fields.some((f) => !f.label.trim())
        }
      >
        Periksa kartu
      </Button>
    </form>
  );
}
