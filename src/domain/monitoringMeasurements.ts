import { z } from 'zod';
import type { MonitoringLog } from '@/types/entities';
import { getJakartaToday } from '@/utils/format';

export const measurementKeys = [
  'phBefore', 'ppmBefore', 'nutrientAddedMl', 'phUpAddedMl', 'phDownAddedMl', 'phAfter', 'ppmAfter',
] as const;
export type MeasurementKey = typeof measurementKeys[number];
export type MeasurementForm = Record<MeasurementKey, string>;
export const emptyMeasurementForm = (): MeasurementForm => ({
  phBefore: '', ppmBefore: '', nutrientAddedMl: '', phUpAddedMl: '', phDownAddedMl: '', phAfter: '', ppmAfter: '',
});
export const measurementLabels: Record<MeasurementKey, string> = {
  phBefore: 'pH sebelum', ppmBefore: 'PPM sebelum', nutrientAddedMl: 'Penambahan nutrisi (mL)',
  phUpAddedMl: 'pH Up (mL)', phDownAddedMl: 'pH Down (mL)', phAfter: 'pH sesudah', ppmAfter: 'PPM sesudah',
};
const nullablePh = z.number().finite().min(0, 'pH minimal 0.').max(14, 'pH maksimal 14.').nullable();
const nullableQuantity = z.number().finite().min(0, 'Nilai tidak boleh negatif.').max(Number.MAX_SAFE_INTEGER, 'Nilai terlalu besar.').nullable();
export const measurementSchema = z.object({
  phBefore: nullablePh, ppmBefore: nullableQuantity, nutrientAddedMl: nullableQuantity,
  phUpAddedMl: nullableQuantity, phDownAddedMl: nullableQuantity, phAfter: nullablePh, ppmAfter: nullableQuantity,
});
export type MonitoringMeasurements = z.infer<typeof measurementSchema>;

/** Pemeriksaan saat mengetik, dengan aturan yang sama seperti saat disimpan. */
export function measurementProblem(key: MeasurementKey, text: string): string | undefined {
  const s = text.trim();
  if (!s) return undefined;
  if (/^[-\u2212]/.test(s)) return 'Tidak boleh kurang dari 0.';
  // "6," masih sedang diketik, belum tentu salah.
  if (!/^\d+(?:[.,]\d*)?$/.test(s)) return 'Isi angka saja, misalnya ' + (key.startsWith('ph') && !key.endsWith('Ml') ? '6,2.' : '850.');
  if ((key === 'phBefore' || key === 'phAfter') && Number(s.replace(',', '.')) > 14) return 'pH harus 0 sampai 14.';
  return undefined;
}

export function parseMeasurementForm(form: MeasurementForm): MonitoringMeasurements {
  const numbers = Object.fromEntries(measurementKeys.map(key => {
    const s = form[key].trim();
    if (s === '') return [key, null];
    if (!/^\d+(?:[.,]\d+)?$/.test(s)) throw new Error(measurementLabels[key] + ': masukkan angka nol atau positif tanpa pemisah ribuan.');
    return [key, Number(s.replace(',', '.'))];
  }));
  const result = measurementSchema.safeParse(numbers);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error((measurementLabels[issue.path[0] as MeasurementKey] ?? 'Pengukuran') + ': ' + issue.message);
  }
  return result.data;
}

const unknown = 'TIDAK_TERCATAT' as const;
export const emptyMonitoringConditions = () => ({
  pumpCondition: unknown, waterCirculation: unknown, gullyCleanliness: unknown,
  areaCleanliness: unknown, plantCondition: unknown,
});
/** Keterangan sekitar meja, supaya penyebab pH atau PPM bergeser bisa dilihat. Selalu boleh kosong. */
export const surroundingFields = {
  waterTempC: z.number().finite().min(0, 'Suhu air minimal 0 °C.').max(60, 'Suhu air maksimal 60 °C.').nullable().optional(),
  waterAddedL: z.number().finite().min(0, 'Air ditambah tidak boleh negatif.').max(100000).nullable().optional(),
  weather: z.enum(['CERAH', 'BERAWAN', 'HUJAN']).nullable().optional(),
};
export const monitoringV2Schema = measurementSchema.extend({
  /** Diisi HP saat mencatat, supaya catatan yang terkirim dua kali tetap tersimpan satu kali. */
  requestId: z.uuid().optional(),
  /** Jam pencatatan yang sebenarnya, bila catatan baru terkirim belakangan. */
  recordedAt: z.iso.datetime().optional(),
  ...surroundingFields,
  inspectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal tidak valid.').refine(d => {
    const ms = Date.parse(d);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === d && d <= getJakartaToday();
  }, 'Tanggal tidak valid atau berada di masa depan.'),
  shift: z.enum(['PAGI', 'SORE']),
  areaId: z.string().trim().min(1, 'Area wajib dipilih.'),
  pumpCondition: z.enum(['LANCAR', 'TERSUMBAT', 'MATI', 'LAINNYA', unknown]),
  waterCirculation: z.enum(['BAIK', 'LEMAH', 'BERHENTI', unknown]),
  gullyCleanliness: z.enum(['BERSIH', 'PERLU_DIBERSIHKAN', 'KOTOR', unknown]),
  areaCleanliness: z.enum(['BERSIH', 'PERLU_DIBERSIHKAN', 'KOTOR', unknown]),
  plantCondition: z.enum(['SEHAT', 'LAYU_RINGAN', 'STRES', 'SAKIT', unknown]),
  notes: z.string().trim().max(500).optional(),
  pestObservation: z.string().trim().max(300).optional(),
  correctiveAction: z.string().trim().max(500).optional(),
}).strict().refine(v => measurementKeys.some(key => v[key] !== null)
  || Object.keys(emptyMonitoringConditions()).some(key => v[key as keyof ReturnType<typeof emptyMonitoringConditions>] !== unknown)
  || !!(v.notes || v.pestObservation || v.correctiveAction), { message: 'Isi minimal satu hasil pengukuran atau observasi yang benar-benar dicatat.' });
