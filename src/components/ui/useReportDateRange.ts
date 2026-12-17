import { useState } from 'react';
import { isValidDateRange, monthToDate, type DateRange } from '@/domain/dateRange';

// Pilihan periode tetap konsisten saat berpindah Dashboard ↔ Laporan.
const RANGE_KEY = 'pagifarm:report-range';
export function useReportDateRange(): [DateRange, (range: DateRange) => void] {
  const [range, setRange] = useState<DateRange>(() => {
    try {
      const stored = sessionStorage.getItem(RANGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as DateRange;
        if (parsed && isValidDateRange(parsed)) return parsed;
      }
    } catch { /* penyimpanan tidak tersedia */ }
    return monthToDate();
  });
  return [range, next => {
    if (!isValidDateRange(next)) return;
    setRange(next);
    try { sessionStorage.setItem(RANGE_KEY, JSON.stringify(next)); } catch { /* tetap berfungsi */ }
  }];
}
