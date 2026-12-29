import { columns, byGroup } from '@/domain/workPreferences';
import { useState } from 'react';
import { Button } from '@/components/ui';
import { STAGES } from '@/domain/noteCard';
import { monday, overdue, shift, views, type Entry } from '@/domain/workspace';
import { formatDateShort } from '@/utils/format';

export const panel = 'min-w-0 rounded-card border border-line bg-surface p-3 sm:p-4';
export const control =
  'min-w-0 max-w-full min-h-11 rounded-input border border-line bg-surface px-2 text-sm text-ink';
export const hint = 'text-xs text-ink-secondary';
export function EntryRow({ e, today, pick }: { e: Entry; today: string; pick: (e: Entry) => void }) {
  return (
    <button
      type="button"
      onClick={() => pick(e)}
      className="block w-full min-w-0 rounded-input border border-line bg-surface p-3 text-left text-sm hover:border-forest"
    >
      <span className={hint}>
        {e.kind} · {e.scope}
        {e.pin ? ' · Disematkan' : ''}
      </span>
      <span className="my-1 block font-semibold [overflow-wrap:anywhere]">{e.title}</span>
      <span className={hint + ' block [overflow-wrap:anywhere]'}>
        {e.person} · {e.stage}
      </span>
      <span className={overdue(e, today) ? 'text-xs font-semibold text-status-danger' : hint}>
        {overdue(e, today) ? 'Terlambat · ' : ''}
        {e.due ? formatDateShort(e.due) : 'Tanpa tenggat'}
      </span>
    </button>
  );
}
type Props = { items: Entry[]; today: string; pick: (e: Entry) => void };
export function EntryList({ items, today, pick }: Props) {
  return items.length ? (
    <div className="grid min-w-0 gap-2">
      {items.map((e) => (
        <EntryRow key={e.key} e={e} today={today} pick={pick} />
      ))}
    </div>
  ) : (
    <p className={hint + ' py-3'}>Belum ada item.</p>
  );
}
function Calendar({ items, today, pick }: Props) {
  const [day, setDay] = useState(today),
    first = day.slice(0, 7) + '-01',
    start = monday(first);
  const dated = (d: string) => items.filter((e) => e.due === d);
  const month = (step: number) => setDay(shift(first, step < 0 ? -1 : 32).slice(0, 7) + '-01');
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <Button size="sm" variant="outline" aria-label="Bulan sebelumnya" onClick={() => month(-1)}>
            ‹
          </Button>
          <b>
            {new Date(day).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </b>
          <Button size="sm" variant="outline" aria-label="Bulan berikutnya" onClick={() => month(1)}>
            ›
          </Button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs">
          {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
            <span key={d} className="py-2">
              {d}
            </span>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const d = shift(start, i),
              count = dated(d).length;
            return (
              <button
                key={d}
                type="button"
                aria-label={formatDateShort(d) + ', ' + count + ' tenggat'}
                aria-pressed={day === d}
                onClick={() => setDay(d)}
                className={
                  'min-h-11 rounded-input ' +
                  (day === d
                    ? 'bg-forest text-on-brand'
                    : d === today
                      ? 'border border-forest text-forest'
                      : d.slice(0, 7) !== day.slice(0, 7)
                        ? 'text-ink-muted'
                        : 'hover:bg-canvas')
                }
              >
                {Number(d.slice(-2))}
                <span className="block h-4 font-bold">{count ? '• ' + count : ''}</span>
              </button>
            );
          })}
        </div>
        <Button size="sm" variant="ghost" onClick={() => setDay(today)}>
          Hari ini
        </Button>
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 font-semibold">Tenggat {formatDateShort(day)}</h3>
        <EntryList items={dated(day)} today={today} pick={pick} />
      </div>
    </div>
  );
}
export function WorkViews({ items, today, pick, hidden, view }: { hidden:string[];view: (typeof views)[number] } & Props) {
  const [group,setGroup]=useState<'person'|'stage'|'kind'|'due'>('stage')
 const visible=columns.filter(c=>!hidden.includes(c))
 const [week, setWeek] = useState(monday(today));
  const list = (entries: Entry[]) => <EntryList items={entries} today={today} pick={pick} />;
  const missing = items.filter((e) => !e.due);
  const undated = missing.length ? (
    <details className="mt-4">
      <summary className="cursor-pointer py-2">Tanpa tenggat ({missing.length})</summary>
      {list(missing)}
    </details>
  ) : null;
  if (view === 'Kalender')
    return (
      <>
        <Calendar items={items} today={today} pick={pick} />
        {undated}
      </>
    );
  if (view === 'Linimasa') {
    const days = Array.from({ length: 7 }, (_, i) => shift(week, i));
    const active = items.filter((e) => e.due >= week && (e.from < e.due ? e.from : e.due) <= days[6]);
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setWeek(shift(week, -7))}>
            Sebelumnya
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setWeek(monday(today))}>
            Pekan ini
          </Button>
          <Button size="sm" variant="outline" onClick={() => setWeek(shift(week, 7))}>
            Berikutnya
          </Button>
        </div>
        <p className="my-3 font-semibold">
          {formatDateShort(week)} – {formatDateShort(days[6])}
        </p>
        <div className="grid grid-cols-7 text-center text-xs">
          {days.map((d) => (
            <span key={d} className={today === d ? 'font-bold text-forest' : ''}>
              {Number(d.slice(-2))}
            </span>
          ))}
        </div>
        {active.map((e) => (
          <button
            type="button"
            key={e.key}
            onClick={() => pick(e)}
            className="block w-full border-b border-line py-3 text-left"
          >
            <span className="block text-sm font-medium [overflow-wrap:anywhere]">
              {e.title} · {formatDateShort(e.due)}
            </span>
            <span className={hint}>
              {e.stage} · {e.person}
            </span>
            <span className="mt-2 grid grid-cols-7 gap-1">
              {days.map((d) => (
                <span
                  key={d}
                  className={
                    'h-2 rounded-full ' +
                    ((d >= e.from && d <= e.due) || d === e.due
                      ? overdue(e, today)
                        ? 'bg-status-danger'
                        : 'bg-forest'
                      : 'bg-canvas')
                  }
                />
              ))}
            </span>
          </button>
        ))}
        {!active.length && <p className={hint + ' my-4'}>Tidak ada pekerjaan terjadwal pekan ini.</p>}
        {undated}
      </>
    );
  }
  if (view === 'Daftar') return list(items);
  if (view === 'Tabel')
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[200px] text-left text-sm">
          <thead>
            <tr>
              {['Pekerjaan', ...visible].map((s) => (
                <th className="p-2" key={s}>
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.key} className="border-t border-line">
                <td className="max-w-xs">
                  <button
                    className="min-h-11 p-2 text-left font-semibold text-forest underline [overflow-wrap:anywhere]"
                    onClick={() => pick(e)}
                  >
                    {e.title}
                  </button>
                </td>
                {visible.map(c=><td className="whitespace-nowrap px-2" key={c}>{c==='Sumber'?e.kind:c==='Penulis / pelaksana'?e.person:c==='Status'?e.stage:c==='Tenggat'?(e.due?formatDateShort(e.due):'—'):e.steps?.total?e.steps.done+'/'+e.steps.total:'—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (view === 'Ringkasan') {
    const total = items.length,
      late = items.filter((e) => overdue(e, today));
    return (
      <div className="space-y-3">
        <h3 className="font-semibold">
          {total} item · {late.length} terlambat
        </h3>
        <label className="block">Kelompokkan menurut<select className={control+' ml-1'} value={group} onChange={e=>setGroup(e.target.value as typeof group)}>
 <option value="stage">Status</option><option value="kind">Sumber</option><option value="person">Penulis / pelaksana</option><option value="due">Tenggat</option></select></label>
 {byGroup(items,group).map(([s,entries])=>{
          return (
            <details key={s} className="rounded-input bg-canvas p-3">
              <summary className="cursor-pointer">
                {s} · {entries.length} item {group!=='stage'&&' · '+entries.filter(e=>e.stage===STAGES[2]).length+' selesai'}
                <progress
                  aria-label={s}
                  className="mt-2 block h-2 w-full accent-forest"
                  max={total || 1}
                  value={entries.length}
                />
              </summary>
              {list(entries)}
            </details>
          );
        })}
        {late.length > 0 && (
          <>
            <h3 className="font-semibold">Perlu ditindaklanjuti</h3>
            {list(late)}
          </>
        )}
      </div>
    );
  }
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-3">
      {STAGES.map((s) => {
        const group = items.filter((e) => e.stage === s);
        return (
          <section className="min-w-0 rounded-input bg-canvas p-2" key={s}>
            <h3 className="mb-2 font-semibold">
              {s} · {group.length}
            </h3>
            {list(group)}
          </section>
        );
      })}
    </div>
  );
}
