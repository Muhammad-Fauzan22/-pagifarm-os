import type { Customer, Invoice, SalesOrder, SalesOrderItem, TrainingEvent } from '@/types/entities';
import { calculateOutstandingReceivable } from '@/domain/calculations';
import { bookingTotal } from '@/domain/commercialWorkflow';
import { formatCurrency, formatDateLong, formatNumber } from '@/utils/format';

export type InvoiceDocumentKind = 'PENJUALAN' | 'GABUNGAN' | 'PEMESANAN' | 'DP' | 'PELUNASAN';
export type TrainingInvoiceKind = Extract<InvoiceDocumentKind, 'PEMESANAN' | 'DP' | 'PELUNASAN'>;

export interface InvoiceDocumentRow { name: string; detail?: string; unit: string; quantity: string; unitPrice: string; subtotal: string }
export interface InvoiceDocumentSection { heading?: string; rows: InvoiceDocumentRow[]; subtotalIdr?: number }
export interface InvoiceDocumentTotal { label: string; amountIdr: number; emphasis?: boolean }
/** Satu model untuk seluruh format keluaran. Semua angka berasal dari transaksi resmi. */
export interface InvoiceDocument {
  kind: InvoiceDocumentKind;
  category: string;
  title: string;
  number: string;
  statusLabel: string;
  inactive: boolean;
  meta: [string, string][];
  billedTo: [string, string][];
  sections: InvoiceDocumentSection[];
  totals: InvoiceDocumentTotal[];
  benefits: string[];
  dueLabel: string;
  notes: string[];
  /** Diisi hanya dari data resmi; jangan menebak rekening. */
  paymentLines: string[];
  signer: string;
}
export interface InvoiceDocumentInput {
  invoice: Invoice;
  customer?: Customer;
  orders?: SalesOrder[];
  event?: TrainingEvent;
  kind?: TrainingInvoiceKind;
  paymentLines?: string[];
  signer?: string;
  contactPhone?: string;
  /** Barang, satuan, dan harga yang sama dari beberapa pesanan ditulis dalam satu baris. */
  combine?: boolean;
}

const TITLES: Record<InvoiceDocumentKind, string> = {
  PENJUALAN: 'Invoice Penjualan',
  GABUNGAN: 'Invoice Gabungan',
  PEMESANAN: 'Invoice Pemesanan Kunjungan Edukasi',
  DP: 'Invoice Uang Muka (DP) Kunjungan Edukasi',
  PELUNASAN: 'Invoice Pelunasan Kunjungan Edukasi',
};

/** Sebelum DP terpenuhi tampil sebagai pemesanan; setelahnya sebagai pelunasan. */
export function defaultTrainingKind(invoice: Invoice): TrainingInvoiceKind {
  return invoice.paidAmountIdr > 0 && invoice.paidAmountIdr >= (invoice.dpRequiredIdr ?? 0) ? 'PELUNASAN' : 'PEMESANAN';
}

function itemRow(item: SalesOrderItem): InvoiceDocumentRow {
  const base = { name: item.productName, unitPrice: formatCurrency(item.unitPriceIdr), subtotal: formatCurrency(item.subtotalIdr) };
  if (item.priceBasis === 'pack') {
    const count = item.packCount ?? 0, grams = item.packWeightGrams ?? 0;
    return { ...base, unit: `pack ${formatNumber(grams)} g`, quantity: formatNumber(count), detail: `Berat total ${kg(count * grams / 1000)} kg` };
  }
  return { ...base, unit: 'kg', quantity: kg(item.quantityKg) };
}
const kg = (value: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 }).format(value);

function statusLabel(invoice: Invoice, outstanding: number): string {
  if (invoice.billingCancelled) return 'Dibatalkan';
  if (invoice.supersededByInvoiceId) return 'Digabung ke faktur lain';
  if (outstanding === 0) return 'Lunas';
  return invoice.paidAmountIdr > 0 ? 'Dibayar sebagian' : 'Belum dibayar';
}

