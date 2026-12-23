-- ============================================================================
-- PagiFarm OS — Additive Migration 0001: Extended Domain Entities
-- Status: ARTIFAK PENGEMBANGAN — BELUM DIEKSEKUSI KE DATABASE PRODUKSI
-- Catatan:
--   9 tabel inti diasumsikan telah tersedia dari docs/schema-initial.sql:
--   staff_profiles, growing_areas, crop_varieties, planting_cycles,
--   monitoring_logs, harvest_records, incidents, incident_history,
--   cash_transactions.
--   Berkas referensi docs/schema-initial.sql tidak dapat dibaca secara langsung
--   karena repositori privat tidak dapat diakses dari lingkungan ini.
--   Tinjau tipe kolom FK sebelum menerapkan migrasi ini ke database live!
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Nursery & Seedling Management
CREATE TABLE IF NOT EXISTS nursery_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code text NOT NULL UNIQUE,
  sowing_date date NOT NULL,
  crop_variety_id uuid NOT NULL REFERENCES crop_varieties(id),
  nursery_area_id uuid NOT NULL REFERENCES growing_areas(id),
  seed_lot text,
  seeds_sown integer NOT NULL CHECK (seeds_sown > 0),
  successful_seedlings integer NOT NULL DEFAULT 0 CHECK (successful_seedlings >= 0 AND successful_seedlings <= seeds_sown),
  failed_seedlings integer NOT NULL DEFAULT 0 CHECK (failed_seedlings >= 0),
  transplanted_seedlings integer NOT NULL DEFAULT 0 CHECK (transplanted_seedlings >= 0),
  rejected_seedlings integer NOT NULL DEFAULT 0 CHECK (rejected_seedlings >= 0),
  expected_transplant_date date NOT NULL,
  actual_transplant_date date,
  responsible_id uuid NOT NULL REFERENCES staff_profiles(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (transplanted_seedlings + rejected_seedlings <= successful_seedlings)
);

CREATE TABLE IF NOT EXISTS transplant_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nursery_batch_id uuid NOT NULL REFERENCES nursery_batches(id),
  planting_cycle_id uuid NOT NULL REFERENCES planting_cycles(id),
  area_id uuid NOT NULL REFERENCES growing_areas(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  transplant_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Tasks
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_code text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  area_id uuid REFERENCES growing_areas(id),
  planting_cycle_id uuid REFERENCES planting_cycles(id),
  incident_id uuid REFERENCES incidents(id),
  assigned_to_id uuid NOT NULL REFERENCES staff_profiles(id),
  start_date date NOT NULL,
  due_date date NOT NULL,
  priority text NOT NULL CHECK (priority IN ('RENDAH', 'SEDANG', 'TINGGI')),
  status text NOT NULL CHECK (status IN ('BELUM_DIKERJAKAN', 'SEDANG_DIKERJAKAN', 'MENUNGGU_VERIFIKASI', 'SELESAI', 'DIBATALKAN')),
  is_recurring boolean NOT NULL DEFAULT false,
  recurrence_key text UNIQUE,
  completion_notes text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Inventory Ledger
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_person text,
  phone text,
  address text,
  category text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  unit text NOT NULL,
  opening_balance numeric(14,3) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  min_stock numeric(14,3) NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  storage_location text,
  supplier_id uuid REFERENCES suppliers(id),
  purchase_price_idr bigint NOT NULL DEFAULT 0 CHECK (purchase_price_idr >= 0),
  expiry_date date,
  lot_number text,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES inventory_items(id),
  movement_date date NOT NULL,
  movement_type text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('IN', 'OUT')),
  quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
  reference_type text,
  reference_id uuid,
  idempotency_key text UNIQUE,
  actor_id uuid NOT NULL REFERENCES staff_profiles(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inv_movements_item_date ON inventory_movements(item_id, movement_date DESC);

-- 4. Purchasing
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_code text NOT NULL UNIQUE,
  supplier_id uuid NOT NULL REFERENCES suppliers(id),
  purchase_date date NOT NULL,
  received_date date,
  discount_idr bigint NOT NULL DEFAULT 0 CHECK (discount_idr >= 0),
  additional_cost_idr bigint NOT NULL DEFAULT 0 CHECK (additional_cost_idr >= 0),
  total_idr bigint NOT NULL CHECK (total_idr >= 0),
  payment_status text NOT NULL CHECK (payment_status IN ('BELUM_DIBAYAR', 'DIBAYAR_SEBAGIAN', 'LUNAS', 'JATUH_TEMPO')),
  inventory_received boolean NOT NULL DEFAULT false,
  idempotency_key text NOT NULL UNIQUE,
  notes text,
  created_by_id uuid NOT NULL REFERENCES staff_profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id),
  quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
  unit_price_idr bigint NOT NULL CHECK (unit_price_idr >= 0),
  subtotal_idr bigint NOT NULL CHECK (subtotal_idr >= 0)
);

