import { describe, expect, it } from 'vitest';
import {
  buildSafeCsv,
  filterRecordsByDateRange,
  sanitizeCsvCell,
} from '../../src/domain/batch5Reporting';

describe('Batch 5 — Safe CSV Export & Inclusive Date Range Filtering', () => {
  it('neutralizes CSV formula injection prefixes and escapes quotes/commas', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+628123')).toBe("'+628123");
    expect(sanitizeCsvCell('@cmd')).toBe("'@cmd");
    expect(sanitizeCsvCell('Pakcoy, "Grade A"')).toBe('"Pakcoy, ""Grade A"""');
    expect(sanitizeCsvCell(null)).toBe('');
  });

  it('builds valid multi-row CSV output with header', () => {
    const csv = buildSafeCsv(
      ['item', 'note'],
      [{ item: 'Pakcoy', note: '=HYPERLINK("http://bad")' }],
    );
    expect(csv.trim().split('\n')).toHaveLength(2);
    expect(csv).toContain("'=HYPERLINK");
  });

  it('filters records inclusively by YYYY-MM-DD range', () => {
    const rows = [
      { id: 1, date: '2026-08-31' },
      { id: 2, date: '2026-09-01' },
      { id: 3, date: '2026-09-30' },
      { id: 4, date: '2026-10-01' },
      { id: 5, date: null },
    ];
    const filtered = filterRecordsByDateRange(rows, '2026-09-01', '2026-09-30');
    expect(filtered.map((r) => r.id)).toEqual([2, 3]);
  });
});
