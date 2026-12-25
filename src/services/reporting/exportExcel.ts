import { downloadBlob } from '@/utils/csv';
import type { Cell, Row, Sheet, FileContent } from 'write-excel-file/universal-single-thread';

export interface ExcelColumn {
  header: string;
  key: string;
  width?: number;
  numFmt?: string;
}
export interface ExcelReportOptions {
  filename: string;
  title: string;
  subtitle: string;
  sheetName: string;
  columns: ExcelColumn[];
  rows: Record<string, unknown>[];
  summaryPairs?: Array<[string, string | number]>;
}

const headerCell = (value: string): Cell => ({
  value, type: String, fontWeight: 'bold', textColor: '#FFFFFF',
  backgroundColor: '#09622F', align: 'left', alignVertical: 'center', height: 24,
});

// Explicit scalar types prevent formula/link objects from being interpreted as Excel instructions.
export function reportCell(value: unknown, format?: string): Cell {
  if (value == null || value === '') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Laporan memuat angka tidak valid.');
    return { value, type: Number, format };
  }
  if (typeof value === 'string') return { value, type: String };
  if (typeof value === 'boolean') return { value, type: Boolean };
  throw new Error('Laporan memuat tipe sel tidak didukung.');
}

export function reportSheets(options: ExcelReportOptions): Sheet<FileContent>[] {
  const sheets: Sheet<FileContent>[] = [];
  if (options.summaryPairs?.length) {
    const data: Row[] = [
      [headerCell('Indikator'), headerCell('Nilai')],
      [{ value: options.title, type: String, fontWeight: 'bold', fontSize: 14, textColor: '#09622F' }, null],
      [reportCell(options.subtitle), null],
      [null, null],
      ...options.summaryPairs.map(([label, value]) => [reportCell(label), reportCell(value, '#,##0')]),
    ];
    sheets.push({ sheet: 'Ringkasan', data, columns: [{ width: 34 }, { width: 26 }], stickyRowsCount: 1 });
  }
  const sheetName = options.sheetName.replace(/[\\/:*?[\]]/g, '-').slice(0,31);
  if (!sheetName || (sheets.length && sheetName.toLowerCase() === 'ringkasan')) throw new Error('Nama lembar laporan tidak valid.');
  if (!options.columns.length) throw new Error('Kolom laporan belum tersedia.');
  sheets.push({
    sheet: sheetName,
    data: [options.columns.map(c => headerCell(c.header)), ...options.rows.map(row => options.columns.map(c => reportCell(row[c.key], c.numFmt)))],
    columns: options.columns.map(c => ({ width: c.width ?? 18 })),
    stickyRowsCount: 1,
    autoFilter: { from: { row: 1, column: 1 }, to: { row: options.rows.length + 1, column: options.columns.length } },
  });
  return sheets;
}

/** Lazy, single-threaded XLSX writer; no blob workers or CSP relaxation needed. */
export async function buildExcelReport(options: ExcelReportOptions): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread');
  const buffer = await writeExcelFile(reportSheets(options)).toArrayBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export async function exportToExcel(options: ExcelReportOptions): Promise<void> {
  downloadBlob(await buildExcelReport(options), options.filename.endsWith('.xlsx') ? options.filename : options.filename + '.xlsx');
}
