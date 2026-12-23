/**
 * PagiFarm OS V3 — Batch 5: Filter Tanggal Global, Sanitasi CSV & Ekspor Aman
 */

/**
 * Mencegah CSV Formula Injection saat file dibuka di Excel / Google Sheets.
 * Setiap nilai teks yang diawali =, +, -, @, tab, atau CR akan diberi prefiks kutip tunggal.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSafeCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const headerLine = headers.map(sanitizeCsvCell).join(',');
  const bodyLines = rows.map((row) => headers.map((h) => sanitizeCsvCell(row[h])).join(','));
  return [headerLine, ...bodyLines].join('\n') + '\n';
}

/**
 * Filter inklusif rentang tanggal YYYY-MM-DD (`Dari` – `Sampai`) untuk semua laporan & grafik.
 */
export function filterRecordsByDateRange<T extends { date?: string | null }>(
  records: T[],
  fromDate?: string | null,
  toDate?: string | null,
): T[] {
  const from = fromDate?.trim() || null;
  const to = toDate?.trim() || null;

  return records.filter((rec) => {
    const d = rec.date?.trim().slice(0, 10);
    if (!d) return false;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
}
