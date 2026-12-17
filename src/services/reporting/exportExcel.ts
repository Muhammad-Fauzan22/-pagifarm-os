import { downloadBlob } from '@/utils/csv';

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

/**
 * Lazy-load ExcelJS agar tidak membebani bundle awal aplikasi.
 */
export async function exportToExcel(options: ExcelReportOptions): Promise<void> {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PagiFarm OS — Verkanta Digital';
  wb.created = new Date();

  if (options.summaryPairs && options.summaryPairs.length > 0) {
    const sumSheet = wb.addWorksheet('Ringkasan');
    sumSheet.columns = [
      { header: 'Indikator', key: 'label', width: 34 },
      { header: 'Nilai', key: 'value', width: 26 },
    ];
    sumSheet.addRow({ label: options.title, value: '' });
    sumSheet.addRow({ label: options.subtitle, value: '' });
    sumSheet.addRow({ label: '', value: '' });
    sumSheet.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF164B35' } };
    for (const [label, value] of options.summaryPairs) {
      sumSheet.addRow({ label, value });
    }
  }

  const ws = wb.addWorksheet(options.sheetName.slice(0, 31));
  ws.columns = options.columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width ?? 18,
    style: c.numFmt ? { numFmt: c.numFmt } : undefined,
  }));

  // Styled header row
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF164B35' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: options.columns.length },
  };

  for (const row of options.rows) {
    ws.addRow(row);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, options.filename.endsWith('.xlsx') ? options.filename : `${options.filename}.xlsx`);
}
