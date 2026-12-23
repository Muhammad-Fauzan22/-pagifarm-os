// Contoh PDF sintetis: npx esbuild scripts/qa/invoice-samples.ts --bundle --platform=node --format=esm --packages=external --tsconfig=tsconfig.app.json --outfile=node_modules/.cache/invoice-samples.mjs && node node_modules/.cache/invoice-samples.mjs <folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildInvoiceDocument, type InvoiceDocumentInput } from '@/domain/invoiceDocument';
import { invoicePaymentLines } from '@/domain/invoicePayment';
import { renderInvoicePdf } from '@/services/reporting/invoicePdf';
import { grouped, manyItems, sale, training } from '../../tests/fixtures/invoices';

const out = process.argv[2] ?? 'contoh-invoice';
const logo = 'data:image/png;base64,' + readFileSync('public/assets/invoice-logo.png').toString('base64');
const paymentLines = invoicePaymentLines();
const samples: Record<string, InvoiceDocumentInput> = {
  '1-penjualan': sale(), '2-booking': training('PEMESANAN'), '3-dp': training('DP'), '4-pelunasan': training('PELUNASAN', 500000), '5-gabungan': grouped(), '6-uji-100-item': manyItems(100),
};
mkdirSync(out, { recursive: true });
for (const [name, input] of Object.entries(samples)) {
  const doc = await renderInvoicePdf(buildInvoiceDocument({ ...input, paymentLines }), logo);
  writeFileSync(`${out}/${name}.pdf`, Buffer.from(doc.output('arraybuffer')));
  console.log(name, doc.getNumberOfPages(), 'halaman');
}
