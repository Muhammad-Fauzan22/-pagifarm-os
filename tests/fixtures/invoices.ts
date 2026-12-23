import type { Customer, Invoice, SalesOrder, SalesOrderItem, TrainingEvent } from '@/types/entities';
import type { InvoiceDocumentInput } from '@/domain/invoiceDocument';
// Seluruh data di sini sintetis; tidak berasal dari pelanggan atau transaksi nyata.
const stamp = '2026-12-01T00:00:00.000Z';
export const customer = { id: 'c', customerCode: 'CONTOH-01', name: 'Koperasi Contoh Hijau', category: 'LAINNYA', contactPerson: 'Kontak Contoh', phone: '0800-0000-0000', address: 'Jl. Contoh Panjang No. 123, RT 01/RW 02, Kelurahan Contoh, Kecamatan Contoh, Kota Contoh 00000', paymentTermsDays: 7, isActive: true, createdAt: stamp, updatedAt: stamp } as Customer;
const pack: SalesOrderItem = { cropVarietyId: 'v1', productName: 'Bayam Hijau', priceBasis: 'pack', packCount: 83, packWeightGrams: 250, quantityKg: 20.75, unitPriceIdr: 4500, subtotalIdr: 373500 };
const loose: SalesOrderItem = { cropVarietyId: 'v2', productName: 'Selada Keriting', priceBasis: 'kg', quantityKg: 12.5, unitPriceIdr: 30000, subtotalIdr: 375000 };
export const order = (id: string, items: SalesOrderItem[], discountIdr = 0, deliveryFeeIdr = 0) => ({ id, orderCode: 'SO-CONTOH-' + id, customerId: 'c', orderDate: '2026-12-10', deliveryDate: '2026-12-11', items, discountIdr, deliveryFeeIdr, totalIdr: items.reduce((n, i) => n + i.subtotalIdr, 0) - discountIdr + deliveryFeeIdr, paymentTermsDays: 7, orderStatus: 'DIKIRIM', paymentStatus: 'BELUM_DIBAYAR', inventoryDispatched: true, createdById: 'u', createdAt: stamp, updatedAt: stamp }) as SalesOrder;
export const invoice = (over: Partial<Invoice>): Invoice => ({ id: 'i', invoiceNumber: 'INV-CONTOH-001', salesOrderId: 'A', customerId: 'c', invoiceDate: '2026-12-10', dueDate: '2026-12-17', originalAmountIdr: 373500, paidAmountIdr: 0, creditAmountIdr: 0, createdAt: stamp, updatedAt: stamp, ...over });
export const sale = (paid = 300000): InvoiceDocumentInput => ({ invoice: invoice({ paidAmountIdr: paid }), customer, orders: [order('A', [pack])] });
export const manyItems = (n: number): InvoiceDocumentInput => {
  const items = Array.from({ length: n }, (_, i) => ({ ...loose, productName: i % 9 === 4 ? `Produk contoh ${i + 1} dengan nama sangat panjang untuk memastikan teks turun baris dengan rapi` : `Produk contoh ${i + 1}`, quantityKg: 1, unitPriceIdr: 10000 + i, subtotalIdr: 10000 + i }));
  const o = order('A', items, 5000, 25000);
  return { invoice: invoice({ originalAmountIdr: o.totalIdr }), customer, orders: [o] };
};
export const grouped = (): InvoiceDocumentInput => {
  const orders = [order('A', [pack, loose], 25000, 40000), order('B', [loose]), order('C', [pack], 0, 15000)];
  return { invoice: invoice({ invoiceNumber: 'INV-G-CONTOH-001', salesOrderId: 'group:g', salesOrderIds: ['A', 'B', 'C'], originalAmountIdr: orders.reduce((n, o) => n + o.totalIdr, 0) }), customer, orders };
};
export const training = (kind: InvoiceDocumentInput['kind'], paid = 0): InvoiceDocumentInput => {
  const event = { id: 't', title: 'Outing Class Hidroponik', packageName: 'Paket Contoh Edukasi', eventDate: '2027-01-20', participants: 30, revenueIdr: 0, expenseIdr: 0, primarySharePct: 60, booking: { id: 't', customerId: 'c', packageId: 'p', title: 'Outing Class Hidroponik', syllabus: '', bookingDate: '2026-12-10', eventDate: '2027-01-20', participants: 30, companions: 4, basis: 'peserta', priceIdr: 50000, facilities: ['Materi dasar hidroponik', 'Praktik langsung (hands-on)', 'Snack', 'Minum', 'Sayur'], dpRequiredIdr: 500000, dpDueDate: '2026-12-20', dueDate: '2027-01-18', invoiceId: 'i', status: 'BOOKED' } } as TrainingEvent;
  return { kind, customer, event, invoice: invoice({ invoiceNumber: 'INV-T-CONTOH-001', trainingEventId: 't', salesOrderId: 'training:t', originalAmountIdr: 1500000, paidAmountIdr: paid, dpRequiredIdr: 500000, dpDueDate: '2026-12-20', dueDate: '2027-01-18' }) };
};
