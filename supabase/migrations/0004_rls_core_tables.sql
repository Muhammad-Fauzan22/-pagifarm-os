-- ============================================================================
-- PagiFarm OS — Migration 0004: Revoke anon, Core Table RLS, Cash Immutability
--              & Additive audit_logs Harmonization
--
-- Created WITHOUT modifying migrations 0000..0003.
-- Run after 0000 -> 0001 -> 0002 -> 0003 on a clean database (`supabase db reset`).
-- Review thoroughly in Supabase staging before applying to production.
-- ============================================================================

-- ── 1. REVOKE ALL PRIVILEGES FROM `anon` IN SCHEMA `public` ──────────────────
REVOKE ALL ON SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon;

-- Grant baseline table privileges to `authenticated` so RLS policies govern access
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.staff_profiles,
  public.growing_areas,
  public.crop_varieties,
  public.planting_cycles,
  public.monitoring_logs,
  public.harvest_records,
  public.incidents,
  public.cash_transactions
TO authenticated;

-- Append-only tables: no UPDATE/DELETE for authenticated or anon
GRANT SELECT, INSERT ON TABLE
  public.incident_history,
  public.audit_logs
TO authenticated;
REVOKE UPDATE, DELETE ON TABLE
  public.incident_history,
  public.audit_logs
FROM authenticated, anon;

-- Ensure helper functions remain restricted to authenticated only
REVOKE ALL ON FUNCTION public.get_active_staff_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_active_staff_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_finance_delegated_manager() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_finance_delegated_manager() TO authenticated;

-- ── 2. HARMONIZE `public.audit_logs` ADDITIVELY (0000 vs 0001) ───────────────
-- 0000 defines `actor_name` without FK on `actor_id`.
-- 0001 repeats `CREATE TABLE IF NOT EXISTS audit_logs` with FK but omits `actor_name`.
-- Because 0000..0003 are immutable, reconcile both columns & FK safely here.
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS actor_name text NOT NULL DEFAULT 'UNKNOWN';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'audit_logs_actor_id_fkey'
      AND conrelid = 'public.audit_logs'::regclass
  ) THEN
    ALTER TABLE public.audit_logs
      ADD CONSTRAINT audit_logs_actor_id_fkey
      FOREIGN KEY (actor_id)
      REFERENCES public.staff_profiles(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs(created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_logs_owner_read ON public.audit_logs;
CREATE POLICY audit_logs_owner_read ON public.audit_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.get_active_staff_role()) IS NOT NULL
    AND actor_id = (SELECT auth.uid())
  );

-- ── 3. ENABLE RLS ON ALL 9 CORE TABLES FROM 0000 ─────────────────────────────
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.growing_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_varieties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planting_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitoring_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.harvest_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;

-- ── 4. PER-OPERATION RLS POLICIES (least-privilege, per src/domain/policies.ts) ─

-- 4.1 staff_profiles (prevent self-elevation to OWNER)
DROP POLICY IF EXISTS staff_profiles_select ON public.staff_profiles;
CREATE POLICY staff_profiles_select ON public.staff_profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER')
  );

DROP POLICY IF EXISTS staff_profiles_insert ON public.staff_profiles;
CREATE POLICY staff_profiles_insert ON public.staff_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) = 'OWNER');

DROP POLICY IF EXISTS staff_profiles_update ON public.staff_profiles;
CREATE POLICY staff_profiles_update ON public.staff_profiles
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER')
  WITH CHECK ((SELECT public.get_active_staff_role()) = 'OWNER');

DROP POLICY IF EXISTS staff_profiles_delete ON public.staff_profiles;
CREATE POLICY staff_profiles_delete ON public.staff_profiles
  FOR DELETE TO authenticated
  USING (
    (SELECT public.get_active_staff_role()) = 'OWNER'
    AND id <> (SELECT auth.uid())
  );

-- 4.2 growing_areas
DROP POLICY IF EXISTS growing_areas_select ON public.growing_areas;
CREATE POLICY growing_areas_select ON public.growing_areas
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IS NOT NULL);

DROP POLICY IF EXISTS growing_areas_insert ON public.growing_areas;
CREATE POLICY growing_areas_insert ON public.growing_areas
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS growing_areas_update ON public.growing_areas;
CREATE POLICY growing_areas_update ON public.growing_areas
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS growing_areas_delete ON public.growing_areas;
CREATE POLICY growing_areas_delete ON public.growing_areas
  FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4.3 crop_varieties
DROP POLICY IF EXISTS crop_varieties_select ON public.crop_varieties;
CREATE POLICY crop_varieties_select ON public.crop_varieties
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IS NOT NULL);

DROP POLICY IF EXISTS crop_varieties_insert ON public.crop_varieties;
CREATE POLICY crop_varieties_insert ON public.crop_varieties
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS crop_varieties_update ON public.crop_varieties;
CREATE POLICY crop_varieties_update ON public.crop_varieties
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS crop_varieties_delete ON public.crop_varieties;
CREATE POLICY crop_varieties_delete ON public.crop_varieties
  FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4.4 planting_cycles
