import { useEffect, useState } from 'react';
import { Button, Input } from './index';
import { isValidDateRange, type DateRange } from '@/domain/dateRange';
import { formatDateShort } from '@/utils/format';

export function DateRangeControls({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  useEffect(() => { setDraft(value); setError(''); }, [value]);
  return (
    <form className="w-full flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={e => {
      e.preventDefault();
      if (!isValidDateRange(draft)) { setError('Tanggal awal harus sebelum atau sama dengan tanggal akhir.'); return; }
      setError(''); onChange(draft);
    }}>
      <Input label="Dari tanggal" type="date" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} required />
      <Input label="Sampai tanggal" type="date" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} required />
      <Button type="submit" className="shrink-0">Terapkan</Button>
      {error ? <p role="alert" className="text-xs text-status-danger">{error}</p> : <span className="sr-only">Periode aktif {formatDateShort(value.start)} sampai {formatDateShort(value.end)}</span>}
    </form>
  );
}

