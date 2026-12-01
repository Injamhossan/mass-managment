-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 001: Core Normalized PostgreSQL Schema, Constraints & Indexes
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. profiles (mirrors auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_lower_email ON public.profiles (LOWER(email));

-- ----------------------------------------------------------------------------
-- 2. houses
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.houses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  address TEXT,
  currency_code TEXT NOT NULL DEFAULT 'BDT',
  currency_symbol TEXT NOT NULL DEFAULT '৳',
  shared_expense_policy TEXT NOT NULL DEFAULT 'equal_active'
    CHECK (shared_expense_policy IN ('equal_active', 'proportional_meals')),
  invite_code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_houses_invite_code ON public.houses (invite_code);

-- ----------------------------------------------------------------------------
-- 3. house_members
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.house_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) >= 1),
  email TEXT,
  phone TEXT,
  room_number TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
  deactivated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce strictly ONE active primary admin per house at the database level
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_admin_per_house
  ON public.house_members (house_id)
  WHERE role = 'admin' AND status = 'active';

-- Prevent linking the same user account twice to the same house
CREATE UNIQUE INDEX IF NOT EXISTS idx_house_members_unique_user
  ON public.house_members (house_id, user_id)
  WHERE user_id IS NOT NULL;

-- Prevent duplicate emails in the same house
CREATE UNIQUE INDEX IF NOT EXISTS idx_house_members_unique_email
  ON public.house_members (house_id, LOWER(email))
  WHERE email IS NOT NULL AND trim(email) <> '';

CREATE INDEX IF NOT EXISTS idx_house_members_house_status ON public.house_members (house_id, status);
CREATE INDEX IF NOT EXISTS idx_house_members_user_id ON public.house_members (user_id);

-- ----------------------------------------------------------------------------
-- 4. monthly_periods
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100),
  month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
  label TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  shared_expense_policy TEXT NOT NULL DEFAULT 'equal_active'
    CHECK (shared_expense_policy IN ('equal_active', 'proportional_meals')),
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reopened_at TIMESTAMPTZ,
  reopened_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reopen_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_monthly_periods_house_year_month UNIQUE (house_id, year, month),
  CONSTRAINT chk_monthly_period_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_monthly_periods_house_ym
  ON public.monthly_periods (house_id, year DESC, month DESC);

-- ----------------------------------------------------------------------------
-- 5. expense_categories
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  slug TEXT NOT NULL,
  is_meal_related BOOLEAN NOT NULL DEFAULT TRUE,
  color TEXT NOT NULL DEFAULT '#2563eb',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_system BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_expense_categories_house_slug UNIQUE (house_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_expense_categories_house ON public.expense_categories (house_id, sort_order);

-- ----------------------------------------------------------------------------
-- 6. meal_entries
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.monthly_periods(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES public.house_members(id) ON DELETE RESTRICT,
  meal_date DATE NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner')),
  quantity NUMERIC(3,1) NOT NULL CHECK (quantity IN (0, 0.5, 1, 1.5, 2)),
  note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Prevent duplicate entries for the same member, date, and meal category
  CONSTRAINT uq_meal_entries_unique_slot UNIQUE (house_id, member_id, meal_date, meal_type)
);

CREATE INDEX IF NOT EXISTS idx_meal_entries_period_date ON public.meal_entries (period_id, meal_date);
CREATE INDEX IF NOT EXISTS idx_meal_entries_period_member ON public.meal_entries (period_id, member_id);
CREATE INDEX IF NOT EXISTS idx_meal_entries_house_date ON public.meal_entries (house_id, meal_date);

-- ----------------------------------------------------------------------------
-- 7. expenses (Bazar & House Expenses)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.monthly_periods(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  purchase_date DATE NOT NULL,
  purchased_by_member_id UUID NOT NULL REFERENCES public.house_members(id) ON DELETE RESTRICT,
  payment_source TEXT NOT NULL CHECK (payment_source IN ('personal', 'common_fund')),
  paid_by_member_id UUID REFERENCES public.house_members(id) ON DELETE RESTRICT,
  payment_method TEXT NOT NULL DEFAULT 'cash'
    CHECK (payment_method IN ('cash', 'bkash', 'nagad', 'rocket', 'bank', 'other')),
  is_meal_related BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  receipt_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Strictly separate personal out-of-pocket payments from common-fund spending
  CONSTRAINT chk_expense_payment_source_payer CHECK (
    (payment_source = 'personal' AND paid_by_member_id IS NOT NULL)
    OR
    (payment_source = 'common_fund' AND paid_by_member_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_expenses_period_status ON public.expenses (period_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_period_date ON public.expenses (period_id, purchase_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_house_status ON public.expenses (house_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON public.expenses (paid_by_member_id) WHERE paid_by_member_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 8. collections (Money Collections)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.monthly_periods(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES public.house_members(id) ON DELETE RESTRICT,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  collection_date DATE NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'bkash', 'nagad', 'rocket', 'bank', 'other')),
  transaction_ref TEXT,
  note TEXT,
  receipt_url TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collections_period_status ON public.collections (period_id, status);
CREATE INDEX IF NOT EXISTS idx_collections_period_member ON public.collections (period_id, member_id);
CREATE INDEX IF NOT EXISTS idx_collections_house_status ON public.collections (house_id, status);

-- ----------------------------------------------------------------------------
-- 9. settlement_records (Monthly Settlement Snapshots & Payout Tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.settlement_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.monthly_periods(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.house_members(id) ON DELETE RESTRICT,
  total_meals NUMERIC(10,1) NOT NULL DEFAULT 0,
  meal_rate NUMERIC(12,4),
  meal_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  shared_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_allocated_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  approved_contributions NUMERIC(12,2) NOT NULL DEFAULT 0,
  personal_expenses_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  settlement_status TEXT NOT NULL DEFAULT 'settled'
    CHECK (settlement_status IN ('to_pay', 'to_receive', 'settled')),
  is_paid_settled BOOLEAN NOT NULL DEFAULT FALSE,
  settled_at TIMESTAMPTZ,
  settled_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_settlement_period_member UNIQUE (period_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_settlement_records_period ON public.settlement_records (period_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_house ON public.settlement_records (house_id);

-- ----------------------------------------------------------------------------
-- 10. audit_logs (Immutable Change History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  house_id UUID NOT NULL REFERENCES public.houses(id) ON DELETE CASCADE,
  period_id UUID REFERENCES public.monthly_periods(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  reason TEXT,
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_house_created ON public.audit_logs (house_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (house_id, entity_type, created_at DESC);
