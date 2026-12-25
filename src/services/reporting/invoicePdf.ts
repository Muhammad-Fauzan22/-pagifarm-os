import { SLOGAN } from '@/domain/brand';
import type { jsPDF as JsPdf } from 'jspdf';
import type { CellDef, RowInput } from 'jspdf-autotable';
import type { InvoiceDocument } from '@/domain/invoiceDocument';
import { formatCurrency } from '@/utils/format';

type Rgb = [number, number, number];
const DARK: Rgb = [9, 98, 47], GREEN: Rgb = [4, 122, 47], CREAM: Rgb = [251, 249, 240], SOFT: Rgb = [231, 243, 231];
const INK: Rgb = [23, 43, 33], MUTED: Rgb = [92, 108, 98], LINE: Rgb = [205, 219, 208];
const M = 15, BOTTOM = 18;

/** PDF A4 vektor: teks dapat dipilih, header tabel berulang, blok total tidak terpotong. */
export async function renderInvoicePdf(model: InvoiceDocument, logo?: string): Promise<JsPdf> {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const width = doc.internal.pageSize.getWidth(), height = doc.internal.pageSize.getHeight(), inner = width - M * 2;
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const font = (size: number, color: Rgb = INK, bold = false) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); };
  const wrap = (text: string, w: number) => doc.splitTextToSize(text, w) as string[];
  let y = 0;
  const ensure = (needed: number) => { if (y + needed > height - BOTTOM) { doc.addPage(); y = 18; } };

  // Kepala dokumen
  doc.setFillColor(...CREAM); doc.rect(0, 0, width, 40, 'F');
  doc.setFillColor(...DARK); doc.rect(0, 40, width, 1.2, 'F');
  doc.setFillColor(249, 221, 70); doc.rect(0, 41.2, width, 0.8, 'F');
  if (logo) doc.addImage(logo, 'PNG', width - M - 28, 5, 28, 29.9);
  font(18, DARK, true); doc.text(model.category, M, 18);
  font(12, GREEN, true); doc.text(model.title, M, 26);
  font(9, MUTED); doc.text('No. ' + model.number, M, 33);
  y = 49;

  if (model.inactive) {
    doc.setFillColor(253, 232, 230); doc.rect(M, y - 5, inner, 9, 'F');
    font(10, [160, 35, 25], true); doc.text('FAKTUR TIDAK AKTIF: ' + model.statusLabel, M + 3, y + 1);
    y += 11;
  }

  // Dua kolom: pelanggan dan data invoice
  const colW = (inner - 8) / 2, top = y;
  const block = (heading: string, rows: [string, string][], x: number) => {
    let at = top;
    font(8.5, GREEN, true); doc.text(heading, x, at); at += 5.5;
    for (const [label, value] of rows) {
      font(9, MUTED); doc.text(label, x, at);
      font(9, INK, label === 'Status bayar'); const lines = wrap(value, colW - 34);
      doc.text(lines, x + 34, at); at += lines.length * 4.2 + 1.2;
    }
    return at;
  };
  y = Math.max(block('Ditagihkan kepada', model.billedTo, M), block('Data invoice', [...model.meta, ['Status bayar', model.statusLabel]], M + colW + 8)) + 3;

  // Rincian item
  const body: RowInput[] = []; let no = 0;
  const band = (content: string, align: 'left' | 'right'): CellDef => ({ content, colSpan: 6, styles: { fillColor: SOFT, textColor: DARK, fontStyle: 'bold', halign: align } });
  for (const section of model.sections) {
    if (section.heading) body.push([band(section.heading, 'left')]);
    for (const row of section.rows) body.push([String(++no), row.detail ? row.name + '\n' + row.detail : row.name, row.unit, row.quantity, row.unitPrice, row.subtotal]);
    if (section.subtotalIdr !== undefined) body.push([band('Total pesanan ' + formatCurrency(section.subtotalIdr), 'right')]);
  }
  if (!no) body.push([{ content: 'Rincian item tidak tersedia untuk faktur ini.', colSpan: 6, styles: { halign: 'center', textColor: MUTED } }]);
  autoTable(doc, {
    startY: y,
    head: [['No', 'Item', 'Satuan', 'Qty', 'Harga', 'Subtotal']],
    body, theme: 'grid', showHead: 'everyPage', rowPageBreak: 'avoid',
    margin: { left: M, right: M, top: 18, bottom: BOTTOM + 2 },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.2, textColor: INK, lineColor: LINE, lineWidth: 0.15, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: DARK, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 11, halign: 'center' }, 2: { cellWidth: 25 }, 3: { cellWidth: 19, halign: 'right' }, 4: { cellWidth: 29, halign: 'right' }, 5: { cellWidth: 32, halign: 'right' } },
    didParseCell: ({ section, column, cell }) => { if (section === 'head' && column.index >= 3) cell.styles.halign = 'right'; },
  });
  y = lastY() + 5;

  // Ringkasan total, selalu utuh dalam satu halaman
  const totalsH = model.totals.reduce((sum, t) => sum + (t.emphasis ? 8.5 : 6.2), 0);
  ensure(totalsH + 4);
  const tx = M + inner - 88;
  for (const total of model.totals) {
    const h = total.emphasis ? 8.5 : 6.2;
    if (total.emphasis) { doc.setFillColor(...SOFT); doc.rect(tx, y, 88, h, 'F'); }
    font(total.emphasis ? 10.5 : 9.5, total.emphasis ? DARK : INK, !!total.emphasis);
    doc.text(total.label, tx + 3, y + h / 2, { baseline: 'middle' });
    doc.text(formatCurrency(total.amountIdr), M + inner - 3, y + h / 2, { align: 'right', baseline: 'middle' });
    y += h;
  }
  y += 8;

  if (model.benefits.length) {
    const cells = model.benefits.map(b => wrap(b, colW - 8)), rows: string[][][] = [];
    for (let i = 0; i < cells.length; i += 2) rows.push(cells.slice(i, i + 2));
    const rowH = (row: string[][]) => Math.max(...row.map(c => c.length)) * 4.2 + 1.8;
    ensure(6 + rowH(rows[0]));
    font(8.5, GREEN, true); doc.text('Fasilitas yang didapat', M, y); y += 6;
    for (const row of rows) {
      ensure(rowH(row));
      row.forEach((lines, i) => {
        const x = M + i * (colW + 8);
        doc.setDrawColor(...GREEN); doc.setLineWidth(0.5); doc.line(x, y - 1.2, x + 1.2, y); doc.line(x + 1.2, y, x + 3.4, y - 2.8);
        font(9); doc.text(lines, x + 6, y);
      });
      y += rowH(row);
    }
    y += 4;
  }

  // Pembayaran dan tanda tangan tetap bersama
  font(9);
  const left = [model.dueLabel, ...model.paymentLines, ...model.notes].filter(Boolean).flatMap(t => wrap(t, inner - 70));
  ensure(Math.max(36, left.length * 4.4 + 8));
  if (left.length) {
    font(8.5, GREEN, true); doc.text('DETAIL PEMBAYARAN', M, y);
    left.forEach((line, i) => { font(9); doc.text(line, M, y + 5.5 + i * 4.4); });
  }
  const sx = M + inner - 55;
  font(9); doc.text('Hormat kami,', sx, y);
  doc.setDrawColor(...MUTED); doc.setLineWidth(0.2); doc.line(sx, y + 25, M + inner, y + 25);
  font(9, INK, true); doc.text(wrap(model.signer, 55), sx, y + 30);

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page); font(7.5, MUTED);
    doc.text(model.number, M, height - 9);
    font(8.5, GREEN); doc.setFont('helvetica', 'italic'); doc.text(SLOGAN, width / 2, height - 9, { align: 'center' }); font(7.5, MUTED);
    doc.text(`Halaman ${page} dari ${pages}`, width - M, height - 9, { align: 'right' });
  }
  doc.setProperties({ title: `${model.title} ${model.number}`, creator: 'PagiFarm OS' });
  return doc;
}
