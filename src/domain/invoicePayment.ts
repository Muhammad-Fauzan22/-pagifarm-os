/**
 * Rekening sementara sesuai arahan Muhammad, 23 Desember 2026.
 * Nama bank belum diberikan dan sengaja ditandai kosong. Pindahkan ke Pengaturan pada tahap berikutnya.
 */
export const INVOICE_PAYMENT = { bankName: '', accountNumber: '1200012653841', accountHolder: 'Najwa Ls' };

export function invoicePaymentLines(payment = INVOICE_PAYMENT): string[] {
  return [`Bank: ${payment.bankName || '[belum diisi]'}`, `No. rekening: ${payment.accountNumber}`, `a.n. ${payment.accountHolder}`];
}
