import { MakeList } from './MakeList';
import { filters, conditions, columns, extra, isLens, periods, range, sections, sorts, type Lens } from '@/domain/workPreferences';
import { parseLines } from '@/domain/notebook';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Star,
  Inbox,
  PanelsTopLeft,
  NotebookPen,
  ClipboardList,
  CalendarCheck,
  ArrowUpRight,
} from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { NAV_GROUPS } from '@/app/layouts/navigation';
import { useCanVisit } from '@/app/router/useVisit';
import { db } from '@/repositories/local/db';
import { Button, LoadingState } from '@/components/ui';

import { notificationRead, visibleNotification } from '@/domain/coordination';
import { STAGES } from '@/domain/noteCard';
import {
  activeTasks,
  capture,
  matches,
  monday,
  overdue,
  panels,
  progress,
  shift,
  taskStage,
  views,
  weekItems,
  type Entry,
} from '@/domain/workspace';
import { formatDateShort } from '@/utils/format';
import { noteItem } from './noteItem';
import { NoteLinks } from './NoteLinks';
import { WorkForm, type Seed } from './WorkForm';
import { control, EntryList, hint, panel, WorkViews } from './WorkViews';
type Item = ReturnType<typeof noteItem>;
const icons = [Star, Inbox, PanelsTopLeft, NotebookPen, ClipboardList, CalendarCheck];
const options = (values: readonly string[]) => values.map((v) => <option key={v}>{v}</option>);
const link =
  'inline-flex min-h-11 items-center gap-1 rounded-input px-2 text-sm font-semibold text-forest hover:bg-canvas';
