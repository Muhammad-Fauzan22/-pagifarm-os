import { formatDateLong, getJakartaToday } from '@/utils/format';

export interface PdfReportOptions {
  filename: string;
  title: string;
  periodLabel: string;
  headers: string[];
  rows: (string | number)[][];
  summaryItems?: Array<{ label: string; value: string }>;
  includeSignature?: boolean;
  landscape?: boolean;
}

/**
 * Lazy-load jsPDF dan AutoTable agar bundle awal tetap ringan.
 * Ukuran A4 dengan identitas PagiFarm OS, pengulangan header tabel, dan penomoran halaman.
 */
export async function exportToPdf(options: PdfReportOptions): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableModule = await import('jspdf-autotable');
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({ orientation: options.landscape?'landscape':'portrait', unit: 'mm', format: 'a4' });

  const pageWidth=doc.internal.pageSize.getWidth(),pageHeight=doc.internal.pageSize.getHeight();
  // Brand header
  doc.setFillColor(22, 75, 53);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('PAGIFARM OS', 14, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Sistem Manajemen Kebun Hidroponik Terintegrasi — Bogor, Jawa Barat', 14, 17);

  // Title & meta
  doc.setTextColor(23, 43, 33);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(options.title, 14, 34);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(83, 103, 92);
  doc.text(`Periode: ${options.periodLabel}`, 14, 40);
  doc.text(`Dicetak: ${formatDateLong(getJakartaToday())}`, 14, 45);

  let startY = 51;

  if (options.summaryItems && options.summaryItems.length > 0) {
    doc.setDrawColor(224, 231, 226);
    doc.setFillColor(247, 249, 246);
    doc.roundedRect(14, startY, pageWidth-28, 16, 2, 2, 'FD');
    const colW = (pageWidth-28) / Math.min(options.summaryItems.length, 4);
    options.summaryItems.slice(0, 4).forEach((item, idx) => {
      const x = 18 + idx * colW;
      doc.setFontSize(7.5);
      doc.setTextColor(104, 121, 112);
      doc.text(item.label, x, startY + 6);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(22, 75, 53);
      doc.text(item.value, x, startY + 12);
      doc.setFont('helvetica', 'normal');
    });
    startY += 22;
  }

  autoTable(doc, {
    startY,
    head: [options.headers],
    body: options.rows.map((r) => r.map((c) => String(c))),
    margin: { left: 14, right: 14, bottom: 20 },
    styles: {
      fontSize: options.landscape?7:8,
      cellPadding: options.landscape?1.5:2.5,
      textColor: [23, 43, 33],
      lineColor: [224, 231, 226],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [22, 75, 53],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [247, 249, 246],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(104, 121, 112);
      doc.text(
        `PagiFarm OS · Halaman ${data.pageNumber} dari ${pageCount}`,
        14,
        pageHeight-7
      );
      doc.text('Dikembangkan oleh Verkanta Digital', pageWidth-14, pageHeight-7, { align: 'right' });
    },
  });

  if (options.includeSignature) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 200;
    if (finalY < 245) {
      doc.setFontSize(8.5);
      doc.setTextColor(83, 103, 92);
      doc.text('Mengetahui,', 150, finalY + 14);
      doc.line(142, finalY + 32, 192, finalY + 32);
      doc.text('Pemilik / Manajer', 150, finalY + 37);
    }
  }

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
