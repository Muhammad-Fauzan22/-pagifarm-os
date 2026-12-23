// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildInvoiceDocument, defaultTrainingKind, type InvoiceDocument } from '@/domain/invoiceDocument';
import { invoicePaymentLines } from '@/domain/invoicePayment';
import { renderInvoicePdf } from '@/services/reporting/invoicePdf';
import { grouped, invoice, manyItems, sale, training } from '../fixtures/invoices';

const amount = (d: InvoiceDocument, label: string) => d.totals.find(t => t.label === label)?.amountIdr;
const rows = (d: InvoiceDocument) => d.sections.flatMap(s => s.rows);

describe('model dokumen invoice', () => {
  it('menghitung pack, berat, pembayaran dan sisa dari transaksi resmi', () => {
    const d = buildInvoiceDocument(sale());
    expect(rows(d)[0]).toMatchObject({ unit: 'pack 250 g', quantity: '83', detail: 'Berat total 20,75 kg' });
    expect(amount(d, 'Total tagihan')).toBe(373500);
    expect(amount(d, 'Sudah dibayar')).toBe(-300000);
    expect(amount(d, 'Sisa tagihan')).toBe(73500);
    expect(d.statusLabel).toBe('Dibayar sebagian');
  });
  it('mengisi rincian booking yang sebelumnya kosong', () => {
    const d = buildInvoiceDocument(training('PEMESANAN'));
    expect(rows(d)).toHaveLength(1);
    expect(rows(d)[0]).toMatchObject({ name: 'Outing Class Hidroponik', quantity: '30', unit: 'peserta' });
    expect(d.benefits).toContain('Snack');
    expect(amount(d, 'Selisih dengan rincian')).toBeUndefined();
  });
  it('membedakan tagihan DP dan pelunasan tanpa mengubah total', () => {
    const dp = buildInvoiceDocument(training('DP'));
    expect([amount(dp, 'Total tagihan'), amount(dp, 'DP yang harus dibayar'), amount(dp, 'Sisa setelah DP')]).toEqual([1500000, 500000, 1000000]);
    expect(dp.dueLabel).toContain('20 Desember 2026');
    const settled = buildInvoiceDocument(training('PELUNASAN', 500000));
    expect([amount(settled, 'Total tagihan'), amount(settled, 'Sisa tagihan')]).toEqual([1500000, 1000000]);
    expect(defaultTrainingKind(training(undefined).invoice)).toBe('PEMESANAN');
    expect(defaultTrainingKind(training(undefined, 500000).invoice)).toBe('PELUNASAN');
  });
  it('menjumlahkan faktur gabungan, diskon dan ongkir sama dengan total resmi', () => {
    const input = grouped(), d = buildInvoiceDocument(input);
    expect(d.sections).toHaveLength(3);
    expect(amount(d, 'Diskon')).toBe(-25000);
    expect(amount(d, 'Ongkos kirim')).toBe(55000);
    expect(d.sections.reduce((n, s) => n + s.subtotalIdr!, 0)).toBe(input.invoice.originalAmountIdr);
    expect(amount(d, 'Selisih dengan rincian')).toBeUndefined();
  });
  it('menampilkan selisih, faktur tidak aktif, dan menolak event yang salah', () => {
    const d = buildInvoiceDocument({ ...sale(0), invoice: invoice({ originalAmountIdr: 370000, billingCancelled: true }) });
    expect(amount(d, 'Selisih dengan rincian')).toBe(-3500);
    expect([d.inactive, d.statusLabel, amount(d, 'Sisa tagihan')]).toEqual([true, 'Dibatalkan', 0]);
    expect(() => buildInvoiceDocument({ ...training('DP'), event: { ...training('DP').event!, id: 'lain' } })).toThrow('tidak sesuai');
  });
  it('mencantumkan rekening hanya selama masih ada tagihan', () => {
    const paymentLines = invoicePaymentLines({ bankName: '', accountNumber: '000', accountHolder: 'Contoh' });
    expect(buildInvoiceDocument({ ...sale(0), paymentLines }).paymentLines).toEqual(['Bank: [belum diisi]', 'No. rekening: 000', 'a.n. Contoh']);
    expect(buildInvoiceDocument({ ...sale(373500), paymentLines }).paymentLines).toEqual([]);
  });
  it('tidak mengubah data transaksi sumber', () => {
    const input = grouped(), before = structuredClone(input);
    buildInvoiceDocument(input);
    expect(input).toEqual(before);
  });
});

describe('PDF invoice A4', () => {
  it.each([[1, 1], [25, 2], [100, 5]])('membuat %i item tanpa halaman berlebih', async (n, max) => {
    const doc = await renderInvoicePdf(buildInvoiceDocument(manyItems(n)));
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(210);
    expect(Math.round(doc.internal.pageSize.getHeight())).toBe(297);
    expect(doc.getNumberOfPages()).toBeLessThanOrEqual(max);
    if (n === 100) expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });
});