-- 5. Packing & Traceability
CREATE TABLE IF NOT EXISTS packing_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  packing_code text NOT NULL UNIQUE,
  harvest_record_id uuid NOT NULL REFERENCES harvest_records(id),
  crop_variety_id uuid NOT NULL REFERENCES crop_varieties(id),
  packing_date date NOT NULL,
  available_input_grams integer NOT NULL CHECK (available_input_grams >= 0),
  pack_size_grams integer NOT NULL CHECK (pack_size_grams > 0),
  pack_count integer NOT NULL CHECK (pack_count > 0),
  packed_weight_grams integer NOT NULL CHECK (packed_weight_grams > 0),
  remaining_weight_grams integer NOT NULL CHECK (remaining_weight_grams >= 0),
  loss_weight_grams integer NOT NULL CHECK (loss_weight_grams >= 0),
  responsible_id uuid NOT NULL REFERENCES staff_profiles(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (packed_weight_grams + remaining_weight_grams + loss_weight_grams <= available_input_grams)
);

-- 6. Commercial: Customers, Sales, Invoices, Payments
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code text NOT NULL UNIQUE,
  name text NOT NULL,
  business_name text,
  category text NOT NULL,
  contact_person text,
  phone text,
  address text,
  payment_terms_days integer NOT NULL DEFAULT 0 CHECK (payment_terms_days >= 0),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES customers(id),
  order_date date NOT NULL,
  delivery_date date NOT NULL,
  discount_idr bigint NOT NULL DEFAULT 0 CHECK (discount_idr >= 0),
  delivery_fee_idr bigint NOT NULL DEFAULT 0 CHECK (delivery_fee_idr >= 0),
  total_idr bigint NOT NULL CHECK (total_idr >= 0),
  payment_terms_days integer NOT NULL DEFAULT 0,
  order_status text NOT NULL,
  payment_status text NOT NULL,
  inventory_dispatched boolean NOT NULL DEFAULT false,
  notes text,
  created_by_id uuid NOT NULL REFERENCES staff_profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
  crop_variety_id uuid NOT NULL REFERENCES crop_varieties(id),
  quantity_kg numeric(10,3) NOT NULL CHECK (quantity_kg > 0),
  unit_price_idr bigint NOT NULL CHECK (unit_price_idr >= 0),
  subtotal_idr bigint NOT NULL CHECK (subtotal_idr >= 0)
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  sales_order_id uuid NOT NULL REFERENCES sales_orders(id),
  customer_id uuid NOT NULL REFERENCES customers(id),
  invoice_date date NOT NULL,
  due_date date NOT NULL,
  original_amount_idr bigint NOT NULL CHECK (original_amount_idr >= 0),
  paid_amount_idr bigint NOT NULL DEFAULT 0 CHECK (paid_amount_idr >= 0),
  credit_amount_idr bigint NOT NULL DEFAULT 0 CHECK (credit_amount_idr >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (paid_amount_idr + credit_amount_idr <= original_amount_idr)
);

CREATE TABLE IF NOT EXISTS financial_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  account_type text NOT NULL CHECK (account_type IN ('KAS_TUNAI', 'REKENING_BANK', 'EWALLET')),
  opening_balance_idr bigint NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_code text NOT NULL UNIQUE,
  invoice_id uuid NOT NULL REFERENCES invoices(id),
  customer_id uuid NOT NULL REFERENCES customers(id),
  payment_date date NOT NULL,
  amount_idr bigint NOT NULL CHECK (amount_idr > 0),
  method text NOT NULL,
  cash_account_id uuid NOT NULL REFERENCES financial_accounts(id),
  idempotency_key text NOT NULL UNIQUE,
  recorded_by_id uuid NOT NULL REFERENCES staff_profiles(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Audit Logs & App Settings
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES staff_profiles(id),
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS application_settings (
  id text PRIMARY KEY DEFAULT 'default',
  farm_name text NOT NULL DEFAULT 'PagiFarm Bogor',
  farm_location text NOT NULL DEFAULT 'Bogor, Jawa Barat, Indonesia',
  approaching_harvest_days integer NOT NULL DEFAULT 3,
  default_survival_pct numeric(5,2) NOT NULL DEFAULT 92.00,
  default_loss_pct numeric(5,2) NOT NULL DEFAULT 5.00,
  updated_at timestamptz NOT NULL DEFAULT now()
);
