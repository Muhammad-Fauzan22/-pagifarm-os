import { describe, expect, it } from 'vitest';
import { hasPermission } from '@/domain/policies';
import { sanitizeCsvCell } from '@/utils/csv';
import { DisabledAiProvider, MockAiProvider } from '@/services/ai';

describe('RBAC Security Policies', () => {
  it('restricts financial data from OPERATOR and MARKETING by default', () => {
    expect(hasPermission('OWNER', 'finance.view')).toBe(true);
    expect(hasPermission('FINANCE', 'finance.view')).toBe(true);
    expect(hasPermission('MANAGER', 'finance.view')).toBe(false);
    expect(hasPermission('MANAGER', 'finance.view', true)).toBe(true); // delegated
    expect(hasPermission('OPERATOR', 'finance.view')).toBe(false);
    expect(hasPermission('MARKETING', 'finance.view')).toBe(false);
  });

  it('restricts user management exclusively to OWNER', () => {
    expect(hasPermission('OWNER', 'users.manage')).toBe(true);
    expect(hasPermission('MANAGER', 'users.manage')).toBe(false);
    expect(hasPermission('OPERATOR', 'users.manage')).toBe(false);
    expect(hasPermission('FINANCE', 'users.manage')).toBe(false);
    expect(hasPermission('MARKETING', 'users.manage')).toBe(false);
  });
});

describe('CSV Formula Injection Prevention', () => {
  it('prefixes dangerous spreadsheet formula starters', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('@cmd')).toBe("'@cmd");
    expect(sanitizeCsvCell('Bayam Hijau')).toBe('Bayam Hijau');
  });
});

describe('Optional AI Provider Interface', () => {
  it('keeps AI safely disabled by default', async () => {
    const provider = new DisabledAiProvider();
    const res = await provider.summarize({ scope: 'dashboard', prompt: 'ringkas' });
    expect(res.available).toBe(false);
    expect(res.provider).toBe('disabled');
  });

  it('supports mock provider in unit tests', async () => {
    const provider = new MockAiProvider();
    const res = await provider.summarize({ scope: 'operations', prompt: 'uji' });
    expect(res.available).toBe(true);
    expect(res.provider).toBe('mock');
  });
});