export function buildInvoiceDocument({ invoice, customer, orders = [], event, kind: requested, paymentLines = [], signer = 'Supervisor Pagi Farm', contactPhone, combine }: InvoiceDocumentInput): InvoiceDocument {
  const training = !!invoice.trainingEventId;
  const booking = event?.booking;
  if (event && event.id !== invoice.trainingEventId) throw new Error('Data pelatihan tidak sesuai dengan faktur.');
  const kind: InvoiceDocumentKind = training ? requested ?? defaultTrainingKind(invoice) : invoice.salesOrderIds ? 'GABUNGAN' : 'PENJUALAN';
  const outstanding = calculateOutstandingReceivable(invoice);
  const sections: InvoiceDocumentSection[] = [];
  const totals: InvoiceDocumentTotal[] = [];
  let itemsIdr = 0, discountIdr = 0, deliveryIdr = 0;

  if (training) {
    const amount = booking ? bookingTotal(booking) : 0;
    itemsIdr = amount;
    sections.push({ rows: booking ? [{
      name: event.title,
      detail: event.packageName && event.packageName !== 'Custom' && event.packageName !== event.title ? 'Paket: ' + event.packageName : undefined,
      unit: booking.basis === 'peserta' ? 'peserta' : 'paket',
      quantity: formatNumber(booking.basis === 'peserta' ? booking.participants : 1),
      unitPrice: formatCurrency(booking.priceIdr),
      subtotal: formatCurrency(amount),
    }] : [] });
  } else {
    const ids = invoice.salesOrderIds ?? [invoice.salesOrderId];
    for (const id of ids) {
      const order = orders.find(o => o.id === id);
      if (!order) continue;
      itemsIdr += order.items.reduce((sum, i) => sum + i.subtotalIdr, 0);
      discountIdr += order.discountIdr;
      deliveryIdr += order.deliveryFeeIdr;
      sections.push({
        heading: `Pesanan ${order.orderCode} · ${formatDateLong(order.orderDate)}`,
        rows: order.items.map(itemRow),
        subtotalIdr: kind === 'GABUNGAN' ? order.totalIdr : undefined,
      });
    }
  }

  if (combine && !training && sections.length) {
    const merged = new Map<string, SalesOrderItem>(), ids = invoice.salesOrderIds ?? [invoice.salesOrderId];
    for (const item of ids.flatMap(id => orders.find(o => o.id === id)?.items ?? [])) {
      const key = [item.productName, item.priceBasis, item.packWeightGrams ?? '', item.unitPriceIdr].join('|'), old = merged.get(key);
      merged.set(key, old ? { ...old, quantityKg: Math.round((old.quantityKg + item.quantityKg) * 1000) / 1000, packCount: (old.packCount ?? 0) + (item.packCount ?? 0), subtotalIdr: old.subtotalIdr + item.subtotalIdr } : item);
    }
    sections.splice(0, sections.length, { rows: [...merged.values()].map(itemRow) });
  }

  // Selisih ditampilkan terbuka, tidak disembunyikan: total resmi tetap yang berlaku.
  const adjustment = invoice.originalAmountIdr - (itemsIdr - discountIdr + deliveryIdr);
  totals.push({ label: 'Subtotal', amountIdr: itemsIdr });
  if (discountIdr || !training) totals.push({ label: 'Diskon', amountIdr: discountIdr ? -discountIdr : 0 });
  if (deliveryIdr) totals.push({ label: 'Ongkos kirim', amountIdr: deliveryIdr });
  if (adjustment) totals.push({ label: 'Selisih dengan rincian', amountIdr: adjustment });
  totals.push({ label: 'Total tagihan', amountIdr: invoice.originalAmountIdr, emphasis: true });
  if (invoice.creditAmountIdr) totals.push({ label: 'Kredit / koreksi', amountIdr: -invoice.creditAmountIdr });
  if (invoice.paidAmountIdr || kind === 'PELUNASAN') totals.push({ label: 'Sudah dibayar', amountIdr: -invoice.paidAmountIdr });
  const dpDue = Math.min(outstanding, Math.max(0, (invoice.dpRequiredIdr ?? 0) - invoice.paidAmountIdr));
  if (kind === 'DP') {
    totals.push({ label: 'DP yang harus dibayar', amountIdr: dpDue, emphasis: true });
    totals.push({ label: 'Sisa setelah DP', amountIdr: outstanding - dpDue });
  } else {
    if (kind === 'PEMESANAN' && dpDue) totals.push({ label: 'DP yang harus dibayar', amountIdr: dpDue });
    totals.push({ label: 'Sisa tagihan', amountIdr: outstanding, emphasis: true });
  }

  const meta: [string, string][] = [['Tanggal invoice', formatDateLong(invoice.invoiceDate)]];
  if (training && event) meta.push(['Tanggal kunjungan', formatDateLong(event.eventDate)]);
  else if (sections.length === 1) {
    const order = orders.find(o => o.id === (invoice.salesOrderIds?.[0] ?? invoice.salesOrderId));
    if (order) meta.push(['Tanggal pengiriman', formatDateLong(order.actualDeliveryDate ?? order.deliveryDate)]);
  }
  if (training && kind !== 'PELUNASAN' && invoice.dpDueDate && dpDue) meta.push(['Batas bayar DP', formatDateLong(invoice.dpDueDate)]);
  if (kind !== 'DP') meta.push([training ? 'Batas pelunasan' : 'Jatuh tempo', formatDateLong(invoice.dueDate)]);

  const billedTo: [string, string][] = [['Nama', customer?.businessName || customer?.name || '—']];
  const contact = customer?.contactPerson || (customer?.businessName ? customer.name : undefined);
  if (contact) billedTo.push(['Kontak', contact]);
  if (customer?.phone) billedTo.push(['HP / WA', customer.phone]);
  if (customer?.address) billedTo.push(['Alamat', customer.address]);
  if (booking) billedTo.push(['Rombongan', `${formatNumber(booking.participants)} peserta dan ${formatNumber(booking.companions)} pendamping`]);

  const inactive = !!(invoice.billingCancelled || invoice.supersededByInvoiceId);
  const notes: string[] = [];
  if (training && !booking && invoice.billingDescription) notes.push(invoice.billingDescription);
  if (invoice.notes) notes.push(invoice.notes);
  if (!inactive && outstanding > 0) notes.push(`Mohon kirim bukti transfer ke admin PagiFarm${contactPhone ? ' (WA ' + contactPhone + ')' : ''} setelah melakukan pembayaran.`);
  return {
    kind,
    category: training ? 'Outing Class & Agro-Education' : 'Hydroponic Store',
    title: TITLES[kind],
    number: invoice.invoiceNumber,
    statusLabel: statusLabel(invoice, outstanding),
    inactive,
    meta,
    billedTo,
    sections,
    totals,
    benefits: booking ? [...booking.facilities] : [],
    dueLabel: outstanding === 0 ? '' : 'Bayar paling lambat ' + formatDateLong(kind === 'DP' && invoice.dpDueDate ? invoice.dpDueDate : invoice.dueDate),
    notes,
    paymentLines: outstanding > 0 ? paymentLines : [],
    signer,
  };
}
