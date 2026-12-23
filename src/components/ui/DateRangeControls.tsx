import { useEffect, useState, type ReactNode } from 'react';
import { Button, Input } from './index';
import { isValidDateRange, type DateRange } from '@/domain/dateRange';
import { formatDateShort } from '@/utils/format';

/** Tanggal, filter tambahan, dan tombol berada di satu baris yang sejajar. */
export function DateRangeControls({ value, onChange, children, actions }: { value: DateRange; onChange: (range: DateRange) => void; children?: ReactNode; actions?: ReactNode }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  useEffect(() => { setDraft(value); setError(''); }, [value]);
  return (
    <form className="pf-filter-row w-full flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end" onSubmit={e => {
      e.preventDefault();
      if (!isValidDateRange(draft)) { setError('Tanggal awal harus sebelum atau sama dengan tanggal akhir.'); return; }
      setError(''); onChange(draft);
    }}>
      <Input label="Dari tanggal" type="date" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })} required />
      <Input label="Sampai tanggal" type="date" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })} required />
      {children}
      <div className="flex gap-2 shrink-0"><Button type="submit" className="flex-1 whitespace-nowrap">Terapkan</Button>{actions}</div>
      {error ? <p role="alert" className="text-xs text-status-danger">{error}</p> : <span className="sr-only">Periode aktif {formatDateShort(value.start)} sampai {formatDateShort(value.end)}</span>}
    </form>
  );
}

