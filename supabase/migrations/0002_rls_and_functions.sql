-- ============================================================================
-- PagiFarm OS — Additive Migration 0002: Row Level Security (RLS)
-- Status: ARTIFAK PENGEMBANGAN — BELUM DIEKSEKUSI KE DATABASE PRODUKSI
-- Prinsip: Least-privilege, verifikasi peran sisi server via auth.uid()
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_active_staff_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role::text
  FROM public.staff_profiles
  WHERE id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

-- Enable RLS on all newly created tables
ALTER TABLE nursery_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE transplant_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE packing_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE application_settings ENABLE ROW LEVEL SECURITY;

-- Operational tables: OWNER, MANAGER, OPERATOR
CREATE POLICY nursery_read_ops ON nursery_batches
  FOR SELECT USING (public.get_active_staff_role() IN ('OWNER', 'MANAGER', 'OPERATOR'));
CREATE POLICY nursery_write_mgr ON nursery_batches
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'MANAGER'));

CREATE POLICY tasks_read_ops ON tasks
  FOR SELECT USING (public.get_active_staff_role() IN ('OWNER', 'MANAGER', 'OPERATOR'));
CREATE POLICY tasks_write_mgr ON tasks
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'MANAGER'));

CREATE POLICY inventory_read_staff ON inventory_items
  FOR SELECT USING (public.get_active_staff_role() IN ('OWNER', 'MANAGER', 'OPERATOR', 'FINANCE', 'MARKETING'));
CREATE POLICY inventory_write_mgr ON inventory_items
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'MANAGER'));

-- Commercial tables: OWNER, FINANCE, MARKETING (read-only/restricted for others)
CREATE POLICY customers_access ON customers
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'FINANCE', 'MARKETING'));
CREATE POLICY sales_orders_access ON sales_orders
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'FINANCE', 'MARKETING'));
CREATE POLICY invoices_access ON invoices
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'FINANCE', 'MARKETING'));

-- Financial tables: strictly OWNER & FINANCE only (prevent OPERATOR/MARKETING access)
CREATE POLICY financial_accounts_access ON financial_accounts
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'FINANCE'));
CREATE POLICY payments_access ON payments
  FOR ALL USING (public.get_active_staff_role() IN ('OWNER', 'FINANCE'));

-- Audit logs: OWNER read-only; inserts via server/trigger
CREATE POLICY audit_logs_owner_read ON audit_logs
  FOR SELECT USING (public.get_active_staff_role() = 'OWNER');

-- Settings: all active staff read, OWNER write
CREATE POLICY settings_read_all ON application_settings
  FOR SELECT USING (public.get_active_staff_role() IS NOT NULL);
CREATE POLICY settings_owner_write ON application_settings
  FOR ALL USING (public.get_active_staff_role() = 'OWNER');