export type MonitoringV2Input = z.infer<typeof monitoringV2Schema>;

const measured = (n: unknown): number | null =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
const ph = (n: unknown): number | null => {
  const value = measured(n);
  return value !== null && value <= 14 ? value : null;
};
// Never infer the phase of the old generic pH/PPM columns. The original
// workbook labels only the after columns explicitly. Preserve that evidence.
export function monitoringReadings(log: MonitoringLog) {
  const versioned = log.measurementVersion === 2;
  // A historical source remains immutable. Explicit corrections override only the
  // corresponding measured phase; the old unspecified reading stays separate.
  const hasCorrection=(key:MeasurementKey)=>log.correctionHistory?.some(c=>Object.prototype.hasOwnProperty.call(c.after,key));
  const reading=(key:MeasurementKey,original:unknown,normalize:(n:unknown)=>number|null)=>normalize(versioned||hasCorrection(key)?log[key]:original);
  return {
    phBefore: reading('phBefore',null,ph),
    ppmBefore: reading('ppmBefore',null,measured),
    nutrientAddedMl: reading('nutrientAddedMl',log.historicalSource?.abMixMl,measured),
    phUpAddedMl: reading('phUpAddedMl',null,measured),
    phDownAddedMl: reading('phDownAddedMl',null,measured),
    phAfter: reading('phAfter',log.historicalSource?.phAfter,ph),
    ppmAfter: reading('ppmAfter',log.historicalSource?.ppmAfter,measured),
    legacyPh: versioned ? null : ph(log.ph),
    legacyPpm: versioned ? null : measured(log.ppm),
  };
}

export function monitoringDelta(before: number | null, after: number | null): number | null {
  return before === null || after === null ? null : Number((after - before).toFixed(8));
}

export function monitoringPhaseDailyTrend(logs: MonitoringLog[]) {
  const fields = ['phBefore', 'ppmBefore', 'phAfter', 'ppmAfter', 'legacyPh', 'legacyPpm'] as const;
  const days = new Map<string, Record<typeof fields[number], {sum: number; count: number}>>();
  for (const log of logs) {
    const readings = monitoringReadings(log);
    const d = days.get(log.inspectionDate) ?? {
      phBefore: {sum:0,count:0}, ppmBefore: {sum:0,count:0}, phAfter: {sum:0,count:0}, ppmAfter: {sum:0,count:0},
      legacyPh: {sum:0,count:0}, legacyPpm: {sum:0,count:0},
    };
    for (const key of fields) {
      const value = readings[key];
      if (value !== null) { d[key].sum += value; d[key].count++; }
    }
    days.set(log.inspectionDate, d);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, row]) => ({
    date,
    phBefore: average(row.phBefore), ppmBefore: average(row.ppmBefore),
    phAfter: average(row.phAfter), ppmAfter: average(row.ppmAfter),
    legacyPh: average(row.legacyPh), legacyPpm: average(row.legacyPpm),
  }));
}
function average(v: {sum: number; count: number}) { return v.count ? Number((v.sum / v.count).toFixed(2)) : null; }

export function monitoringExportValues(log: MonitoringLog) {
  const r = monitoringReadings(log);
  return {
    ...Object.fromEntries(Object.entries(r).map(([k,v]) => [k, v ?? ''])) as Record<keyof typeof r, number | string>,
    deltaPh: monitoringDelta(r.phBefore, r.phAfter) ?? '',
    deltaPpm: monitoringDelta(r.ppmBefore, r.ppmAfter) ?? '',
    corrections: log.correctionHistory?.length ?? 0,
    source: log.historicalSource ? `${log.historicalSource.sheet.trim()} #${log.historicalSource.row}` : log.measurementVersion === 2 ? 'Aplikasi v2' : 'Aplikasi lama (fase tidak tercatat)',
  };
}
