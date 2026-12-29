import { useState } from 'react';
import { Button, Input, Select } from '@/components/ui';
import { shift, templates } from '@/domain/workspace';
import type { NoteColor } from '@/domain/notebook';
import { BODY_LIMIT } from '@/domain/noteCard';
import { hint } from './WorkViews';
export type Seed = { title: string; body: string; due: string; color?: NoteColor; pinned?: boolean };
export function WorkForm({ today, create }: { today: string; create: (s: Seed) => void }) {
  const [index, setIndex] = useState(0),
    template = templates[index];
  const [fields, setFields] = useState(() =>
    template.fields.map((label) => ({ label, value: '', type: 'text' })),
  );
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
    const t = templates[n];
    setIndex(n);
    setTitle(t.title);
    setSteps(t.steps);
    setStep('');
    setFields(t.fields.map((label) => ({ label, value: '', type: 'text' })));
  };
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        create(seed);
      }}
    >
      <p className={hint}>
        Pilih templat, sesuaikan isian, lalu periksa kartu sebelum menyimpan. Data masuk ke Catatan saja.
        Mengganti templat mengatur ulang isian.
      </p>
      <Select
        label="Templat kebun"
        value={String(index)}
        options={templates.map((t, i) => ({ label: t.title, value: String(i) }))}
        onChange={(e) => pick(Number(e.target.value))}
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
              { value: 'date', label: 'Tanggal' },
            ]}
            onChange={(e) => update(i, { type: e.target.value, value: '' })}
          />
          <Input
            label={f.label || 'Nilai'}
            type={f.type}
            maxLength={300}
            step={f.type === 'number' ? 'any' : undefined}
            value={f.value}
            onChange={(e) => update(i, { value: e.target.value })}
          />
          <Button
            variant="ghost"
            aria-label={'Hapus kolom ' + (i + 1)}
            onClick={() => setFields(fields.filter((_, k) => k !== i))}
          >
            Hapus
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        disabled={fields.length >= 12}
        onClick={() => setFields([...fields, { label: '', value: '', type: 'text' }])}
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
          disabled={!step.trim()}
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
      {seed.body.length > BODY_LIMIT && <p role="alert">Kurangi isi sampai di bawah 4.000 karakter.</p>}
      {!!step.trim() && <p className={hint}>Tekan Tambah langkah untuk memasukkannya.</p>}
      <Button
        type="submit"
        disabled={
          !!step.trim() || !title.trim() || seed.body.length > BODY_LIMIT || fields.some((f) => !f.label.trim())
        }
      >
        Periksa kartu
      </Button>
    </form>
  );
}
