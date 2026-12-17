import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CORE_TABLES = [
  'staff_profiles',
  'growing_areas',
  'crop_varieties',
  'planting_cycles',
  'monitoring_logs',
  'harvest_records',
  'incidents',
  'incident_history',
  'cash_transactions',
] as const;

describe('Supabase migration 0004 & RLS smoke test contract', () => {
  const mig0004 = readFileSync(
    resolve(process.cwd(), 'supabase/migrations/0004_rls_core_tables.sql'),
    'utf-8'
  );
  const smokeTest = readFileSync(
    resolve(process.cwd(), 'supabase/tests/rls_smoke_test.sql'),
    'utf-8'
  );

  it('revokes anon privileges across schema public and default privileges', () => {
    expect(mig0004).toMatch(/REVOKE ALL ON SCHEMA public FROM anon;/);
    expect(mig0004).toMatch(/REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;/);
    expect(mig0004).toMatch(/REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;/);
    expect(mig0004).toMatch(/REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;/);
    expect(mig0004).toMatch(/ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;/);
  });

  it('enables RLS on all 9 core tables from 0000_initial_schema.sql', () => {
    for (const table of CORE_TABLES) {
      expect(mig0004, `RLS not enabled for ${table}`).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`
      );
    }
  });

  it('uses hardened helper functions and protects approved cash_transactions', () => {
    expect(mig0004).toContain('public.get_active_staff_role()');
    expect(mig0004).toContain('public.is_finance_delegated_manager()');
    expect(mig0004).toContain("approval_status <> 'DISETUJUI'");
    expect(mig0004).toContain('prevent_approved_cash_tx_mutation');
    expect(mig0004).toContain('reversal_of_id');
  });

  it('harmonizes audit_logs additively with actor_name and FK constraint', () => {
    expect(mig0004).toContain('ADD COLUMN IF NOT EXISTS actor_name text NOT NULL');
    expect(mig0004).toContain('audit_logs_actor_id_fkey');
  });

  it('provides executable DO-block RAISE EXCEPTION smoke tests instead of comments', () => {
    expect(smokeTest).toContain('DO $$');
    expect(smokeTest).toContain('RAISE EXCEPTION');
    expect(smokeTest).toContain('SET LOCAL ROLE anon');
    expect(smokeTest).toContain('SET LOCAL ROLE authenticated');
    expect(smokeTest).toContain('ROLLBACK;');
  });
});
