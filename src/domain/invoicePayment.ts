/**
 * Rekening sementara sesuai arahan Muhammad, 23 Desember 2026.
 * Pindahkan ke Pengaturan pada tahap berikutnya.
 */
export const INVOICE_PAYMENT = { bankName: 'Bank Mandiri', accountNumber: '1200012653841', accountHolder: 'Najwa Ls' };

export function invoicePaymentLines(payment = INVOICE_PAYMENT): string[] {
  return [`Bank: ${payment.bankName || '[belum diisi]'}`, `No. rekening: ${payment.accountNumber}`, `a.n. ${payment.accountHolder}`];
}
