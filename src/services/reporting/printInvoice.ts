import { buildInvoiceDocument, type InvoiceDocumentInput } from '@/domain/invoiceDocument';
import { invoicePaymentLines } from '@/domain/invoicePayment';
import { renderInvoicePdf } from './invoicePdf';

async function loadLogo(): Promise<string | undefined> {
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

export async function printInvoice(input: InvoiceDocumentInput): Promise<void> {
  const model = buildInvoiceDocument({ paymentLines: invoicePaymentLines(), ...input });
  const doc = await renderInvoicePdf(model, await loadLogo());
  doc.save(`${model.kind === 'DP' || model.kind === 'PELUNASAN' ? model.kind + '-' : ''}${model.number}.pdf`);
}