DROP POLICY IF EXISTS planting_cycles_select ON public.planting_cycles;
CREATE POLICY planting_cycles_select ON public.planting_cycles
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR', 'MARKETING'));

DROP POLICY IF EXISTS planting_cycles_insert ON public.planting_cycles;
CREATE POLICY planting_cycles_insert ON public.planting_cycles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS planting_cycles_update ON public.planting_cycles;
CREATE POLICY planting_cycles_update ON public.planting_cycles
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS planting_cycles_delete ON public.planting_cycles;
CREATE POLICY planting_cycles_delete ON public.planting_cycles
  FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4.5 monitoring_logs
DROP POLICY IF EXISTS monitoring_logs_select ON public.monitoring_logs;
CREATE POLICY monitoring_logs_select ON public.monitoring_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));

DROP POLICY IF EXISTS monitoring_logs_insert ON public.monitoring_logs;
CREATE POLICY monitoring_logs_insert ON public.monitoring_logs
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));

DROP POLICY IF EXISTS monitoring_logs_update ON public.monitoring_logs;
CREATE POLICY monitoring_logs_update ON public.monitoring_logs
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS monitoring_logs_delete ON public.monitoring_logs;
CREATE POLICY monitoring_logs_delete ON public.monitoring_logs
  FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4.6 harvest_records
DROP POLICY IF EXISTS harvest_records_select ON public.harvest_records;
CREATE POLICY harvest_records_select ON public.harvest_records
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR', 'MARKETING'));

DROP POLICY IF EXISTS harvest_records_insert ON public.harvest_records;
CREATE POLICY harvest_records_insert ON public.harvest_records
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));

DROP POLICY IF EXISTS harvest_records_update ON public.harvest_records;
CREATE POLICY harvest_records_update ON public.harvest_records
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS harvest_records_delete ON public.harvest_records;
CREATE POLICY harvest_records_delete ON public.harvest_records
  FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4.7 incidents
DROP POLICY IF EXISTS incidents_select ON public.incidents;
CREATE POLICY incidents_select ON public.incidents
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));

DROP POLICY IF EXISTS incidents_insert ON public.incidents;
CREATE POLICY incidents_insert ON public.incidents
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));

DROP POLICY IF EXISTS incidents_update ON public.incidents;
CREATE POLICY incidents_update ON public.incidents
  FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));

DROP POLICY IF EXISTS incidents_delete ON public.incidents;
CREATE POLICY incidents_delete ON public.incidents
  FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4.8 incident_history (append-only)
DROP POLICY IF EXISTS incident_history_select ON public.incident_history;
CREATE POLICY incident_history_select ON public.incident_history
  FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));

DROP POLICY IF EXISTS incident_history_insert ON public.incident_history;
CREATE POLICY incident_history_insert ON public.incident_history
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR')
    AND (actor_id IS NULL OR actor_id = (SELECT auth.uid()))
  );

-- 4.9 cash_transactions
-- Approved transactions (approval_status = 'DISETUJUI') CANNOT be updated or deleted;
-- cancellations/corrections must be inserted as new rows referencing reversal_of_id.
DROP POLICY IF EXISTS cash_transactions_select ON public.cash_transactions;
CREATE POLICY cash_transactions_select ON public.cash_transactions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.get_active_staff_role()) IN ('OWNER', 'FINANCE')
    OR (SELECT public.is_finance_delegated_manager())
  );

DROP POLICY IF EXISTS cash_transactions_insert ON public.cash_transactions;
CREATE POLICY cash_transactions_insert ON public.cash_transactions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'FINANCE'));

-- USING checks OLD row (blocks modifying already-DISETUJUI rows);
-- WITH CHECK permits MENUNGGU -> DISETUJUI / DIBATALKAN transitions by OWNER/FINANCE.
DROP POLICY IF EXISTS cash_transactions_update ON public.cash_transactions;
CREATE POLICY cash_transactions_update ON public.cash_transactions
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.get_active_staff_role()) IN ('OWNER', 'FINANCE')
    AND approval_status <> 'DISETUJUI'
  )
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'FINANCE'));

DROP POLICY IF EXISTS cash_transactions_delete ON public.cash_transactions;
CREATE POLICY cash_transactions_delete ON public.cash_transactions
  FOR DELETE TO authenticated
  USING (
    (SELECT public.get_active_staff_role()) = 'OWNER'
    AND approval_status <> 'DISETUJUI'
  );

-- ── 5. IMMUTABILITY TRIGGER FOR APPROVED `cash_transactions` ─────────────────
CREATE OR REPLACE FUNCTION public.prevent_approved_cash_tx_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.approval_status = 'DISETUJUI' THEN
    RAISE EXCEPTION
      'Approved cash_transactions row (%) cannot be %; create a reversal using reversal_of_id.',
      OLD.id, TG_OP
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_approved_cash_tx_mutation ON public.cash_transactions;
CREATE TRIGGER trg_prevent_approved_cash_tx_mutation
  BEFORE UPDATE OR DELETE ON public.cash_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_approved_cash_tx_mutation();
