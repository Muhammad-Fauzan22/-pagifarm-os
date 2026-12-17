// @vitest-environment node
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto?.subtle) { Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true }); }
import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  generateSalt,
  generateSessionToken,
  hashPasswordPbkdf2,
  validatePasswordStrength,
  verifyPassword,
} from '@/utils/password';

describe('Hardened Password Hashing (PBKDF2-HMAC-SHA256)', () => {
  it('generates distinct random salts and 32-byte session tokens', () => {
    const s1 = generateSalt();
    const s2 = generateSalt();
    expect(s1).toMatch(/^[0-9a-f]{32}$/);
    expect(s1).not.toBe(s2);

    const t1 = generateSessionToken();
    const t2 = generateSessionToken();
    expect(t1).toMatch(/^[0-9a-f]{64}$/);
    expect(t1).not.toBe(t2);
  });

  it('hashes with versioned PBKDF2 600k iterations and verifies accurately', async () => {
    // Use fast iteration count only in this unit assertion for speed, then verify default constant
    expect(PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(600_000);
    const { salt, hash } = await hashPasswordPbkdf2('StrongPass#2026', generateSalt(), 10_000);
    expect(hash.startsWith('pbkdf2$10000$')).toBe(true);
    expect(hash).not.toContain('StrongPass#2026');

    const ok = await verifyPassword('StrongPass#2026', salt, hash);
    expect(ok.valid).toBe(true);
    expect(ok.needsRehash).toBe(true); // 10_000 < 600_000 triggers upgrade on login

    const bad = await verifyPassword('WrongPass#2026', salt, hash);
    expect(bad.valid).toBe(false);
    expect(bad.needsRehash).toBe(false);
  });

  it('supports legacy single-round sha256 verification and flags needsRehash', async () => {
    const salt = '0102030405060708090a0b0c0d0e0f10';
    const material = `pagifarm-v1:${salt}:LegacyPass1`;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    const legacyHash = `sha256:${hex}`;

    const ok = await verifyPassword('LegacyPass1', salt, legacyHash);
    expect(ok.valid).toBe(true);
    expect(ok.needsRehash).toBe(true);

    const bad = await verifyPassword('WrongLegacy', salt, legacyHash);
    expect(bad.valid).toBe(false);
  });

  it('enforces password strength rules', () => {
    expect(validatePasswordStrength('1234567')).not.toBeNull();
    expect(validatePasswordStrength(' ValidPass1')).not.toBeNull();
    expect(validatePasswordStrength('ValidPass#2026')).toBeNull();
  });
});
