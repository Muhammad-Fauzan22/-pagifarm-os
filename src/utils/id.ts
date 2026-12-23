/**
 * Generates an RFC 4122 UUID v4 compatible with PostgreSQL `uuid` foreign keys.
 * Fails closed when CSPRNG is unavailable (never falls back to Math.random or non-UUID strings).
 */
export function generateId(): string {
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  throw new Error('Generator UUID aman (CSPRNG) tidak tersedia di lingkungan ini.');
}

export function generateCode(prefix: string, seq: number, dateStr?: string): string {
  const datePart = dateStr ? dateStr.slice(2, 10).replace(/-/g, '') : '';
  const seqPart = String(seq).padStart(3, '0');
  return datePart ? `${prefix}-${datePart}-${seqPart}` : `${prefix}-${seqPart}`;
}
