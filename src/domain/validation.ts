import {tariffsSchema} from './commercialWorkflow';
import { z } from 'zod';

export const plantingCycleSchema = z
  .object({
    cropVarietyId: z.string().min(1, 'Komoditas wajib dipilih'),
    areaId: z.string().min(1, 'Area tanam wajib dipilih'),
    sowingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal semai tidak valid'),
    transplantDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal pindah tanam tidak valid')
      .optional()
      .or(z.literal('')),
    occupiedHoles: z.coerce.number().int('Harus bilangan bulat').min(1, 'Minimal 1 lubang tanam'),
    transplantedPlants: z.coerce
      .number()
      .int('Harus bilangan bulat')
      .min(0, 'Jumlah tanaman tidak boleh negatif'),
    responsibleId: z.string().min(1, 'Penanggung jawab wajib dipilih'),
    notes: z.string().max(500).optional(),
  })
  .refine(
    (d) => !d.transplantDate || d.sowingDate <= d.transplantDate,
    {
      message: 'Tanggal semai tidak boleh melewati tanggal pindah tanam',
      path: ['transplantDate'],
    }
  );

export const harvestRecordSchema = z
  .object({
    plantingCycleId: z.string().min(1, 'Siklus tanam wajib dipilih'),
    harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal panen wajib diisi'),
    harvestTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format jam HH:mm'),
    harvestedPlants: z.coerce.number().int().min(1, 'Minimal 1 tanaman dipanen'),
    grossWeightGrams: z.coerce.number().int().min(1, 'Berat bruto wajib lebih dari 0 gram'),
    saleableWeightGrams: z.coerce.number().int().min(0, 'Tidak boleh negatif'),
    rejectedWeightGrams: z.coerce.number().int().min(0, 'Tidak boleh negatif'),
    lossWeightGrams: z.coerce.number().int().min(0, 'Tidak boleh negatif'),
    qualityGrade: z.enum(['A', 'B', 'C']),
    notes: z.string().max(500).optional(),
  })
  .refine(
    (d) => d.grossWeightGrams === d.saleableWeightGrams + d.rejectedWeightGrams + d.lossWeightGrams,
    {
      message: 'Neraca massa tidak seimbang: Bruto harus sama dengan Layak Jual + Reject + Susut',
      path: ['grossWeightGrams'],
    }
  );

export const monitoringLogSchema = z.object({
  inspectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal wajib diisi'),
  inspectionTime: z.string().regex(/^\d{2}:\d{2}$/, 'Jam wajib diisi'),
  shift: z.enum(['PAGI', 'SORE']),
  areaId: z.string().min(1, 'Area wajib dipilih'),
  ph: z.coerce.number().min(0).max(14).nullable().optional(),
  ppm: z.coerce.number().min(0).max(5000).nullable().optional(),
  ec: z.coerce.number().min(0).max(10).nullable().optional(),
  waterTempC: z.coerce.number().min(0).max(60).nullable().optional(),
  pumpCondition: z.enum(['LANCAR', 'TERSUMBAT', 'MATI', 'LAINNYA']),
  waterCirculation: z.enum(['BAIK', 'LEMAH', 'BERHENTI']),
  gullyCleanliness: z.enum(['BERSIH', 'PERLU_DIBERSIHKAN', 'KOTOR']),
  areaCleanliness: z.enum(['BERSIH', 'PERLU_DIBERSIHKAN', 'KOTOR']),
  plantCondition: z.enum(['SEHAT', 'LAYU_RINGAN', 'STRES', 'SAKIT']),
  pestObservation: z.string().max(300).optional(),
  correctiveAction: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

export const incidentSchema = z.object({
  areaId: z.string().min(1, 'Area wajib dipilih'),
  category: z.enum([
    'KUALITAS_AIR_DAN_NUTRISI',
    'INSTALASI_HIDROPONIK',
    'KONDISI_TANAMAN',
    'LINGKUNGAN_KEBUN',
    'OPERASIONAL',
    'PERALATAN',
    'LAINNYA',
  ]),
  title: z.string().min(3, 'Judul minimal 3 karakter').max(120),
  description: z.string().min(5, 'Deskripsi minimal 5 karakter').max(1000),
  suspectedCause: z.string().max(300).optional(),
  riskLevel: z.enum(['RENDAH', 'SEDANG', 'TINGGI']),
  affectedPlants: z.preprocess(v => v === '' || v === undefined || v === null ? null : (typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v), z.number().int().min(0, 'Tidak boleh negatif').max(1_000_000).nullable()),
  responsibleId: z.string().min(1, 'Penanggung jawab wajib dipilih'),
  deadlineDate: z.union([z.literal(''), z.iso.date()]).optional(),
});

export const cashTransactionSchema = z.object({
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal wajib diisi'),
  type: z.enum([
    'PEMASUKAN',
    'PENGELUARAN',
    'TRANSFER_INTERNAL',
    'SETORAN_MODAL',
    'PENARIKAN_PEMILIK',
    'KOREKSI',
  ]),
  category: z.string().min(1, 'Kategori wajib dipilih'),
  description: z.string().min(3, 'Deskripsi minimal 3 karakter').max(250),
  amountIdr: z.coerce.number().int('Nominal harus bilangan bulat Rupiah').min(1, 'Nominal wajib lebih dari 0'),
  accountId: z.string().min(1, 'Akun kas wajib dipilih'),
  destinationAccountId: z.string().optional(),
  paymentMethod: z.enum(['TRANSFER_BANK', 'TUNAI', 'QRIS', 'EWALLET']),
  notes: z.string().max(500).optional(),
});

export const customerSchema = z.object({
  tariffs:tariffsSchema.optional(),
  name: z.string().min(2, 'Nama pelanggan minimal 2 karakter').max(120),
  businessName: z.string().max(120).optional(),
  category: z.enum(['RETAIL', 'RESTORAN', 'KAFE', 'DISTRIBUTOR', 'SUPERMARKET', 'RESELLER', 'LAINNYA']),
  contactPerson: z.string().max(100).optional(),
  phone: z.string().max(30).optional(),
  address: z.string().max(300).optional(),
  paymentTermsDays: z.coerce.number().int().min(0).max(180),
  notes: z.string().max(500).optional(),
});

const limit=(max:number)=>z.number().finite().min(0).max(max).nullable();
/** Batas aman air per sayuran. Kosong berarti tidak diperingatkan. */
export const cropLimitsSchema=z.strictObject({phMin:limit(14),phMax:limit(14),ppmMin:limit(10000),ppmMax:limit(10000)}).partial()
 .refine(v=>v.phMin==null||v.phMax==null||v.phMin<v.phMax,'pH terendah harus di bawah pH tertinggi.')
 .refine(v=>v.ppmMin==null||v.ppmMax==null||v.ppmMin<v.ppmMax,'PPM terendah harus di bawah PPM tertinggi.');
