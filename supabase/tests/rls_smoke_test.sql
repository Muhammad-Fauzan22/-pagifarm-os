-- ============================================================================
-- PagiFarm OS — Executable RLS & Privilege Smoke Test (DO-block assertions)
-- Run against a disposable local Supabase database after `supabase db reset`:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_smoke_test.sql
--
-- Fails with RAISE EXCEPTION on any privilege leak or immutability violation.
-- Wraps fixtures in BEGIN ... ROLLBACK so the database stays clean.
-- ============================================================================

BEGIN;

-- ── 0. Verify schema harmonization (audit_logs actor_name + FK) ──────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'audit_logs'
      AND column_name = 'actor_name'
  ) THEN
    RAISE EXCEPTION 'FAIL: public.audit_logs is missing column actor_name';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'audit_logs_actor_id_fkey'
      AND conrelid = 'public.audit_logs'::regclass
  ) THEN
    RAISE EXCEPTION 'FAIL: public.audit_logs is missing FK constraint audit_logs_actor_id_fkey';
  END IF;

  RAISE NOTICE 'PASS: audit_logs has actor_name column and audit_logs_actor_id_fkey';
END $$;

-- ── 1. Seed disposable test identities & cash transactions ───────────────────
INSERT INTO public.staff_profiles (id, email, username, full_name, role, is_active, finance_delegated)
VALUES
  ('00000000-0000-4000-8000-000000000001', 'rls-owner@test.local',     'rls_owner',     'RLS Owner',     'OWNER',    true, false),
  ('00000000-0000-4000-8000-000000000002', 'rls-operator@test.local',  'rls_operator',  'RLS Operator',  'OPERATOR', true, false),
  ('00000000-0000-4000-8000-000000000003', 'rls-mgr-plain@test.local', 'rls_mgr_plain', 'RLS Mgr Plain', 'MANAGER',  true, false),
  ('00000000-0000-4000-8000-000000000004', 'rls-mgr-fin@test.local',   'rls_mgr_fin',   'RLS Mgr Fin',   'MANAGER',  true, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.cash_transactions (
  id, transaction_code, transaction_date, type, category, description,
  amount_idr, account_id, approval_status, responsible_id
)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'RLS-KAS-APPROVED', CURRENT_DATE, 'PEMASUKAN', 'Penjualan', 'Approved smoke test row', 100000, 'kas-utama', 'DISETUJUI', '00000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002', 'RLS-KAS-DRAFT',    CURRENT_DATE, 'PENGELUARAN', 'Operasional', 'Draft smoke test row', 25000, 'kas-utama', 'MENUNGGU', '00000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- ── 2. Verify `anon` has ZERO SELECT/INSERT/UPDATE/DELETE on every public table ─
DO $$
DECLARE
  tbl record;
  op text;
  denied boolean;
BEGIN
  EXECUTE 'SET LOCAL ROLE anon';

  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  LOOP
    FOREACH op IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'] LOOP
      denied := false;
      BEGIN
        IF op = 'SELECT' THEN
          EXECUTE format('SELECT 1 FROM public.%I LIMIT 1', tbl.tablename);
        ELSIF op = 'INSERT' THEN
          EXECUTE format('INSERT INTO public.%I DEFAULT VALUES', tbl.tablename);
        ELSIF op = 'UPDATE' THEN
          EXECUTE format('UPDATE public.%I SET id = id WHERE false', tbl.tablename);
        ELSIF op = 'DELETE' THEN
          EXECUTE format('DELETE FROM public.%I WHERE false', tbl.tablename);
        END IF;
      EXCEPTION
        WHEN insufficient_privilege THEN
          denied := true;
        WHEN OTHERS THEN
          -- Non-privilege errors (e.g. NOT NULL on INSERT) mean anon passed privilege check!
          IF SQLSTATE <> '42501' THEN
            RAISE EXCEPTION 'FAIL: anon was NOT blocked by permission denied on % % (SQLSTATE %: %)',
              op, tbl.tablename, SQLSTATE, SQLERRM;
          END IF;
          denied := true;
      END;

      IF NOT denied THEN
        RAISE EXCEPTION 'FAIL: anon was ALLOWED to execute % on public.%', op, tbl.tablename;
      END IF;
    END LOOP;
  END LOOP;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: anon received permission denied for SELECT/INSERT/UPDATE/DELETE on all public tables';
END $$;

-- ── 3. Verify OPERATOR cannot access cash_transactions or escalate to OWNER ──
DO $$
DECLARE
  row_count integer;
  affected integer;
  escalated boolean := false;
BEGIN
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

  SELECT count(*) INTO row_count FROM public.cash_transactions;
  IF row_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: OPERATOR saw % cash_transactions rows (expected 0)', row_count;
  END IF;

  DELETE FROM public.cash_transactions WHERE id = '10000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'FAIL: OPERATOR deleted % approved cash_transactions rows', affected;
  END IF;

  BEGIN
    INSERT INTO public.staff_profiles (id, email, full_name, role)
    VALUES ('00000000-0000-4000-8000-000000000099', 'evil@test.local', 'Evil Escalation', 'OWNER');
    escalated := true;
  EXCEPTION
    WHEN insufficient_privilege THEN
      escalated := false;
  END;

  IF escalated THEN
    RAISE EXCEPTION 'FAIL: OPERATOR inserted a staff_profiles row with role OWNER';
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: OPERATOR blocked from cash_transactions and OWNER escalation';
END $$;

-- ── 4. Verify finance_delegated MANAGER scoping ──────────────────────────────
DO $$
DECLARE
  plain_count integer;
  delegated_count integer;
BEGIN
  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
  SELECT count(*) INTO plain_count FROM public.cash_transactions;
  IF plain_count <> 0 THEN
    RAISE EXCEPTION 'FAIL: non-delegated MANAGER saw % cash_transactions rows (expected 0)', plain_count;
  END IF;

  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
  SELECT count(*) INTO delegated_count FROM public.cash_transactions;
  IF delegated_count < 2 THEN
    RAISE EXCEPTION 'FAIL: finance-delegated MANAGER saw only % cash_transactions rows (expected >= 2)', delegated_count;
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: finance_delegated MANAGER read scoping enforced';
END $$;

-- ── 5. Verify cash_transactions immutability & reversal workflow for OWNER ───
DO $$
DECLARE
  affected integer;
BEGIN
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

  -- Approved row MUST NOT be deleted
  DELETE FROM public.cash_transactions WHERE id = '10000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'FAIL: OWNER deleted approved cash_transactions row (expected reversal_of_id)';
  END IF;

  -- Approved row MUST NOT be updated
  UPDATE public.cash_transactions
  SET amount_idr = 999999
  WHERE id = '10000000-0000-4000-8000-000000000001';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN
    RAISE EXCEPTION 'FAIL: OWNER updated approved cash_transactions row';
  END IF;

  -- Reversal row referencing approved row MUST succeed
  INSERT INTO public.cash_transactions (
    id, transaction_code, transaction_date, type, category, description,
    amount_idr, account_id, approval_status, reversal_of_id, responsible_id
  )
  VALUES (
    '10000000-0000-4000-8000-000000000003', 'RLS-KAS-REVERSAL', CURRENT_DATE,
    'KOREKSI', 'Pembatalan', 'Reversal of approved row',
    100000, 'kas-utama', 'DISETUJUI', '10000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001'
  );

  -- Draft (MENUNGGU) row CAN be deleted by OWNER
  DELETE FROM public.cash_transactions WHERE id = '10000000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN
    RAISE EXCEPTION 'FAIL: OWNER could not delete MENUNGGU draft row (affected=%)', affected;
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: approved cash_transactions immutable; reversal_of_id & draft delete work';
END $$;

ROLLBACK;
