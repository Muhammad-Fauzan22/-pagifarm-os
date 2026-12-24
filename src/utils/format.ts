const JAKARTA_TZ = 'Asia/Jakarta';

const MONTHS_ID_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_ID_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Mengembalikan tanggal hari ini dalam zona waktu Asia/Jakarta (format YYYY-MM-DD).
 */
export function getJakartaToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Mengembalikan jam saat ini dalam zona waktu Asia/Jakarta (format HH:mm).
 */
export function getJakartaTime(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: JAKARTA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/**
 * Format tanggal panjang: "17 Desember 2026".
 */
export function formatDateLong(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return `${day} ${MONTHS_ID_LONG[month] ?? ''} ${year}`;
}

/**
 * Format tanggal singkat: "17 Des 2026".
 */
export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return `${day} ${MONTHS_ID_SHORT[month] ?? ''} ${year}`;
}

/**
 * Format waktu: "14.30 WIB".
 */
export function formatTimeWib(timeStr: string | null | undefined): string {
  if (!timeStr) return '—';
  const clean = timeStr.replace(':', '.').slice(0, 5);
  return `${clean} WIB`;
}

/**
 * Format angka Indonesia (pemisah ribuan titik, desimal koma).
 */
export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Format persentase Indonesia.
 */
export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${formatNumber(value, decimals)}%`;
}

/**
 * Format mata uang Rupiah (integer IDR).
 */
export function formatCurrency(amountIdr: number | null | undefined): string {
  if (amountIdr === null || amountIdr === undefined || Number.isNaN(amountIdr)) return '—';
  const rounded = Math.round(amountIdr);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}Rp ${formatNumber(Math.abs(rounded), 0)}`;
}

/**
 * Format berat dari gram ke kg atau gram sesuai kebutuhan.
 */
export function formatWeightFromGrams(grams: number | null | undefined): string {
  if (grams === null || grams === undefined || Number.isNaN(grams)) return '—';
  if (Math.abs(grams) >= 1000) {
    return `${formatNumber(grams / 1000, 1)} kg`;
  }
  return `${formatNumber(Math.round(grams), 0)} g`;
}

export function formatKg(kg: number | null | undefined, decimals = 1): string {
  if (kg === null || kg === undefined || Number.isNaN(kg)) return '—';
  return `${formatNumber(kg, decimals)} kg`;
}

/**
 * Menambahkan hari kalender ke string YYYY-MM-DD secara deterministik (bebas geseran zona waktu).
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Selisih hari kalender (b - a) dalam bilangan bulat.
 */
export function diffCalendarDays(a: string, b: string): number {
  const [ay, am, ad] = a.slice(0, 10).split('-').map(Number);
  const [by, bm, bd] = b.slice(0, 10).split('-').map(Number);
  const utcA = Date.UTC(ay, am - 1, ad);
  const utcB = Date.UTC(by, bm - 1, bd);
  return Math.round((utcB - utcA) / 86400000);
}

/**
 * Normalisasi angka format Indonesia (misal "1.250,5" -> 1250.5).
 */
export function parseIndonesianNumber(input: string): number | null {
  const trimmed = input.trim().replace(/^Rp\s*/i, '');
  if (!trimmed) return null;
  // Remove dots used as thousands separator and convert comma decimal to dot
  const normalized = trimmed.replace(/\./g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

/**
 * Normalisasi tanggal format Indonesia DD/MM/YYYY atau YYYY-MM-DD -> YYYY-MM-DD.
 */
export function parseIndonesianDate(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3];
    const test = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd)));
    if (
      test.getUTCFullYear() === Number(yyyy) &&
      test.getUTCMonth() === Number(mm) - 1 &&
      test.getUTCDate() === Number(dd)
    ) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return null;
}

/** Shift sesuai jam WIB sekarang: sebelum pukul 12 pagi, sesudahnya sore. */
export const currentShift = (now: Date = new Date()): 'PAGI' | 'SORE' => (Number(getJakartaTime(now).slice(0, 2)) % 24 < 12 ? 'PAGI' : 'SORE');

/** Kapan terakhir berubah, dengan kata sehari-hari. */
export function agoText(iso: string | null | undefined, now = Date.now()): string {
  const at = Date.parse(iso ?? '');
  if (!Number.isFinite(at)) return '';
  const minutes = Math.max(0, Math.floor((now - at) / 60000)), day = getJakartaToday(new Date(at));
  if (minutes < 1) return 'baru saja';
  if (minutes < 60) return minutes + ' menit lalu';
  const days = diffCalendarDays(day, getJakartaToday(new Date(now)));
  if (days <= 0) return Math.floor(minutes / 60) + ' jam lalu';
  return days === 1 ? 'kemarin' : days < 7 ? days + ' hari lalu' : formatDateShort(day);
}