function preference<T>(key: string, fallback: T) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
export function Workspace({
  notes,
  open,
  create,
  today,
  initial,
}: {
  notes: Item[];
  open: (i: Item) => void;
  create: (s: Seed, after?: () => void) => void;
  today: string;
  initial: string;
}) {
  const { can, currentUser: user, notify } = useApp(),
    allowed = useCanVisit(),
    navigate = useNavigate();
  const tasksOk = can('tasks.view'),
    manage = can('tasks.manage');
  const source = useLiveQuery(async () => {
    const [staff, tasks, alerts, agenda] = await Promise.all([
      db.staff.toArray(),
      tasksOk ? db.tasks.toArray() : [],
      db.notifications.toArray(),
      db.agendaEvents.toArray(),
    ]);
    return {
      staff,
      tasks: activeTasks(tasks, user.id, manage),
      alerts: alerts.filter((n) => visibleNotification(n, user, staff) && !notificationRead(n, user.id)),
      agenda: agenda.filter(
        (e) => !e.cancelledAt && !e.source && (e.category !== 'PERSONAL' || e.creatorId === user.id),
      ),
    };
  }, [user.id, user.role, tasksOk, manage]);
  const base = 'pf-work-1-' + user.id;
  const [weekOffset,setWeekOffset]=useState(0), week=shift(monday(today),weekOffset*7);
  const store = (suffix: string, value: unknown) => {
    try {
      localStorage.setItem(base + suffix, JSON.stringify(value));return true;
    } catch {
      notify('Pilihan hanya berlaku selama halaman ini terbuka.', 'error');return false;
    }
  };
  const [stars, setStars] = useState<string[]>(() => {
    const v = preference(base + 'stars', []);
    return Array.isArray(v) ? v : [];
  });
  const readGoal=(w:string)=>String(Number(preference(base+w,0))||'')
 const [goal,setGoal]=useState(()=>readGoal(week))
 const changeWeek=(offset:number)=>{setWeekOffset(offset);setGoal(readGoal(shift(monday(today),offset*7)))}
 const shortcut=filters.find(x=>initial===x.key)
 const [period,setPeriod]=useState<string>(shortcut?.period??periods[0]),[after,setAfter]=useState(''),[before,setBefore]=useState(''),[condition,setCondition]=useState<string>(shortcut?.condition??conditions[0])
 const [hidden,setHidden]=useState<string[]>(['Progres']),[label,setLabel]=useState('')
 const [saved,setSaved]=useState<Lens[]>(()=>{const rows=preference<unknown>(base+'saved',[]);return Array.isArray(rows)?rows.filter(isLens).slice(0,15):[]})

 const [section, setSection] = useState(
    shortcut?2:sections.some(x=>x===initial)?sections.findIndex(x=>x===initial):1,
  );
  const [view, setView] = useState<(typeof views)[number]>(
      () => shortcut ? 'Daftar' : views.find((x) => x === preference(base + 'view', '')) ?? 'Papan',
    ),
    [key, setKey] = useState(''),
    [back, setBack] = useState(1);
  const [formKey, setFormKey] = useState(0);
  const [query, setQuery] = useState(''),
    [kind, setKind] = useState(shortcut?.kind??''),
    [status, setStatus] = useState(shortcut?.status??''),
    [sort, setSort] = useState('Tenggat terdekat'),
    [quick, setQuick] = useState('');
  const [find, setFind] = useState(''),
    [detailFind, setDetailFind] = useState('');
  const bounds=range(period,today,after,before)
 const invalid=!!(bounds[0]&&bounds[1]&&bounds[0]>bounds[1])
 const recall=(v:Lens)=>{setView(v.view);store('view',v.view);setQuery('');setStatus(v.status);setKind(v.kind);setSort(v.sort);setHidden(v.hidden);setPeriod(v.period);setAfter(v.after);setBefore(v.before);setCondition(v.condition)}
 const remember=()=>{
  const v={name:label.trim(),view,kind,status,sort,period,condition,hidden,after:bounds[0]&&period==='Rentang tanggal'?after:'',before:period==='Rentang tanggal'?before:''}
  if(!isLens(v)||saved.length>=15||saved.some(x=>x.name.toLowerCase()===v.name.toLowerCase())){notify('Pilih nama berbeda dan periksa rentang tanggal. Maksimal 15 tampilan.','error');return}
  const next=[...saved,v];setSaved(next);setLabel('');if(store('saved',next))notify('Tampilan disimpan di perangkat ini.')
 }
 if (!source) return <LoadingState />;
  const { staff, tasks, alerts, agenda } = source;
  const person = (id: unknown) =>
    id === user.id ? 'Saya' : (staff.find((s) => s.id === id)?.fullName ?? 'Anggota tim');
  const all: Entry[] = [
    ...notes.map(
      (i): Entry => ({
        key: 'n' + i.row.id,
        title: i.name,
        kind: 'Catatan',
        from: String(i.row.values.date),
        due: i.data.due,
        stage: i.data.stage,
        person: person(i.row.values.by),
        summary: i.data.body,attached: !!i.data.links.length,steps:progress(i.data.body),
        scope: i.row.values.shared === 1 ? 'Tim' : 'Pribadi',
        pin: i.row.values.pinned === 1,
        own: i.row.values.by === user.id,
        go: () => open(i),
      }),
    ),
    ...tasks.map(
      (t): Entry => ({
        key: 't' + t.id,
        title: t.title,
        kind: 'Tugas',
        from: t.startDate,
        due: t.dueDate,
        stage: taskStage(t.status),
        person: person(t.assignedToId),
        summary: t.description ?? '',
        scope: t.status === 'MENUNGGU_VERIFIKASI' ? 'Menunggu verifikasi' : t.priority.toLowerCase(),
        pin: false,
        own: t.assignedToId === user.id,
        go: () => navigate('/tugas?buka=' + encodeURIComponent(t.id)),
      }),
    ),
  ].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.title.localeCompare(b.title, 'id'));
  const picked = all.find((e) => e.key === key),
    card = notes.find((i) => 'n' + i.row.id === key);
  const pick = (e: Entry) => {
    setKey(e.key);
    if (section !== 3) setBack(section);
    setSection(3);
    document.getElementById('pf-ruang')?.scrollIntoView({ block: 'start' });
  };
  const list = (items: Entry[]) => (
    <>
      <EntryList items={items.slice(0, 6)} pick={pick} today={today} />
      {items.length > 6 && (
        <details>
          <summary className="cursor-pointer py-3 text-forest">Lihat {items.length - 6} lainnya</summary>
          <EntryList items={items.slice(6)} pick={pick} today={today} />
        </details>
      )}
    </>
  );
  const shown = all.filter((e) => !invalid && matches(e, query, kind, status, today)&&extra(e,bounds,condition));
  if (sort === 'A–Z') shown.sort((a, b) => a.title.localeCompare(b.title, 'id'));
  if (sort === 'Terbaru') shown.sort((a, b) => b.from.localeCompare(a.from));
  const late = all.filter((e) => overdue(e, today)),
    now = all.filter((e) => e.due === today && e.stage !== STAGES[2]);
  const upcoming = all.filter((e) => e.due > today && e.due <= shift(today, 7) && e.stage !== STAGES[2]);
  const roll = weekItems(all, week),
    done = roll.filter((e) => e.stage === STAGES[2]).length;
  const menus = NAV_GROUPS.flatMap((g) =>
    g.items
      .filter((i) => (!i.permission || can(i.permission)) && allowed(i.to))
      .map((i) => ({ ...i, group: g.title })),
  );
  const links = (paths: string[]) =>
    menus
      .filter((m) => paths.includes(m.to))
      .map((m) => (
        <Link key={m.to} className={link} to={m.to}>
          {m.label}
          <ArrowUpRight size={14} />
        </Link>
      ));
  const buckets: [string, string, Entry[]][] = [
    ['Terlambat', 'late', late],
    ['Hari ini', 'today', now],
    ['7 hari ke depan', 'next', upcoming],
  ];
  const prompt = capture(quick, today),
    steps = progress(picked?.summary ?? '');
  return (
    <div id="pf-ruang" className="min-w-0 scroll-mt-20 space-y-3 text-sm text-ink">
      <div className="grid grid-cols-3 gap-1.5 xl:grid-cols-6" role="group" aria-label="Menu ruang kerja">
        {panels.map((s, i) => {
          const Icon = icons[i];
          return (
            <button
              key={s}
              onClick={() => {
                if (i === 3 && section === 3) setKey('');
                setSection(i);
              }}
              aria-pressed={section === i}
              className={
                'flex min-h-12 flex-col items-center justify-center gap-1 rounded-input sm:flex-row border px-1 text-xs font-semibold sm:text-sm ' +
                (section === i
                  ? 'border-forest bg-forest text-on-brand'
                  : 'border-line bg-surface hover:bg-canvas')
              }
            >
              <Icon size={15} />
              {s}
            </button>
          );
        })}
      </div>
      <section className={panel + ' space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{panels[section]}</h2>
          <span className={hint}>{formatDateShort(today)} · WIB</span>
        </div>
        {section === 0 && (
          <>
            <p className={hint}>
              Beri bintang pada menu yang sering dibuka. Pilihan disimpan untuk akun Anda di perangkat ini.
              Gunakan Ctrl atau ⌘ + K untuk mencari dari halaman mana pun.
            </p>
            <div className="flex flex-wrap gap-1">{links(stars)}</div>
            <input
              className={control + ' w-full'}
              type="search"
              aria-label="Cari pintasan"
              placeholder="Cari menu…"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {menus
                .filter((i) => i.label.toLowerCase().includes(find.toLowerCase()))
                .map((m) => {
                  const marked = stars.includes(m.to);
                  return (
                    <div key={m.to} className="flex items-center rounded-input border border-line px-1">
                      <Link className={link + ' flex-1'} to={m.to}>
                        <m.icon className="mr-1 h-4 w-4" />
                        {m.label}
                      </Link>
                      <button
                        aria-label={'Favorit ' + m.label}
                        aria-pressed={marked}
                        className="grid h-11 w-11 place-items-center text-forest"
                        onClick={() => {
                          const next = marked ? stars.filter((t) => t !== m.to) : [...stars, m.to];
                          setStars(next);
                          store('stars', next);
                        }}
                      >
                        <Star size={18} fill={marked ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  );
                })}
            </div>
          </>
        )}
        {section === 1 && (
          <>
            <form
              className="rounded-input bg-forest-surface p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (prompt.title || prompt.body) create(prompt, () => setQuick(''));
              }}
            >
              <label className="font-semibold" htmlFor="tulis-cepat">
                Catat cepat
              </label>
              <div className="my-2 flex flex-wrap gap-2">
                <input
                  autoComplete="off"
                  id="tulis-cepat"
                  className={control + ' w-full flex-auto sm:w-auto sm:flex-1'}
                  maxLength={1000}
                  value={quick}
                  placeholder="Cek pompa A1 /besok"
                  onChange={(e) => setQuick(e.target.value)}
                />
                <Button type="submit" disabled={!prompt.title && !prompt.body}>
                  Tinjau catatan
                </Button>
              </div>
              <p className={hint}>
                {prompt.due
                  ? 'Tenggat ' + formatDateShort(prompt.due) + '.'
                  : 'Akhiri dengan /hari-ini, /besok, /lusa, /minggu-depan atau nama hari berikutnya seperti /senin.'}{' '}
                Pribadi sampai Anda memilih berbagi.
              </p>
            </form>
            <div className="grid grid-cols-3 gap-2">
              {buckets.map(([label, id, group]) => (
                <button
                  type="button"
                  className="rounded-input border border-line p-2 text-xs hover:bg-canvas"
                  key={id}
                  onClick={() => document.getElementById('ruang-' + id)?.scrollIntoView({ block: 'start' })}
                >
                  <b className="block text-xl">{group.length}</b>
                  {label}
                </button>
              ))}
            </div>
            <div className="grid items-start gap-3 lg:grid-cols-3">
              {buckets.map(([label, id, rows]) => (
                <div key={id} className="min-w-0 scroll-mt-24" id={'ruang-' + id}>
                  <h3 className="mb-2 font-semibold">{label}</h3>
                  {list(rows)}
                </div>
              ))}
            </div>
            <details className="border-t border-line py-2">
              <summary className="cursor-pointer font-semibold">
                Belum ada tenggat ({all.filter((e) => !e.due && e.stage !== STAGES[2]).length})
              </summary>
              {list(all.filter((e) => !e.due && e.stage !== STAGES[2]))}
            </details>
            <div className="border-t border-line pt-3">
              <Link to="/notifikasi" className={link}>
                Notifikasi belum dibaca ({alerts.length}) <ArrowUpRight size={16} />
              </Link>
              {alerts
                .slice()
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 4)
                .map((n) => (
                  <p key={n.id} className="break-words p-2">
                    {n.title}
                  </p>
                ))}
            </div>
            {agenda
              .filter((e) => e.date >= today && e.date <= shift(today, 7))
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((e) => (
                <Link
                  key={e.id}
                  className={link + ' block [overflow-wrap:anywhere]'}
                  to={'/?agenda=' + e.date + '#agenda'}
                >
                  {formatDateShort(e.date)} · {e.title}
                </Link>
              ))}
          </>
        )}
        {section === 2 && (
          <>
            <div role="group" aria-label="Bentuk tampilan" className="grid grid-cols-3 gap-1 xl:grid-cols-6">
              {views.map((v) => (
                <button
                  type="button"
                  key={v}
                  aria-pressed={view === v}
                  className={
                    'min-h-11 rounded-input border text-xs font-medium sm:text-sm ' +
                    (view === v
                      ? 'bg-forest-surface text-forest border-forest'
                      : 'bg-surface border-line hover:bg-canvas')
                  }
                  onClick={() => {
                    setView(v);
                    store('view', v);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
 {saved.filter(s=>tasksOk||s.kind!=='Tugas').map(s=><div key={s.name} className="flex min-w-0 max-w-full items-center rounded-input border border-line">
 <button type="button" className="min-h-11 truncate px-3 text-sm font-medium text-forest" onClick={()=>recall(s)}>{s.name}</button>
 <button type="button" className="min-h-11 px-3 text-ink-secondary" aria-label={'Lupakan tampilan '+s.name} onClick={()=>{if(window.confirm('Lupakan tampilan “'+s.name+'” di perangkat ini? Pekerjaan tetap tersimpan.')){const next=saved.filter(x=>x!==s);setSaved(next);store('saved',next)}}}>×</button></div>)}
 </div>
 <div className="grid gap-2 lg:grid-cols-[1fr_2fr]">
              <input
                className={control}
                aria-label="Cari pekerjaan"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari pekerjaan atau orang…"
              />
              <details className="rounded-input border border-line px-3">
                <summary className="cursor-pointer py-3 font-medium text-forest">
                  Filter dan urutan{kind || status || sort !== sorts[0]||period!==periods[0]||condition!==conditions[0] ? ' · aktif' : ''}
                </summary>
                <div className="grid gap-2 pb-3 sm:grid-cols-2 xl:grid-cols-3">
                  <select
                    className={control}
                    aria-label="Sumber"
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <option value="">Semua sumber</option>
                    {options(tasksOk ? ['Catatan', 'Tugas', 'Milik saya'] : ['Catatan', 'Milik saya'])}
                  </select>
                  <select
                    className={control}
                    aria-label="Saring pekerjaan"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="">Semua status</option>
                    {options([...STAGES, 'Terlambat', 'Hari ini', 'Tanpa tenggat', 'Disematkan'])}
                  </select>
                  <select
                    className={control}
                    aria-label="Urutkan"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    {options(sorts)}
                  </select>
 <select className={control} aria-label="Periode tenggat" value={period} onChange={e=>setPeriod(e.target.value)}>{options(periods)}</select>
 <select className={control} aria-label="Isi pekerjaan" value={condition} onChange={e=>setCondition(e.target.value)}>{options(conditions)}</select>
 {period==='Rentang tanggal'&&<div className="col-span-full grid min-w-0 gap-2 sm:grid-cols-2">
 <label className="min-w-0">Dari tanggal<input type="date" className={control+' block w-full'} value={after} onChange={e=>setAfter(e.target.value)}/></label>
 <label className="min-w-0">Sampai tanggal<input type="date" className={control+' block w-full'} value={before} onChange={e=>setBefore(e.target.value)}/></label>
 {invalid&&<p role="alert">Tanggal akhir harus sama dengan atau sesudah tanggal awal.</p>}</div>}
 {view==='Tabel'&&<fieldset className="col-span-full"><legend className="font-semibold">Kolom tabel</legend><div className="flex flex-wrap gap-3">{columns.map(c=><label key={c} className="flex min-h-10 items-center gap-1"><input type="checkbox" checked={!hidden.includes(c)} onChange={e=>setHidden(e.target.checked?hidden.filter(k=>k!==c):[...hidden,c])}/>{c}</label>)}</div></fieldset>}
 <div className="col-span-full space-y-2 border-t border-line pt-3">
 <div className="flex flex-wrap gap-2"><input className={control+' w-full sm:w-auto sm:flex-1'} aria-label="Nama tampilan" placeholder="Misalnya, pekerjaan pekan ini" maxLength={40} value={label} onChange={e=>setLabel(e.target.value)}/>
 <Button size="sm" variant="outline" disabled={!label.trim()||invalid} onClick={remember}>Simpan tampilan</Button></div>
 <p className={hint}>Menyimpan bentuk, filter, kolom dan urutan untuk akun ini di perangkat ini. Kata pencarian tidak disimpan.</p></div>
                </div>
              </details>
            </div>
            {(kind||status||period!==periods[0]||condition!==conditions[0])&&<p className={hint}>{[kind,status,period!==periods[0]?period:'',condition!==conditions[0]?condition:''].filter(Boolean).join(' · ')}</p>}
 <div className="flex items-center justify-between">
              <span className={hint}>
                {shown.length} dari {all.length} item
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setKind('');
                  setStatus('');
                  setSort(sorts[0]);setPeriod(periods[0]);setCondition(conditions[0]);setAfter('');setBefore('');setHidden(['Progres']);
                }}
              >
                Atur ulang
              </Button>
            </div>
            {shown.length ? (
              <>
 <MakeList key={JSON.stringify([query,kind,status,period,condition,after,before])} rows={shown} create={create}/>
 <WorkViews hidden={hidden} items={shown} today={today} view={view} pick={pick} /></>
            ) : (
              <p>Tidak ada item yang cocok.</p>
            )}
          </>
        )}
        {section === 3 &&
          (picked ? (
            <div className="space-y-3 [overflow-wrap:anywhere]">
              <p className={hint}>
                {picked.kind} · {picked.scope} · {picked.person}
              </p>
              <h3 className="text-lg font-semibold">{picked.title}</h3>
              <p>
                {picked.stage} · {picked.due ? 'Tenggat ' + formatDateShort(picked.due) : 'Tanpa tenggat'}
              </p>
              {!!steps.total && (
                <p>
                  {steps.done}/{steps.total} selesai{' '}
                  <progress value={steps.done} max={steps.total} className="accent-forest" />
                </p>
              )}
              <div className="space-y-1 whitespace-pre-wrap">{parseLines(picked.summary).map((l,i)=>l.check?<div key={i} className={'flex gap-2 '+(l.done?'text-ink-secondary line-through':'')}><span aria-label={l.done?'Sudah':'Belum'}>{l.done?'☑':'☐'}</span>{l.text}</div>:l.text.startsWith('## ')?<h4 key={i} className="pt-2 font-bold">{l.text.slice(3)}</h4>:l.text==='────────'?<hr key={i} className="border-line"/>:<p key={i}>{l.text||' '}</p>)}</div>
              {card && <NoteLinks links={card.data.links} />}
              <div className="flex flex-wrap gap-2">
                <Button onClick={picked.go}>{card ? 'Edit kartu' : 'Buka tugas'}</Button>
                {card && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      create({
                        title: String(card.row.values.title),
                        body: card.data.body.replace(/^\[x\]/gm, '[ ]'),
                        due: '',
                      })
                    }
                  >
                    Salin sebagai templat
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => {
                    setKey('');
                    setSection(back);
                  }}
                >
                  Kembali
                </Button>
              </div>
              {card && (
                <p className={hint}>
                  Salinan pribadi hanya mengambil judul dan isi. Centang direset, lampiran dan tenggat tidak
                  ikut.
                </p>
              )}
            </div>
          ) : (
            <>
              <input
                type="search"
                aria-label="Pilih kartu"
                className={control + ' w-full'}
                placeholder="Cari dan buka kartu…"
                value={detailFind}
                onChange={(e) => setDetailFind(e.target.value)}
              />
              {list(all.filter((e) => matches(e, detailFind, '', '', today)))}
            </>
          ))}
        <div hidden={section !== 4}>
          <WorkForm storageKey={base+'templates'} key={formKey} create={(s) => create(s, () => setFormKey((k) => k + 1))} today={today} />
        </div>
        {section === 5 && (
          <>
            <h3 className="font-semibold">
              Pekan {formatDateShort(week)} – {formatDateShort(shift(week, 6))}
 </h3>
 <div className="flex flex-wrap gap-2">
 <Button size="sm" variant="outline" onClick={()=>changeWeek(weekOffset-1)}>Pekan sebelumnya</Button>
 <Button size="sm" variant="ghost" disabled={!weekOffset} onClick={()=>changeWeek(0)}>Pekan ini</Button>
 <Button size="sm" variant="outline" onClick={()=>changeWeek(weekOffset+1)}>Pekan berikutnya</Button>
 </div>
 <div className="grid grid-cols-3 gap-2">{STAGES.map(stage=><div key={stage} className="rounded-input bg-canvas p-2 text-xs"><b className="block text-lg">{roll.filter(x=>x.stage===stage).length}</b>{stage}</div>)}</div>
            <p>
              {done} dari {roll.length} pekerjaan dengan tenggat pada pekan terpilih sudah selesai.
            </p>
            <label className="block">
              Target jumlah selesai
              <input
                className={control + ' ml-2 w-24'}
                type="number"
                min={0}
                max={9999}
                value={goal}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^\d{0,4}$/.test(v)) {
                    setGoal(v);
                    store(week, v);
                  }
                }}
              />
            </label>
            {Number(goal) > 0 && (
              <>
                <progress
                  aria-label="Progres target"
                  value={Math.min(done, Number(goal))}
                  max={Number(goal)}
                  className="h-3 w-full accent-forest"
                />
                <p>
                  {done >= Number(goal)
                    ? 'Target tercapai'
                    : Number(goal) - done + ' lagi untuk mencapai target'}
                </p>
              </>
            )}
            <p className={hint}>
              Target hanya di perangkat ini. Perhitungan mencakup catatan dan tugas yang dapat Anda lihat.
            </p>
            {list(roll.filter((e) => e.stage !== STAGES[2]))}
 <details><summary className="cursor-pointer py-2 font-semibold">Lihat yang selesai ({done})</summary>{list(roll.filter(e=>e.stage===STAGES[2]))}</details>
            <div className="flex flex-wrap gap-2 border-t border-line pt-2">
              {links(['/tugas', '/laporan', '/riwayat-aktivitas', '/pengguna', '/pengaturan'])}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
