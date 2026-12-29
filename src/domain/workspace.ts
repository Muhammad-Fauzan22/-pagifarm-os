import { STAGES, type Stage } from './noteCard';
import { parseLines } from './notebook';
import type { FarmTask } from '@/types/entities';

export const panels = ['Pintasan', 'Kotak masuk', 'Tampilan', 'Detail', 'Formulir', 'Rencana'] as const;
export const views = ['Papan', 'Daftar', 'Tabel', 'Kalender', 'Linimasa', 'Ringkasan'] as const;
export type Entry = {
  key: string;
  title: string;
  kind: 'Catatan' | 'Tugas';
  from: string;
  due: string;
  stage: Stage;
  person: string;
  summary: string;
  scope: string;
  attached?: boolean;
  steps?: {done:number;total:number};
  pin: boolean;
  own: boolean;
  go: () => void;
};
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day + 'T00:00:00Z') + 86400000 * n).toISOString().slice(0, 10);
export const monday = (day: string) => shift(day, -((new Date(day).getUTCDay() + 6) % 7));
export const overdue = (e: Entry, today: string) => !!e.due && e.due < today && e.stage !== STAGES[2];
export const activeTasks = (tasks: FarmTask[], id: string, manage: boolean) =>
  tasks.filter((t) => t.status !== 'DIBATALKAN' && (manage || t.assignedToId === id));
export const taskStage = (status: FarmTask['status']) =>
  status === 'SELESAI' ? STAGES[2] : status === 'BELUM_DIKERJAKAN' ? STAGES[0] : STAGES[1];
export const templates = [
  {
    title: 'Pemeriksaan instalasi',
    fields: ['Blok atau meja', 'Temuan'],
    steps: ['Periksa aliran air', 'Periksa pompa dan sambungan', 'Catat tindak lanjut'],
  },
  {
    title: 'Persiapan panen',
    fields: ['Komoditas', 'Lokasi'],
    steps: ['Konfirmasi kebutuhan pembeli', 'Siapkan wadah dan timbangan', 'Catat hasil di Realisasi Panen'],
  },
  {
    title: 'Konsultasi kebun',
    fields: ['Kebutuhan', 'Luas lahan', 'Target pasar'],
    steps: ['Jadwalkan survei', 'Susun rancangan bertahap', 'Tinjau penawaran'],
  },
  {
    title: 'Serah terima pekerjaan',
    fields: ['Pekerjaan', 'Penanggung jawab'],
    steps: ['Periksa hasil', 'Lampirkan bukti', 'Konfirmasi penerimaan'],
  },
  { title: 'Formulir kosong', fields: [], steps: [] },
];
export function capture(text: string, today: string) {
  const token = text
    .trim()
    .match(/(?:^|\s)\/(besok|hari-ini|minggu-depan|lusa|senin|selasa|rabu|kamis|jumat|sabtu|minggu)$/i)?.[1]
    ?.toLowerCase();
  const weekday=['minggu','senin','selasa','rabu','kamis','jumat','sabtu'].indexOf(token??'');
  const delta=weekday>=0?((weekday-new Date(today).getUTCDay()+7)%7||7):token==='besok'?1:token==='lusa'?2:token==='hari-ini'?0:7;
  const due = token ? shift(today,delta) : '';
  const title = token
    ? text
        .trim()
        .slice(0, -token.length - 1)
        .trim()
    : text.trim();
  return { title: title.length <= 200 ? title : '', body: title.length > 200 ? title : '', due };
}
export function progress(body: string) {
  const checks = parseLines(body).filter((l) => l.check && l.text.trim());
  return { done: checks.filter((l) => l.done).length, total: checks.length };
}
export const weekItems = (items: Entry[], start: string) =>
  items.filter((e) => e.due >= start && e.due <= shift(start, 6));
export function matches(e: Entry, query: string, kind: string, status: string, today: string) {
  if (kind === 'Milik saya' ? !e.own : kind && e.kind !== kind) return false;
  if (
    status === 'Terlambat'
      ? !overdue(e, today)
      : status === 'Hari ini'
        ? e.due !== today || e.stage === STAGES[2]
        : status === 'Tanpa tenggat'
          ? !!e.due
          : status === 'Disematkan'
            ? !e.pin
            : status && status !== e.stage
  )
    return false;
  const all = [e.title, e.person, e.summary, e.scope, e.due, e.stage].join(' ').toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((w) => all.includes(w));
}
