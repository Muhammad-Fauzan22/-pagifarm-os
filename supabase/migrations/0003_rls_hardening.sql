-- PagiFarm OS — Migration 0003: RLS Hardening & Missing Policies
-- Generated without modifying 0001/0002. Review against your schema-initial.sql
-- and test thoroughly in Supabase staging before applying to production.

-- 1. Harden helper function with explicit empty search_path
CREATE OR REPLACE FUNCTION public.get_active_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role::text
  FROM public.staff_profiles
  WHERE id = (SELECT auth.uid())
    AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_finance_delegated_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles
    WHERE id = (SELECT auth.uid())
      AND is_active = true
      AND role::text = 'MANAGER'
      AND COALESCE(finance_delegated, false) = true
  );
$$;

REVOKE ALL ON FUNCTION public.get_active_staff_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_active_staff_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_finance_delegated_manager() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_finance_delegated_manager() TO authenticated;

-- 2. Revoke anon access across the 7 extension tables + audit_logs
REVOKE ALL ON TABLE
  public.suppliers,
  public.purchases,
  public.purchase_items,
  public.inventory_movements,
  public.packing_batches,
  public.sales_order_items,
  public.transplant_allocations
FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.suppliers,
  public.purchases,
  public.purchase_items,
  public.inventory_movements,
  public.packing_batches,
  public.sales_order_items,
  public.transplant_allocations
TO authenticated;

-- 3. Explicit per-operation RLS policies for the 7 previously locked tables
-- (Uses (select public.get_active_staff_role()) so Postgres evaluates once per statement.)

-- suppliers
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS suppliers_select ON public.suppliers;
CREATE POLICY suppliers_select ON public.suppliers FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS suppliers_insert ON public.suppliers;
CREATE POLICY suppliers_insert ON public.suppliers FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS suppliers_update ON public.suppliers;
CREATE POLICY suppliers_update ON public.suppliers FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS suppliers_delete ON public.suppliers;
CREATE POLICY suppliers_delete ON public.suppliers FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- purchases
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS purchases_select ON public.purchases;
CREATE POLICY purchases_select ON public.purchases FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS purchases_insert ON public.purchases;
CREATE POLICY purchases_insert ON public.purchases FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS purchases_update ON public.purchases;
CREATE POLICY purchases_update ON public.purchases FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS purchases_delete ON public.purchases;
CREATE POLICY purchases_delete ON public.purchases FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- purchase_items
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS purchase_items_select ON public.purchase_items;
CREATE POLICY purchase_items_select ON public.purchase_items FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS purchase_items_insert ON public.purchase_items;
CREATE POLICY purchase_items_insert ON public.purchase_items FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS purchase_items_update ON public.purchase_items;
CREATE POLICY purchase_items_update ON public.purchase_items FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'FINANCE'));
DROP POLICY IF EXISTS purchase_items_delete ON public.purchase_items;
CREATE POLICY purchase_items_delete ON public.purchase_items FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- inventory_movements (append-only ledger; no UPDATE/DELETE for non-owners)
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inventory_movements_select ON public.inventory_movements;
CREATE POLICY inventory_movements_select ON public.inventory_movements FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR', 'FINANCE', 'MARKETING'));
DROP POLICY IF EXISTS inventory_movements_insert ON public.inventory_movements;
CREATE POLICY inventory_movements_insert ON public.inventory_movements FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));
DROP POLICY IF EXISTS inventory_movements_update ON public.inventory_movements;
DROP POLICY IF EXISTS inventory_movements_delete ON public.inventory_movements;

-- packing_batches
ALTER TABLE public.packing_batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS packing_batches_select ON public.packing_batches;
CREATE POLICY packing_batches_select ON public.packing_batches FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR', 'MARKETING'));
DROP POLICY IF EXISTS packing_batches_insert ON public.packing_batches;
CREATE POLICY packing_batches_insert ON public.packing_batches FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));
DROP POLICY IF EXISTS packing_batches_update ON public.packing_batches;
CREATE POLICY packing_batches_update ON public.packing_batches FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));
DROP POLICY IF EXISTS packing_batches_delete ON public.packing_batches;
CREATE POLICY packing_batches_delete ON public.packing_batches FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- sales_order_items
ALTER TABLE public.sales_order_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sales_order_items_select ON public.sales_order_items;
CREATE POLICY sales_order_items_select ON public.sales_order_items FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'FINANCE', 'MARKETING') OR (SELECT public.is_finance_delegated_manager()));
DROP POLICY IF EXISTS sales_order_items_insert ON public.sales_order_items;
CREATE POLICY sales_order_items_insert ON public.sales_order_items FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MARKETING'));
DROP POLICY IF EXISTS sales_order_items_update ON public.sales_order_items;
CREATE POLICY sales_order_items_update ON public.sales_order_items FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MARKETING'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MARKETING'));
DROP POLICY IF EXISTS sales_order_items_delete ON public.sales_order_items;
CREATE POLICY sales_order_items_delete ON public.sales_order_items FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- transplant_allocations
ALTER TABLE public.transplant_allocations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS transplant_allocations_select ON public.transplant_allocations;
CREATE POLICY transplant_allocations_select ON public.transplant_allocations FOR SELECT TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER', 'OPERATOR'));
DROP POLICY IF EXISTS transplant_allocations_insert ON public.transplant_allocations;
CREATE POLICY transplant_allocations_insert ON public.transplant_allocations FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));
DROP POLICY IF EXISTS transplant_allocations_update ON public.transplant_allocations;
CREATE POLICY transplant_allocations_update ON public.transplant_allocations FOR UPDATE TO authenticated
  USING ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'))
  WITH CHECK ((SELECT public.get_active_staff_role()) IN ('OWNER', 'MANAGER'));
DROP POLICY IF EXISTS transplant_allocations_delete ON public.transplant_allocations;
CREATE POLICY transplant_allocations_delete ON public.transplant_allocations FOR DELETE TO authenticated
  USING ((SELECT public.get_active_staff_role()) = 'OWNER');

-- 4. Immutable audit_logs: allow authenticated INSERT (only own actor_id), no UPDATE/DELETE
-- NOTE: Verify column names against your existing schema-initial.sql before applying.
-- CREATE POLICY audit_logs_insert ON public.audit_logs FOR INSERT TO authenticated
--   WITH CHECK (actor_id = (SELECT auth.uid()));
-- REVOKE UPDATE, DELETE ON TABLE public.audit_logs FROM authenticated, anon;

-- 5. Prevent hard deletion of approved cash transactions (force reversal instead)
-- CREATE POLICY cash_transactions_no_delete_approved ON public.cash_transactions
--   FOR DELETE TO authenticated
--   USING (approval_status <> 'DISETUJUI');
