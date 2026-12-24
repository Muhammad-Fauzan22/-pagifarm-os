import { calculateOutstandingReceivable } from '@/domain/calculations';
import { formatCurrency, formatDateShort } from '@/utils/format';
import type { Customer, Invoice } from '@/types/entities';
import { z } from 'zod';

/** Identitas pembayaran di semua invoice. Bisa diganti Pemilik lewat Pengaturan. */
export const invoiceProfileSchema = z.strictObject({
  bankName: z.string().trim().min(2, 'Isi nama bank.').max(60),
  accountNumber: z.string().trim().regex(/^\d[\d .-]{4,38}\d$/, 'Nomor rekening hanya berisi angka.'),
  accountHolder: z.string().trim().min(2, 'Isi nama pemilik rekening.').max(80),
  contactPhone: z.string().trim().max(30).regex(/^[+\d][\d -]*$|^$/, 'Nomor WhatsApp hanya berisi angka.'),
  signer: z.string().trim().min(2, 'Isi penanda tangan.').max(80),
});
export type InvoiceProfile = z.infer<typeof invoiceProfileSchema>;

/** Dipakai selama Pengaturan belum diisi. Rekening sesuai arahan Muhammad, 23 Desember 2026. */
export const INVOICE_PAYMENT: InvoiceProfile = { bankName: 'Bank Mandiri', accountNumber: '1270007462557', accountHolder: 'Firdaus', contactPhone: '', signer: 'Supervisor Pagi Farm' };

type PaymentAccount = Pick<InvoiceProfile, 'bankName' | 'accountNumber' | 'accountHolder'>;
export function invoicePaymentLines(payment: PaymentAccount = INVOICE_PAYMENT): string[] {
  const shown = (value: string) => value.trim() || '[belum diisi]';
  return [`Bank: ${shown(payment.bankName)}`, `No. rekening: ${shown(payment.accountNumber)}`, `a.n. ${shown(payment.accountHolder)}`];
}

/** Nomor urut per tanggal, contoh PF-261217-002. Nomor yang pernah dipakai tidak diulang. */
export function invoiceNumberFor(date: string, used: string[]): string {
  const prefix = 'PF-' + date.slice(2).replace(/-/g, '') + '-';
  const last = used.reduce((max, n) => n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length)) ? Math.max(max, Number(n.slice(prefix.length))) : max, 0);
  return prefix + String(last + 1).padStart(3, '0');
}

/** Tautan chat WhatsApp dengan pesan siap kirim. Pengguna sendiri yang menekan kirim. */
export function whatsAppLink(phone: string | undefined, text: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^0/, '62').replace(/^8/, '628');
  return /^\d{10,15}$/.test(digits) ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}

/** Tanpa nomor: WhatsApp meminta pengguna memilih orang atau grup tujuannya sendiri. */
export const whatsAppShare = (text: string) => 'https://wa.me/?text=' + encodeURIComponent(text);

/** Pesan pengantar saat invoice dikirim ke pelanggan. */
export const invoiceMessage=(invoice:Invoice,customer?:Customer)=>{const left=calculateOutstandingReceivable(invoice);return [
 `Halo ${customer?.contactPerson||customer?.name||''}, kami dari Pagi Farm.`,
 `Berikut invoice ${invoice.invoiceNumber} senilai ${formatCurrency(invoice.originalAmountIdr)}.`,
 left>0?`Sisa tagihan ${formatCurrency(left)}, jatuh tempo ${formatDateShort(invoice.dueDate)}.`:'Invoice ini sudah lunas.','Terima kasih.'].join('\n');};
