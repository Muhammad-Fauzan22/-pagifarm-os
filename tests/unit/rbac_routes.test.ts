import { describe, expect, it } from 'vitest';
import { ROUTE_PERMISSIONS } from '@/app/router/routePermissions';
import { hasPermission } from '@/domain/policies';
import type { UserRole } from '@/types/entities';

describe('Route × Role Authorization Matrix', () => {
  const canVisit = (role: UserRole, path: string, financeDelegated = false) => {
    const perm = ROUTE_PERMISSIONS[path];
    return perm === null || hasPermission(role, perm, financeDelegated);
  };

  it('blocks OPERATOR from finance, user management, settings, audit, purchasing, and import', () => {
    const denied = [
      '/arus-kas',
      '/pemasukan',
      '/pengeluaran',
      '/analisis-keuangan',
      '/pengguna',
      '/pengaturan',
      '/riwayat-aktivitas',
      '/pembelian',
      '/impor',
      '/area-tanam',
    ];
    for (const path of denied) {
      expect(canVisit('OPERATOR', path), `OPERATOR should be blocked from ${path}`).toBe(false);
    }
    expect(canVisit('OPERATOR', '/peta-kebun')).toBe(true);
    expect(canVisit('OPERATOR', '/monitoring')).toBe(true);
    expect(canVisit('OPERATOR', '/realisasi-panen')).toBe(true);
    expect(canVisit('OPERATOR', '/notifikasi')).toBe(true);
  });

  it('blocks FINANCE from production mutations, user management, and settings', () => {
    expect(canVisit('FINANCE', '/arus-kas')).toBe(true);
    expect(canVisit('FINANCE', '/piutang')).toBe(true);
    expect(canVisit('FINANCE', '/pembelian')).toBe(true);
    expect(canVisit('FINANCE', '/monitoring')).toBe(false);
    expect(canVisit('FINANCE', '/pengguna')).toBe(false);
    expect(canVisit('FINANCE', '/pengaturan')).toBe(false);
    expect(canVisit('FINANCE', '/area-tanam')).toBe(false);
  });

  it('blocks MARKETING from finance, user management, settings, and monitoring', () => {
    expect(canVisit('MARKETING', '/penjualan')).toBe(true);
    expect(canVisit('MARKETING', '/pelanggan')).toBe(true);
    expect(canVisit('MARKETING', '/arus-kas')).toBe(false);
    expect(canVisit('MARKETING', '/pengguna')).toBe(false);
    expect(canVisit('MARKETING', '/monitoring')).toBe(false);
  });

  it('allows MANAGER finance routes only when financeDelegated is true', () => {
    expect(canVisit('MANAGER', '/area-tanam')).toBe(true);
    expect(canVisit('MANAGER', '/arus-kas', false)).toBe(false);
    expect(canVisit('MANAGER', '/arus-kas', true)).toBe(true);
    expect(canVisit('MANAGER', '/pengguna')).toBe(false);
    for (const path of ['/penjualan', '/pelanggan', '/pelatihan']) expect(canVisit('MANAGER', path)).toBe(true);
    expect(canVisit('MANAGER', '/piutang')).toBe(false);
  });

  it('allows installation for authenticated users without granting administrative settings', () => {
    for (const role of ['OWNER', 'MANAGER', 'OPERATOR', 'FINANCE', 'MARKETING'] as const) {
      expect(canVisit(role, '/pengaturan/instalasi')).toBe(true);
    }
    expect(canVisit('OPERATOR', '/pengaturan')).toBe(false);
  });

  it('allows OWNER access to every registered route', () => {
    for (const path of Object.keys(ROUTE_PERMISSIONS)) {
      expect(canVisit('OWNER', path), `OWNER should access ${path}`).toBe(true);
    }
  });
});
