import { calculateCashSummary } from '@/domain/calculations';
import type { FinancialAccount, CashTransaction } from '@/types/entities';
import { formatDateShort, getJakartaToday } from '@/utils/format';

export interface DateRange { start: string; end: string }
export function isBusinessDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const dt = new Date(value + 'T00:00:00Z');
  return Number.isFinite(dt.getTime()) && dt.toISOString().slice(0, 10) === value;
}
export function isValidDateRange(range: DateRange): boolean {
  return isBusinessDate(range.start) && isBusinessDate(range.end) && range.start <= range.end;
}
export function inDateRange(date: string | null | undefined, range: DateRange): boolean {
  return !!date && isBusinessDate(date) && isValidDateRange(range) && date >= range.start && date <= range.end;
}
export function jakartaDateOfTimestamp(value: string): string | null {
  const dt = new Date(value);
  return Number.isFinite(dt.getTime()) ? getJakartaToday(dt) : null;
}
export function monthToDate(today: string = getJakartaToday()): DateRange {
  return { start: today.slice(0, 7) + '-01', end: today };
}

/** Saldo awal berdasarkan saldo pembuka buku + transaksi disetujui sebelum periode. */
/** Saldo awal selalu dihitung dari semua transaksi sebelum periode, juga saat hanya satu akun yang dilihat. */
export function cashSummaryForRange(accounts: FinancialAccount[], transactions: CashTransaction[], range: DateRange, accountId?: string) {
  if (!isValidDateRange(range)) throw new Error('Periode tidak valid');
  const prior = calculateCashSummary(accounts, transactions.filter(t => isBusinessDate(t.transactionDate) && t.transactionDate < range.start), accountId);
  const current = calculateCashSummary(accounts, transactions.filter(t => inDateRange(t.transactionDate, range)), accountId);
  return { ...current, openingBalanceIdr: prior.closingBalanceIdr, closingBalanceIdr: prior.closingBalanceIdr + current.netCashMovementIdr };
}

/** Pilihan "Semua tanggal": rentang sangat lebar sehingga semua perhitungan memakai jalur yang sama. */
export const ALL_DATES: DateRange = { start: '1900-01-01', end: '2999-12-31' };
/** Periode yang dibawa tautan dari halaman lain, supaya isi halaman tujuan sama dengan angka yang diklik. */
export function rangeFromUrl(search: string = window.location.search): DateRange | null {
  const p = new URLSearchParams(search), range = { start: p.get('dari') ?? '', end: p.get('sampai') ?? '' };
  return isValidDateRange(range) ? range : null;
}
export const withRange = (to: string, range: DateRange) => isAllDates(range) ? to : `${to}${to.includes('?') ? '&' : '?'}dari=${range.start}&sampai=${range.end}`;
export const isAllDates = (r: DateRange) => r.start === ALL_DATES.start && r.end === ALL_DATES.end;
export const rangeLabel = (r: DateRange) => isAllDates(r) ? 'Semua tanggal' : r.start === r.end ? formatDateShort(r.start) : `${formatDateShort(r.start)} – ${formatDateShort(r.end)}`;
const shiftDays = (date: string, days: number) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
export function datePresets(today: string = getJakartaToday(), future = false): { label: string; range: DateRange }[] {
  if (future) {
    const from = today.slice(0, 7) + '-01', [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
    const monthEnd = (n: number) => new Date(Date.UTC(y, m + n, 0)).toISOString().slice(0, 10), next = shiftDays(monthEnd(0), 1);
    return [
      { label: 'Sudah lewat', range: { start: ALL_DATES.start, end: shiftDays(today, -1) } },
      { label: 'Hari ini', range: { start: today, end: today } },
      { label: '7 hari ke depan', range: { start: today, end: shiftDays(today, 6) } },
      { label: '30 hari ke depan', range: { start: today, end: shiftDays(today, 29) } },
      { label: 'Bulan ini', range: { start: from, end: monthEnd(0) } },
      { label: 'Bulan depan', range: { start: next, end: monthEnd(1) } },
      { label: 'Semua tanggal', range: ALL_DATES },
    ];
  }
  const month = today.slice(0, 7) + '-01', lastMonthEnd = shiftDays(month, -1);
  return [
    { label: 'Hari ini', range: { start: today, end: today } },
    { label: '7 hari terakhir', range: { start: shiftDays(today, -6), end: today } },
    { label: '30 hari terakhir', range: { start: shiftDays(today, -29), end: today } },
    { label: 'Bulan ini', range: { start: month, end: today } },
    { label: 'Bulan lalu', range: { start: lastMonthEnd.slice(0, 7) + '-01', end: lastMonthEnd } },
    { label: 'Tahun ini', range: { start: today.slice(0, 4) + '-01-01', end: today } },
    { label: 'Semua tanggal', range: ALL_DATES },
  ];
}
/** Tanggal kalender WIB dari tanggal biasa maupun cap waktu. */
export const dayOf = (value: string | null | undefined): string | null => !value ? null : value.length <= 10 ? value : jakartaDateOfTimestamp(value);
