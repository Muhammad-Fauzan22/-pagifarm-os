import { calculateCashSummary } from '@/domain/calculations';
import type { FinancialAccount, CashTransaction } from '@/types/entities';
import { getJakartaToday } from '@/utils/format';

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
export function cashSummaryForRange(accounts: FinancialAccount[], transactions: CashTransaction[], range: DateRange) {
  if (!isValidDateRange(range)) throw new Error('Periode tidak valid');
  const prior = calculateCashSummary(accounts, transactions.filter(t => isBusinessDate(t.transactionDate) && t.transactionDate < range.start));
  const current = calculateCashSummary(accounts, transactions.filter(t => inDateRange(t.transactionDate, range)));
  return { ...current, openingBalanceIdr: prior.closingBalanceIdr, closingBalanceIdr: prior.closingBalanceIdr + current.netCashMovementIdr };
}
