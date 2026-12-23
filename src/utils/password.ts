export const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;
const SESSION_TOKEN_BYTES = 32;

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis === 'undefined' || !globalThis.crypto?.subtle) {
    throw new Error(
      'WebCrypto tidak tersedia di browser ini. Gunakan browser modern melalui HTTPS atau localhost.'
    );
  }
  return globalThis.crypto.subtle;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error('Format heksadesimal tidak valid.');
  }
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSalt(): string {
  if (typeof globalThis === 'undefined' || typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('Generator angka acak aman (CSPRNG) tidak tersedia di browser ini.');
  }
  const bytes = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function generateSessionToken(): string {
  if (typeof globalThis === 'undefined' || typeof globalThis.crypto?.getRandomValues !== 'function') {
    throw new Error('Generator angka acak aman (CSPRNG) tidak tersedia di browser ini.');
  }
  const bytes = new Uint8Array(SESSION_TOKEN_BYTES);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/**
 * Produces a versioned PBKDF2-HMAC-SHA256 password hash:
 *   pbkdf2$<iterations>$<saltHex>$<hashHex>
 * Fails closed when WebCrypto is unavailable (never falls back to weak hashing).
 */
export async function hashPasswordPbkdf2(
  password: string,
  saltHex: string = generateSalt(),
  iterations: number = PBKDF2_ITERATIONS
): Promise<{ salt: string; hash: string }> {
  const subtle = getSubtleCrypto();
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: hexToBytes(saltHex),
      iterations,
    },
    keyMaterial,
    DERIVED_BITS
  );
  const hashHex = bytesToHex(new Uint8Array(derived));
  return {
    salt: saltHex,
    hash: `pbkdf2$${iterations}$${saltHex}$${hashHex}`,
  };
}

/** Verifies both modern PBKDF2 hashes and legacy single-round `sha256:...` hashes (for migration). */
export async function verifyPassword(
  password: string,
  salt: string | undefined,
  storedHash: string | undefined
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedHash) return { valid: false, needsRehash: false };

  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return { valid: false, needsRehash: false };
    const iterations = Number(parts[1]);
    const saltHex = parts[2];
    if (!Number.isFinite(iterations) || iterations < 10_000 || !saltHex) {
      return { valid: false, needsRehash: false };
    }
    const derived = await hashPasswordPbkdf2(password, saltHex, iterations);
    const valid = constantTimeEqual(derived.hash, storedHash);
    return { valid, needsRehash: valid && iterations < PBKDF2_ITERATIONS };
  }

  if (storedHash.startsWith('sha256:') && salt) {
    const subtle = getSubtleCrypto();
    const material = `pagifarm-v1:${salt}:${password}`;
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(material));
    const computed = `sha256:${bytesToHex(new Uint8Array(digest))}`;
    const valid = constantTimeEqual(computed, storedHash);
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) return 'Kata sandi minimal 8 karakter.';
  if (password.trim() !== password) return 'Kata sandi tidak boleh diawali atau diakhiri spasi.';
  return null;
}
