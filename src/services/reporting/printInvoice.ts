import { buildInvoiceDocument, type InvoiceDocument, type InvoiceDocumentInput } from '@/domain/invoiceDocument';
import { db } from '@/repositories/local/db';
import { INVOICE_PAYMENT, invoicePaymentLines } from '@/domain/invoicePayment';
import { renderInvoicePdf } from './invoicePdf';

export async function loadLogo(): Promise<string | undefined> {
  try {
    const response = await fetch('/assets/invoice-logo.png');
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return undefined;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch { return undefined; } // Invoice tetap bisa dicetak tanpa logo.
}

export async function loadInvoiceModel(input: InvoiceDocumentInput) {
  const profile = (await db.settings.toCollection().first())?.invoiceProfile ?? INVOICE_PAYMENT;
  return buildInvoiceDocument({ paymentLines: invoicePaymentLines(profile), signer: profile.signer, contactPhone: profile.contactPhone, ...input });
}
const fileName = (model: InvoiceDocument, extension: string) => `${model.kind === 'DP' || model.kind === 'PELUNASAN' ? model.kind + '-' : ''}${model.number}.${extension}`;
export async function invoicePdfFile(model: InvoiceDocument): Promise<File> {
  return new File([(await renderInvoicePdf(model, await loadLogo())).output('blob')], fileName(model, 'pdf'), { type: 'application/pdf' });
}
export async function invoiceDocxFile(model: InvoiceDocument): Promise<File> {
  const { renderInvoiceDocx } = await import('./invoiceDocx');
  return new File([renderInvoiceDocx(model, await loadLogo()) as BlobPart], fileName(model, 'docx'), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
async function makeInvoice(input: InvoiceDocumentInput) {
  const model = await loadInvoiceModel(input);
  return { doc: await renderInvoicePdf(model, await loadLogo()), name: fileName(model, 'pdf') };
}

export async function printInvoice(input: InvoiceDocumentInput): Promise<void> {
  const { doc, name } = await makeInvoice(input);
  doc.save(name);
}

/** Berkas PDF untuk dibagikan, misalnya ke WhatsApp. */
export async function createInvoicePdf(input: InvoiceDocumentInput): Promise<File> {
  const { doc, name } = await makeInvoice(input);
  return new File([doc.output('blob')], name, { type: 'application/pdf' });
}
