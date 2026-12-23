-- PagiFarm OS — Migration 0000: Core Initial Schema (Reproducible from Empty Database)
-- Derived from src/types/entities.ts so 0001 -> 0002 -> 0003 run cleanly from scratch.
-- Review column types & constraints before applying to Supabase staging/production.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  username text UNIQUE,
  full_name text NOT NULL,
  phone text,
  role text NOT NULL CHECK (role IN ('OWNER', 'MANAGER', 'OPERATOR', 'FINANCE', 'MARKETING')),
  is_active boolean NOT NULL DEFAULT true,
  finance_delegated boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.growing_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  zone text NOT NULL,
  installation_type text NOT NULL,
  area_function text NOT NULL CHECK (area_function IN ('production', 'nursery', 'display', 'support')),
  capacity_holes integer CHECK (capacity_holes IS NULL OR capacity_holes >= 0),
  occupied_holes integer NOT NULL DEFAULT 0 CHECK (occupied_holes >= 0),
  verification_status text NOT NULL CHECK (verification_status IN ('verified', 'unverified', 'provisional')),
  operational_status text NOT NULL,
  notes text,
  map_x numeric NOT NULL DEFAULT 0,
  map_y numeric NOT NULL DEFAULT 0,
  map_w numeric NOT NULL DEFAULT 0,
  map_h numeric NOT NULL DEFAULT 0,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.crop_varieties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_name text NOT NULL,
  variety_name text NOT NULL,
  category text NOT NULL,
  nursery_days integer,
  harvest_days integer,
  harvest_age_basis text NOT NULL CHECK (harvest_age_basis IN ('sowing', 'transplant')),
  target_weight_grams integer,
  expected_survival_pct numeric,
  expected_loss_pct numeric,
  plants_per_hole integer NOT NULL DEFAULT 1 CHECK (plants_per_hole > 0),
  ph_min numeric,
  ph_max numeric,
  ec_min numeric,
  ec_max numeric,
  ppm_min integer,
  ppm_max integer,
  water_temp_min numeric,
  water_temp_max numeric,
  harvest_method text NOT NULL CHECK (harvest_method IN ('single', 'partial', 'repeated_cutting')),
  verification_status text NOT NULL DEFAULT 'unverified',
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.planting_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code text NOT NULL UNIQUE,
  sowing_date date NOT NULL,
  transplant_date date,
  crop_variety_id uuid NOT NULL REFERENCES public.crop_varieties(id),
  area_id uuid NOT NULL REFERENCES public.growing_areas(id),
  occupied_holes integer NOT NULL CHECK (occupied_holes >= 0),
  transplanted_plants integer NOT NULL CHECK (transplanted_plants >= 0),
  confirmed_mortality integer NOT NULL DEFAULT 0 CHECK (confirmed_mortality >= 0),
  target_weight_grams integer,
  harvest_days integer,
  harvest_age_basis text NOT NULL,
  survival_pct_snapshot numeric,
  loss_pct_snapshot numeric,
  original_estimated_harvest_date date,
  original_estimated_gross_grams integer,
  original_estimated_net_grams integer,
  responsible_id uuid REFERENCES public.staff_profiles(id),
  status text NOT NULL,
  notes text,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.monitoring_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_date date NOT NULL,
  inspection_time text NOT NULL,
  shift text NOT NULL CHECK (shift IN ('PAGI', 'SORE')),
  area_id uuid NOT NULL REFERENCES public.growing_areas(id),
  employee_id uuid NOT NULL REFERENCES public.staff_profiles(id),
  ph numeric,
  ppm integer,
  ec numeric,
  water_temp_c numeric,
  ambient_temp_c numeric,
  humidity_pct numeric,
  water_level text,
  pump_condition text,
  water_circulation text,
  gully_cleanliness text,
  area_cleanliness text,
  plant_condition text,
  pest_observation text,
  corrective_action text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (area_id, inspection_date, shift)
);

CREATE TABLE IF NOT EXISTS public.harvest_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  harvest_code text NOT NULL UNIQUE,
  planting_cycle_id uuid NOT NULL REFERENCES public.planting_cycles(id),
  harvest_date date NOT NULL,
  harvest_time text,
  crop_variety_id uuid NOT NULL REFERENCES public.crop_varieties(id),
  area_id uuid NOT NULL REFERENCES public.growing_areas(id),
  harvested_plants integer NOT NULL CHECK (harvested_plants >= 0),
  gross_weight_grams integer NOT NULL CHECK (gross_weight_grams >= 0),
  saleable_weight_grams integer NOT NULL CHECK (saleable_weight_grams >= 0),
  rejected_weight_grams integer NOT NULL CHECK (rejected_weight_grams >= 0),
  loss_weight_grams integer NOT NULL CHECK (loss_weight_grams >= 0),
  quality_grade text,
  responsible_id uuid REFERENCES public.staff_profiles(id),
  notes text,
  inventory_posted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (gross_weight_grams = saleable_weight_grams + rejected_weight_grams + loss_weight_grams)
);

CREATE TABLE IF NOT EXISTS public.incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_code text NOT NULL UNIQUE,
  detected_at timestamptz NOT NULL DEFAULT now(),
  area_id uuid REFERENCES public.growing_areas(id),
  category text NOT NULL,
  title text NOT NULL,
  description text,
  risk_level text NOT NULL CHECK (risk_level IN ('RENDAH', 'SEDANG', 'TINGGI')),
  affected_plants integer,
  reporter_id uuid REFERENCES public.staff_profiles(id),
  responsible_id uuid REFERENCES public.staff_profiles(id),
  corrective_action text,
  deadline_date date,
  resolved_at timestamptz,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.incident_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id uuid NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.staff_profiles(id),
  from_status text,
  to_status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_code text NOT NULL UNIQUE,
  transaction_date date NOT NULL,
  type text NOT NULL CHECK (type IN ('PEMASUKAN', 'PENGELUARAN', 'TRANSFER_INTERNAL', 'SETORAN_MODAL', 'PENARIKAN_PEMILIK', 'KOREKSI')),
  category text NOT NULL,
  description text NOT NULL,
  amount_idr bigint NOT NULL CHECK (amount_idr > 0),
  account_id text NOT NULL,
  payment_method text,
  customer_id text,
  invoice_id text,
  responsible_id uuid REFERENCES public.staff_profiles(id),
  approval_status text NOT NULL DEFAULT 'MENUNGGU' CHECK (approval_status IN ('MENUNGGU', 'DISETUJUI', 'DIBATALKAN')),
  idempotency_key text UNIQUE,
  reversal_of_id uuid REFERENCES public.cash_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  actor_name text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
