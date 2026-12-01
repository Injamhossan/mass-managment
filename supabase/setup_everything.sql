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
-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 002: Security-Definer Helpers, Row Level Security (RLS) & RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper Functions (SECURITY DEFINER to avoid RLS recursion)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_house_member(p_house_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.house_members hm
    WHERE hm.house_id = p_house_id
      AND hm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_house_member(p_house_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.house_members hm
    WHERE hm.house_id = p_house_id
      AND hm.user_id = auth.uid()
      AND hm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_house_admin(p_house_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.house_members hm
    WHERE hm.house_id = p_house_id
      AND hm.user_id = auth.uid()
      AND hm.role = 'admin'
      AND hm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_member_id(p_house_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT hm.id
  FROM public.house_members hm
  WHERE hm.house_id = p_house_id
    AND hm.user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_period_open(p_period_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.monthly_periods mp
    WHERE mp.id = p_period_id
      AND mp.status = 'open'
  );
$$;

CREATE OR REPLACE FUNCTION public.shares_house_with(p_other_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.house_members hm1
    JOIN public.house_members hm2 ON hm1.house_id = hm2.house_id
    WHERE hm1.user_id = auth.uid()
      AND hm2.user_id = p_other_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_i INTEGER;
BEGIN
  LOOP
    v_code := 'MESS-';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.houses WHERE invite_code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_house_id UUID,
  p_period_id UUID,
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_old_data JSONB DEFAULT NULL,
  p_new_data JSONB DEFAULT NULL,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_name TEXT;
BEGIN
  SELECT COALESCE(NULLIF(trim(full_name), ''), email)
  INTO v_actor_name
  FROM public.profiles
  WHERE id = auth.uid();

  INSERT INTO public.audit_logs (
    house_id, period_id, actor_user_id, actor_name,
    action, entity_type, entity_id, reason, old_data, new_data
  ) VALUES (
    p_house_id, p_period_id, auth.uid(), COALESCE(v_actor_name, 'System'),
    p_action, p_entity_type, p_entity_id, p_reason, p_old_data, p_new_data
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- Enable RLS on all tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.houses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.house_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- RLS Policies: profiles
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_house_with(id));

DROP POLICY IF EXISTS profiles_insert ON public.profiles;
CREATE POLICY profiles_insert ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ----------------------------------------------------------------------------
-- RLS Policies: houses
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS houses_select ON public.houses;
CREATE POLICY houses_select ON public.houses
  FOR SELECT TO authenticated
  USING (public.is_house_member(id));

DROP POLICY IF EXISTS houses_update_admin ON public.houses;
CREATE POLICY houses_update_admin ON public.houses
  FOR UPDATE TO authenticated
  USING (public.is_house_admin(id))
  WITH CHECK (public.is_house_admin(id));

-- ----------------------------------------------------------------------------
-- RLS Policies: house_members
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS house_members_select ON public.house_members;
CREATE POLICY house_members_select ON public.house_members
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS house_members_insert_admin ON public.house_members;
CREATE POLICY house_members_insert_admin ON public.house_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_house_admin(house_id));

DROP POLICY IF EXISTS house_members_update_admin ON public.house_members;
CREATE POLICY house_members_update_admin ON public.house_members
  FOR UPDATE TO authenticated
  USING (public.is_house_admin(house_id))
  WITH CHECK (public.is_house_admin(house_id));

DROP POLICY IF EXISTS house_members_delete_admin ON public.house_members;
CREATE POLICY house_members_delete_admin ON public.house_members
  FOR DELETE TO authenticated
  USING (public.is_house_admin(house_id) AND role <> 'admin');

-- ----------------------------------------------------------------------------
-- RLS Policies: monthly_periods
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS monthly_periods_select ON public.monthly_periods;
CREATE POLICY monthly_periods_select ON public.monthly_periods
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS monthly_periods_insert_admin ON public.monthly_periods;
CREATE POLICY monthly_periods_insert_admin ON public.monthly_periods
  FOR INSERT TO authenticated
  WITH CHECK (public.is_house_admin(house_id));

DROP POLICY IF EXISTS monthly_periods_update_admin ON public.monthly_periods;
CREATE POLICY monthly_periods_update_admin ON public.monthly_periods
  FOR UPDATE TO authenticated
  USING (public.is_house_admin(house_id))
  WITH CHECK (public.is_house_admin(house_id));

-- ----------------------------------------------------------------------------
-- RLS Policies: expense_categories
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS expense_categories_select ON public.expense_categories;
CREATE POLICY expense_categories_select ON public.expense_categories
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS expense_categories_insert_admin ON public.expense_categories;
CREATE POLICY expense_categories_insert_admin ON public.expense_categories
  FOR INSERT TO authenticated
  WITH CHECK (public.is_house_admin(house_id));

DROP POLICY IF EXISTS expense_categories_update_admin ON public.expense_categories;
CREATE POLICY expense_categories_update_admin ON public.expense_categories
  FOR UPDATE TO authenticated
  USING (public.is_house_admin(house_id))
  WITH CHECK (public.is_house_admin(house_id));

DROP POLICY IF EXISTS expense_categories_delete_admin ON public.expense_categories;
CREATE POLICY expense_categories_delete_admin ON public.expense_categories
  FOR DELETE TO authenticated
  USING (public.is_house_admin(house_id) AND is_system = FALSE);

-- ----------------------------------------------------------------------------
-- RLS Policies: meal_entries
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS meal_entries_select ON public.meal_entries;
CREATE POLICY meal_entries_select ON public.meal_entries
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS meal_entries_insert ON public.meal_entries;
CREATE POLICY meal_entries_insert ON public.meal_entries
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND member_id = public.current_member_id(house_id)
      )
    )
  );

DROP POLICY IF EXISTS meal_entries_update ON public.meal_entries;
CREATE POLICY meal_entries_update ON public.meal_entries
  FOR UPDATE TO authenticated
  USING (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND member_id = public.current_member_id(house_id)
      )
    )
  )
  WITH CHECK (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND member_id = public.current_member_id(house_id)
      )
    )
  );

DROP POLICY IF EXISTS meal_entries_delete ON public.meal_entries;
CREATE POLICY meal_entries_delete ON public.meal_entries
  FOR DELETE TO authenticated
  USING (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND member_id = public.current_member_id(house_id)
      )
    )
  );

-- ----------------------------------------------------------------------------
-- RLS Policies: expenses
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS expenses_select ON public.expenses;
CREATE POLICY expenses_select ON public.expenses
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS expenses_insert ON public.expenses;
CREATE POLICY expenses_insert ON public.expenses
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND submitted_by = auth.uid()
        AND purchased_by_member_id = public.current_member_id(house_id)
        AND (
          payment_source = 'common_fund'
          OR paid_by_member_id = public.current_member_id(house_id)
        )
      )
    )
  );

DROP POLICY IF EXISTS expenses_update ON public.expenses;
CREATE POLICY expenses_update ON public.expenses
  FOR UPDATE TO authenticated
  USING (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND submitted_by = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND submitted_by = auth.uid()
        AND purchased_by_member_id = public.current_member_id(house_id)
        AND (
          payment_source = 'common_fund'
          OR paid_by_member_id = public.current_member_id(house_id)
        )
      )
    )
  );

DROP POLICY IF EXISTS expenses_delete ON public.expenses;
CREATE POLICY expenses_delete ON public.expenses
  FOR DELETE TO authenticated
  USING (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND submitted_by = auth.uid()
      )
    )
  );

-- ----------------------------------------------------------------------------
-- RLS Policies: collections
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS collections_select ON public.collections;
CREATE POLICY collections_select ON public.collections
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS collections_insert ON public.collections;
CREATE POLICY collections_insert ON public.collections
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND recorded_by = auth.uid()
        AND member_id = public.current_member_id(house_id)
      )
    )
  );

DROP POLICY IF EXISTS collections_update ON public.collections;
CREATE POLICY collections_update ON public.collections
  FOR UPDATE TO authenticated
  USING (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND recorded_by = auth.uid()
        AND member_id = public.current_member_id(house_id)
      )
    )
  )
  WITH CHECK (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND recorded_by = auth.uid()
        AND member_id = public.current_member_id(house_id)
      )
    )
  );

DROP POLICY IF EXISTS collections_delete ON public.collections;
CREATE POLICY collections_delete ON public.collections
  FOR DELETE TO authenticated
  USING (
    public.is_period_open(period_id)
    AND (
      public.is_house_admin(house_id)
      OR (
        public.is_active_house_member(house_id)
        AND status = 'pending'
        AND recorded_by = auth.uid()
        AND member_id = public.current_member_id(house_id)
      )
    )
  );

-- ----------------------------------------------------------------------------
-- RLS Policies: settlement_records
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS settlement_records_select ON public.settlement_records;
CREATE POLICY settlement_records_select ON public.settlement_records
  FOR SELECT TO authenticated
  USING (public.is_house_member(house_id));

DROP POLICY IF EXISTS settlement_records_admin_write ON public.settlement_records;
CREATE POLICY settlement_records_admin_write ON public.settlement_records
  FOR ALL TO authenticated
  USING (public.is_house_admin(house_id))
  WITH CHECK (public.is_house_admin(house_id));

-- ----------------------------------------------------------------------------
-- RLS Policies: audit_logs (Admin read-only; written only by triggers/RPCs)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_house_admin(house_id));

-- ----------------------------------------------------------------------------
-- Transactional RPCs
-- ----------------------------------------------------------------------------

-- 1. Create a new house with the calling user as the sole primary admin,
--    seed all 11 expense categories, and initialize the current monthly period.
CREATE OR REPLACE FUNCTION public.create_house_with_admin(
  p_name TEXT,
  p_address TEXT DEFAULT NULL,
  p_currency_code TEXT DEFAULT 'BDT',
  p_currency_symbol TEXT DEFAULT '৳',
  p_shared_expense_policy TEXT DEFAULT 'equal_active'
)
RETURNS public.houses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_house public.houses%ROWTYPE;
  v_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
  v_month INTEGER := EXTRACT(MONTH FROM CURRENT_DATE)::INTEGER;
  v_start DATE := date_trunc('month', CURRENT_DATE)::DATE;
  v_end DATE := (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE;
  v_label TEXT := trim(to_char(CURRENT_DATE, 'Month')) || ' ' || EXTRACT(YEAR FROM CURRENT_DATE)::TEXT;
  v_period_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Ensure profile exists
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, full_name, email)
    SELECT id, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1)), email
    FROM auth.users WHERE id = v_uid
    RETURNING * INTO v_profile;
  END IF;

  INSERT INTO public.houses (
    name, address, currency_code, currency_symbol, shared_expense_policy, invite_code, created_by
  ) VALUES (
    trim(p_name),
    NULLIF(trim(COALESCE(p_address, '')), ''),
    COALESCE(NULLIF(trim(p_currency_code), ''), 'BDT'),
    COALESCE(NULLIF(trim(p_currency_symbol), ''), '৳'),
    COALESCE(NULLIF(trim(p_shared_expense_policy), ''), 'equal_active'),
    public.generate_invite_code(),
    v_uid
  )
  RETURNING * INTO v_house;

  -- Create primary admin member
  INSERT INTO public.house_members (
    house_id, user_id, display_name, email, phone, role, status
  ) VALUES (
    v_house.id,
    v_uid,
    COALESCE(NULLIF(trim(v_profile.full_name), ''), split_part(v_profile.email, '@', 1)),
    v_profile.email,
    v_profile.phone,
    'admin',
    'active'
  );

  -- Seed all 11 standard categories
  INSERT INTO public.expense_categories (house_id, name, slug, is_meal_related, color, sort_order, is_system)
  VALUES
    (v_house.id, 'Grocery',      'grocery',      TRUE,  '#2563eb', 1,  TRUE),
    (v_house.id, 'Vegetables',   'vegetables',   TRUE,  '#16a34a', 2,  TRUE),
    (v_house.id, 'Fish & Meat',  'fish_meat',    TRUE,  '#dc2626', 3,  TRUE),
    (v_house.id, 'Rice',         'rice',         TRUE,  '#d97706', 4,  TRUE),
    (v_house.id, 'Oil & Spices', 'oil_spices',   TRUE,  '#ca8a04', 5,  TRUE),
    (v_house.id, 'Gas',          'gas',          TRUE,  '#ea580c', 6,  TRUE),
    (v_house.id, 'Water',        'water',        FALSE, '#0284c7', 7,  TRUE),
    (v_house.id, 'Electricity',  'electricity',  FALSE, '#7c3aed', 8,  TRUE),
    (v_house.id, 'Internet',     'internet',     FALSE, '#4f46e5', 9,  TRUE),
    (v_house.id, 'Cleaning',     'cleaning',     FALSE, '#0d9488', 10, TRUE),
    (v_house.id, 'Other',        'other',        FALSE, '#64748b', 11, TRUE);

  -- Initialize current monthly accounting period
  INSERT INTO public.monthly_periods (
    house_id, year, month, label, start_date, end_date, status, shared_expense_policy
  ) VALUES (
    v_house.id, v_year, v_month, v_label, v_start, v_end, 'open', v_house.shared_expense_policy
  )
  RETURNING id INTO v_period_id;

  PERFORM public.write_audit_log(
    v_house.id, v_period_id, 'house_create', 'house', v_house.id,
    NULL, to_jsonb(v_house), 'House created with initial monthly period'
  );

  RETURN v_house;
END;
$$;

-- 2. Join an existing house via invite code (auto-links pre-added member slot by email)
CREATE OR REPLACE FUNCTION public.join_house_by_invite_code(p_invite_code TEXT)
RETURNS public.houses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_house public.houses%ROWTYPE;
  v_existing_member public.house_members%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, full_name, email)
    SELECT id, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1)), email
    FROM auth.users WHERE id = v_uid
    RETURNING * INTO v_profile;
  END IF;

  SELECT * INTO v_house
  FROM public.houses
  WHERE UPPER(invite_code) = UPPER(trim(p_invite_code));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid house invite code. Please check with your House Admin.';
  END IF;

  -- Already linked?
  SELECT * INTO v_existing_member
  FROM public.house_members
  WHERE house_id = v_house.id AND user_id = v_uid;

  IF FOUND THEN
    RETURN v_house;
  END IF;

  -- Check if admin pre-added this email and left user_id unassigned
  SELECT * INTO v_existing_member
  FROM public.house_members
  WHERE house_id = v_house.id
    AND user_id IS NULL
    AND LOWER(email) = LOWER(v_profile.email)
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.house_members
    SET user_id = v_uid,
        status = 'active',
        updated_at = NOW()
    WHERE id = v_existing_member.id;

    PERFORM public.write_audit_log(
      v_house.id, NULL, 'member_account_linked', 'member', v_existing_member.id,
      to_jsonb(v_existing_member),
      jsonb_build_object('user_id', v_uid, 'email', v_profile.email),
      'Member linked login account using house invite code'
    );
  ELSE
    INSERT INTO public.house_members (
      house_id, user_id, display_name, email, phone, role, status
    ) VALUES (
      v_house.id,
      v_uid,
      COALESCE(NULLIF(trim(v_profile.full_name), ''), split_part(v_profile.email, '@', 1)),
      v_profile.email,
      v_profile.phone,
      'member',
      'active'
    )
    RETURNING * INTO v_existing_member;

    PERFORM public.write_audit_log(
      v_house.id, NULL, 'member_joined', 'member', v_existing_member.id,
      NULL, to_jsonb(v_existing_member), 'Member joined house via invite code'
    );
  END IF;

  RETURN v_house;
END;
$$;

-- 3. Automatically ensure the current calendar month period exists for a house
--    (Never deletes or alters previous months' records)
CREATE OR REPLACE FUNCTION public.ensure_current_monthly_period(p_house_id UUID)
RETURNS public.monthly_periods
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
  v_month INTEGER := EXTRACT(MONTH FROM CURRENT_DATE)::INTEGER;
  v_start DATE := date_trunc('month', CURRENT_DATE)::DATE;
  v_end DATE := (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE;
  v_label TEXT := trim(to_char(CURRENT_DATE, 'Month')) || ' ' || EXTRACT(YEAR FROM CURRENT_DATE)::TEXT;
  v_policy TEXT;
  v_period public.monthly_periods%ROWTYPE;
BEGIN
  IF NOT public.is_house_member(p_house_id) THEN
    RAISE EXCEPTION 'Access denied: not a member of this house';
  END IF;

  SELECT * INTO v_period
  FROM public.monthly_periods
  WHERE house_id = p_house_id AND year = v_year AND month = v_month;

  IF FOUND THEN
    RETURN v_period;
  END IF;

  SELECT shared_expense_policy INTO v_policy FROM public.houses WHERE id = p_house_id;

  INSERT INTO public.monthly_periods (
    house_id, year, month, label, start_date, end_date, status, shared_expense_policy
  ) VALUES (
    p_house_id, v_year, v_month, v_label, v_start, v_end, 'open', COALESCE(v_policy, 'equal_active')
  )
  ON CONFLICT (house_id, year, month) DO NOTHING
  RETURNING * INTO v_period;

  IF v_period.id IS NULL THEN
    SELECT * INTO v_period
    FROM public.monthly_periods
    WHERE house_id = p_house_id AND year = v_year AND month = v_month;
  ELSE
    PERFORM public.write_audit_log(
      p_house_id, v_period.id, 'period_auto_created', 'period', v_period.id,
      NULL, to_jsonb(v_period), 'Automatically created new monthly accounting period'
    );
  END IF;

  RETURN v_period;
END;
$$;

-- 4. Admin: Create any specific monthly period
CREATE OR REPLACE FUNCTION public.create_monthly_period(
  p_house_id UUID,
  p_year INTEGER,
  p_month INTEGER,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.monthly_periods
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_start DATE := make_date(p_year, p_month, 1);
  v_end DATE := (make_date(p_year, p_month, 1) + INTERVAL '1 month - 1 day')::DATE;
  v_label TEXT := trim(to_char(make_date(p_year, p_month, 1), 'Month')) || ' ' || p_year::TEXT;
  v_policy TEXT;
  v_period public.monthly_periods%ROWTYPE;
BEGIN
  IF NOT public.is_house_admin(p_house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can create monthly accounting periods';
  END IF;

  SELECT shared_expense_policy INTO v_policy FROM public.houses WHERE id = p_house_id;

  INSERT INTO public.monthly_periods (
    house_id, year, month, label, start_date, end_date, status, shared_expense_policy, notes
  ) VALUES (
    p_house_id, p_year, p_month, v_label, v_start, v_end, 'open',
    COALESCE(v_policy, 'equal_active'), NULLIF(trim(COALESCE(p_notes, '')), '')
  )
  RETURNING * INTO v_period;

  PERFORM public.write_audit_log(
    p_house_id, v_period.id, 'period_created', 'period', v_period.id,
    NULL, to_jsonb(v_period), 'Monthly period created by admin'
  );

  RETURN v_period;
END;
$$;

-- 5. Admin: Close a monthly period & snapshot settlement_records atomically
CREATE OR REPLACE FUNCTION public.close_monthly_period(
  p_period_id UUID,
  p_settlements JSONB DEFAULT '[]'::JSONB,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.monthly_periods
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_old_period JSONB;
  v_item JSONB;
  v_pending_count INTEGER;
BEGIN
  SELECT * INTO v_period FROM public.monthly_periods WHERE id = p_period_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Monthly period not found';
  END IF;

  IF NOT public.is_house_admin(v_period.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can close a monthly period';
  END IF;

  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'This monthly period is already closed';
  END IF;

  -- Guard: prevent closing if there are unresolved pending approvals
  SELECT
    (SELECT COUNT(*) FROM public.expenses WHERE period_id = p_period_id AND status = 'pending')
    + (SELECT COUNT(*) FROM public.collections WHERE period_id = p_period_id AND status = 'pending')
  INTO v_pending_count;

  IF v_pending_count > 0 THEN
    RAISE EXCEPTION 'Cannot close month while % pending expense/collection approval(s) remain. Approve or reject them first.', v_pending_count;
  END IF;

  v_old_period := to_jsonb(v_period);

  -- Snapshot member settlement rows
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_settlements, '[]'::JSONB))
  LOOP
    INSERT INTO public.settlement_records (
      house_id, period_id, member_id,
      total_meals, meal_rate, meal_cost, shared_cost, total_allocated_cost,
      approved_contributions, personal_expenses_paid, net_balance,
      settlement_status, snapshot_at
    ) VALUES (
      v_period.house_id,
      v_period.id,
      (v_item->>'member_id')::UUID,
      COALESCE((v_item->>'total_meals')::NUMERIC, 0),
      NULLIF(v_item->>'meal_rate', '')::NUMERIC,
      COALESCE((v_item->>'meal_cost')::NUMERIC, 0),
      COALESCE((v_item->>'shared_cost')::NUMERIC, 0),
      COALESCE((v_item->>'total_allocated_cost')::NUMERIC, 0),
      COALESCE((v_item->>'approved_contributions')::NUMERIC, 0),
      COALESCE((v_item->>'personal_expenses_paid')::NUMERIC, 0),
      COALESCE((v_item->>'net_balance')::NUMERIC, 0),
      COALESCE(v_item->>'settlement_status', 'settled'),
      NOW()
    )
    ON CONFLICT (period_id, member_id)
    DO UPDATE SET
      total_meals = EXCLUDED.total_meals,
      meal_rate = EXCLUDED.meal_rate,
      meal_cost = EXCLUDED.meal_cost,
      shared_cost = EXCLUDED.shared_cost,
      total_allocated_cost = EXCLUDED.total_allocated_cost,
      approved_contributions = EXCLUDED.approved_contributions,
      personal_expenses_paid = EXCLUDED.personal_expenses_paid,
      net_balance = EXCLUDED.net_balance,
      settlement_status = EXCLUDED.settlement_status,
      snapshot_at = NOW(),
      updated_at = NOW();
  END LOOP;

  UPDATE public.monthly_periods
  SET status = 'closed',
      closed_at = NOW(),
      closed_by = auth.uid(),
      notes = COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), notes),
      updated_at = NOW()
  WHERE id = p_period_id
  RETURNING * INTO v_period;

  PERFORM public.write_audit_log(
    v_period.house_id, v_period.id, 'close_period', 'period', v_period.id,
    v_old_period, to_jsonb(v_period), COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), 'Monthly accounting period closed and settlement snapshotted')
  );

  RETURN v_period;
END;
$$;

-- 6. Admin: Reopen a closed monthly period with a mandatory recorded reason
CREATE OR REPLACE FUNCTION public.reopen_monthly_period(
  p_period_id UUID,
  p_reason TEXT
)
RETURNS public.monthly_periods
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_old_period JSONB;
BEGIN
  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'A reason (at least 3 characters) is required to reopen a closed monthly period';
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = p_period_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Monthly period not found';
  END IF;

  IF NOT public.is_house_admin(v_period.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can reopen a closed monthly period';
  END IF;

  IF v_period.status = 'open' THEN
    RAISE EXCEPTION 'This monthly period is already open';
  END IF;

  v_old_period := to_jsonb(v_period);

  UPDATE public.monthly_periods
  SET status = 'open',
      reopened_at = NOW(),
      reopened_by = auth.uid(),
      reopen_reason = trim(p_reason),
      updated_at = NOW()
  WHERE id = p_period_id
  RETURNING * INTO v_period;

  PERFORM public.write_audit_log(
    v_period.house_id, v_period.id, 'reopen_period', 'period', v_period.id,
    v_old_period, to_jsonb(v_period), trim(p_reason)
  );

  RETURN v_period;
END;
$$;

-- 7. Admin: Approve or Reject a member-submitted expense
CREATE OR REPLACE FUNCTION public.approve_or_reject_expense(
  p_expense_id UUID,
  p_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.expenses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.expenses%ROWTYPE;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Status must be approved or rejected';
  END IF;

  SELECT * INTO v_row FROM public.expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found';
  END IF;

  IF NOT public.is_house_admin(v_row.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can approve or reject expenses';
  END IF;

  IF NOT public.is_period_open(v_row.period_id) THEN
    RAISE EXCEPTION 'Cannot approve or reject expenses in a closed monthly period';
  END IF;

  UPDATE public.expenses
  SET status = p_status,
      approved_by = auth.uid(),
      approved_at = NOW(),
      rejection_reason = CASE WHEN p_status = 'rejected' THEN NULLIF(trim(COALESCE(p_reason, '')), '') ELSE NULL END,
      updated_at = NOW()
  WHERE id = p_expense_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- 8. Admin: Approve or Reject a member-submitted collection
CREATE OR REPLACE FUNCTION public.approve_or_reject_collection(
  p_collection_id UUID,
  p_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.collections
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.collections%ROWTYPE;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Status must be approved or rejected';
  END IF;

  SELECT * INTO v_row FROM public.collections WHERE id = p_collection_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Collection not found';
  END IF;

  IF NOT public.is_house_admin(v_row.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can approve or reject collections';
  END IF;

  IF NOT public.is_period_open(v_row.period_id) THEN
    RAISE EXCEPTION 'Cannot approve or reject collections in a closed monthly period';
  END IF;

  UPDATE public.collections
  SET status = p_status,
      approved_by = auth.uid(),
      approved_at = NOW(),
      rejection_reason = CASE WHEN p_status = 'rejected' THEN NULLIF(trim(COALESCE(p_reason, '')), '') ELSE NULL END,
      updated_at = NOW()
  WHERE id = p_collection_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- 9. Admin: Assign or link a login account to a house member by email
CREATE OR REPLACE FUNCTION public.assign_member_account(
  p_member_id UUID,
  p_email TEXT
)
RETURNS public.house_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member public.house_members%ROWTYPE;
  v_profile_id UUID;
  v_clean_email TEXT := LOWER(trim(COALESCE(p_email, '')));
BEGIN
  SELECT * INTO v_member FROM public.house_members WHERE id = p_member_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found';
  END IF;

  IF NOT public.is_house_admin(v_member.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can assign member login accounts';
  END IF;

  IF v_clean_email = '' THEN
    UPDATE public.house_members
    SET email = NULL, user_id = NULL, updated_at = NOW()
    WHERE id = p_member_id
    RETURNING * INTO v_member;
    RETURN v_member;
  END IF;

  SELECT id INTO v_profile_id
  FROM public.profiles
  WHERE LOWER(email) = v_clean_email
  LIMIT 1;

  UPDATE public.house_members
  SET email = v_clean_email,
      user_id = v_profile_id,
      updated_at = NOW()
  WHERE id = p_member_id
  RETURNING * INTO v_member;

  RETURN v_member;
END;
$$;

-- 10. Admin: Safely delete a member (only if zero financial/meal history) or deactivate
CREATE OR REPLACE FUNCTION public.remove_house_member(p_member_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_member public.house_members%ROWTYPE;
  v_ref_count INTEGER;
BEGIN
  SELECT * INTO v_member FROM public.house_members WHERE id = p_member_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found';
  END IF;

  IF NOT public.is_house_admin(v_member.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can remove members';
  END IF;

  IF v_member.role = 'admin' THEN
    RAISE EXCEPTION 'The primary House Admin cannot be removed';
  END IF;

  SELECT
    (SELECT COUNT(*) FROM public.meal_entries WHERE member_id = p_member_id)
    + (SELECT COUNT(*) FROM public.expenses WHERE purchased_by_member_id = p_member_id OR paid_by_member_id = p_member_id)
    + (SELECT COUNT(*) FROM public.collections WHERE member_id = p_member_id)
    + (SELECT COUNT(*) FROM public.settlement_records WHERE member_id = p_member_id)
  INTO v_ref_count;

  IF v_ref_count > 0 THEN
    UPDATE public.house_members
    SET status = 'inactive', deactivated_at = NOW(), updated_at = NOW()
    WHERE id = p_member_id;

    RETURN jsonb_build_object(
      'action', 'deactivated',
      'message', 'Member has historical accounting records and was deactivated instead of deleted to preserve ledger integrity.'
    );
  END IF;

  DELETE FROM public.house_members WHERE id = p_member_id;
  RETURN jsonb_build_object('action', 'deleted', 'message', 'Member permanently removed.');
END;
$$;

-- 11. Admin: Regenerate house invite code
CREATE OR REPLACE FUNCTION public.regenerate_invite_code(p_house_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
BEGIN
  IF NOT public.is_house_admin(p_house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can regenerate the house invite code';
  END IF;

  v_code := public.generate_invite_code();
  UPDATE public.houses SET invite_code = v_code, updated_at = NOW() WHERE id = p_house_id;

  PERFORM public.write_audit_log(
    p_house_id, NULL, 'invite_code_regenerated', 'house', p_house_id,
    NULL, jsonb_build_object('invite_code', v_code), 'House invite code regenerated'
  );

  RETURN v_code;
END;
$$;

-- 12. Admin: Mark a member's settlement record as paid/settled or unsettled
CREATE OR REPLACE FUNCTION public.toggle_settlement_paid(
  p_period_id UUID,
  p_member_id UUID,
  p_is_settled BOOLEAN,
  p_snapshot JSONB DEFAULT NULL
)
RETURNS public.settlement_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_record public.settlement_records%ROWTYPE;
BEGIN
  SELECT * INTO v_period FROM public.monthly_periods WHERE id = p_period_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Monthly period not found';
  END IF;

  IF NOT public.is_house_admin(v_period.house_id) THEN
    RAISE EXCEPTION 'Only the House Admin can mark settlements as paid';
  END IF;

  INSERT INTO public.settlement_records (
    house_id, period_id, member_id,
    total_meals, meal_rate, meal_cost, shared_cost, total_allocated_cost,
    approved_contributions, personal_expenses_paid, net_balance,
    settlement_status, is_paid_settled, settled_at, settled_by, snapshot_at
  ) VALUES (
    v_period.house_id,
    p_period_id,
    p_member_id,
    COALESCE((p_snapshot->>'total_meals')::NUMERIC, 0),
    NULLIF(p_snapshot->>'meal_rate', '')::NUMERIC,
    COALESCE((p_snapshot->>'meal_cost')::NUMERIC, 0),
    COALESCE((p_snapshot->>'shared_cost')::NUMERIC, 0),
    COALESCE((p_snapshot->>'total_allocated_cost')::NUMERIC, 0),
    COALESCE((p_snapshot->>'approved_contributions')::NUMERIC, 0),
    COALESCE((p_snapshot->>'personal_expenses_paid')::NUMERIC, 0),
    COALESCE((p_snapshot->>'net_balance')::NUMERIC, 0),
    COALESCE(p_snapshot->>'settlement_status', 'settled'),
    p_is_settled,
    CASE WHEN p_is_settled THEN NOW() ELSE NULL END,
    CASE WHEN p_is_settled THEN auth.uid() ELSE NULL END,
    NOW()
  )
  ON CONFLICT (period_id, member_id)
  DO UPDATE SET
    is_paid_settled = p_is_settled,
    settled_at = CASE WHEN p_is_settled THEN NOW() ELSE NULL END,
    settled_by = CASE WHEN p_is_settled THEN auth.uid() ELSE NULL END,
    updated_at = NOW()
  RETURNING * INTO v_record;

  PERFORM public.write_audit_log(
    v_period.house_id, p_period_id,
    CASE WHEN p_is_settled THEN 'settlement_marked_paid' ELSE 'settlement_marked_unpaid' END,
    'settlement', v_record.id, NULL, to_jsonb(v_record), NULL
  );

  RETURN v_record;
END;
$$;
-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 003: Auth Sync, Integrity Guards, Audit Triggers & Receipt Storage
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Auto-create profile on Supabase Auth signup & link any pre-assigned member
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = CASE WHEN trim(public.profiles.full_name) = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END,
    updated_at = NOW();

  -- Automatically link any house_members slot pre-assigned to this email
  UPDATE public.house_members
  SET user_id = NEW.id,
      updated_at = NOW()
  WHERE user_id IS NULL
    AND email IS NOT NULL
    AND LOWER(email) = LOWER(NEW.email);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. Generic updated_at trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_houses_updated_at ON public.houses;
CREATE TRIGGER trg_houses_updated_at BEFORE UPDATE ON public.houses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_house_members_updated_at ON public.house_members;
CREATE TRIGGER trg_house_members_updated_at BEFORE UPDATE ON public.house_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_monthly_periods_updated_at ON public.monthly_periods;
CREATE TRIGGER trg_monthly_periods_updated_at BEFORE UPDATE ON public.monthly_periods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_meal_entries_updated_at ON public.meal_entries;
CREATE TRIGGER trg_meal_entries_updated_at BEFORE UPDATE ON public.meal_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_expenses_updated_at ON public.expenses;
CREATE TRIGGER trg_expenses_updated_at BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_collections_updated_at ON public.collections;
CREATE TRIGGER trg_collections_updated_at BEFORE UPDATE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Server-side Financial & Period Integrity Guards
-- ----------------------------------------------------------------------------

-- Guard meal entries: date must belong to period, period must be open
CREATE OR REPLACE FUNCTION public.guard_meal_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v_period FROM public.monthly_periods WHERE id = OLD.period_id;
    IF v_period.status = 'closed' THEN
      RAISE EXCEPTION 'Cannot delete meal entries in a closed monthly period. Reopen the month first.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = NEW.period_id;
  IF NOT FOUND OR v_period.house_id <> NEW.house_id THEN
    RAISE EXCEPTION 'Invalid monthly period for this house';
  END IF;
  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot modify meal entries in a closed monthly period. Reopen the month first.';
  END IF;
  IF NEW.meal_date < v_period.start_date OR NEW.meal_date > v_period.end_date THEN
    RAISE EXCEPTION 'Meal date % is outside monthly period % (% to %)',
      NEW.meal_date, v_period.label, v_period.start_date, v_period.end_date;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(NEW.created_by, auth.uid());
  END IF;
  NEW.updated_by := auth.uid();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_meal_entry ON public.meal_entries;
CREATE TRIGGER trg_guard_meal_entry
  BEFORE INSERT OR UPDATE OR DELETE ON public.meal_entries
  FOR EACH ROW EXECUTE FUNCTION public.guard_meal_entry();

-- Guard expenses: enforce date bounds, period open, and server-side approval role
CREATE OR REPLACE FUNCTION public.guard_expense()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_is_admin BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v_period FROM public.monthly_periods WHERE id = OLD.period_id;
    IF v_period.status = 'closed' THEN
      RAISE EXCEPTION 'Cannot delete expenses in a closed monthly period. Reopen the month first.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = NEW.period_id;
  IF NOT FOUND OR v_period.house_id <> NEW.house_id THEN
    RAISE EXCEPTION 'Invalid monthly period for this house';
  END IF;
  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot modify expenses in a closed monthly period. Reopen the month first.';
  END IF;
  IF NEW.purchase_date < v_period.start_date OR NEW.purchase_date > v_period.end_date THEN
    RAISE EXCEPTION 'Purchase date % is outside monthly period %', NEW.purchase_date, v_period.label;
  END IF;

  IF NEW.payment_source = 'common_fund' THEN
    NEW.paid_by_member_id := NULL;
  ELSIF NEW.paid_by_member_id IS NULL THEN
    NEW.paid_by_member_id := NEW.purchased_by_member_id;
  END IF;

  v_is_admin := public.is_house_admin(NEW.house_id);
  IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
    IF NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'Only the House Admin can approve or reject expenses';
    END IF;
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.rejection_reason := NULL;
  ELSIF v_is_admin AND NEW.status = 'approved' AND NEW.approved_at IS NULL THEN
    NEW.approved_by := auth.uid();
    NEW.approved_at := NOW();
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.submitted_by := COALESCE(NEW.submitted_by, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_expense ON public.expenses;
CREATE TRIGGER trg_guard_expense
  BEFORE INSERT OR UPDATE OR DELETE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.guard_expense();

-- Guard collections: enforce date bounds, period open, and server-side approval role
CREATE OR REPLACE FUNCTION public.guard_collection()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_is_admin BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v_period FROM public.monthly_periods WHERE id = OLD.period_id;
    IF v_period.status = 'closed' THEN
      RAISE EXCEPTION 'Cannot delete collections in a closed monthly period. Reopen the month first.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = NEW.period_id;
  IF NOT FOUND OR v_period.house_id <> NEW.house_id THEN
    RAISE EXCEPTION 'Invalid monthly period for this house';
  END IF;
  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot modify collections in a closed monthly period. Reopen the month first.';
  END IF;
  IF NEW.collection_date < v_period.start_date OR NEW.collection_date > v_period.end_date THEN
    RAISE EXCEPTION 'Collection date % is outside monthly period %', NEW.collection_date, v_period.label;
  END IF;

  v_is_admin := public.is_house_admin(NEW.house_id);
  IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
    IF NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'Only the House Admin can approve or reject collections';
    END IF;
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.rejection_reason := NULL;
  ELSIF v_is_admin AND NEW.status = 'approved' AND NEW.approved_at IS NULL THEN
    NEW.approved_by := auth.uid();
    NEW.approved_at := NOW();
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.recorded_by := COALESCE(NEW.recorded_by, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_collection ON public.collections;
CREATE TRIGGER trg_guard_collection
  BEFORE INSERT OR UPDATE OR DELETE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.guard_collection();

-- ----------------------------------------------------------------------------
-- 4. Automatic Audit Log Triggers for Financial & Membership Entities
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_table_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entity_type TEXT := TG_ARGV[0];
  v_house_id UUID;
  v_period_id UUID := NULL;
  v_entity_id UUID;
  v_action TEXT;
  v_old JSONB := NULL;
  v_new JSONB := NULL;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new := to_jsonb(NEW);
    v_house_id := (v_new->>'house_id')::UUID;
    v_entity_id := (v_new->>'id')::UUID;
    IF v_new ? 'period_id' THEN v_period_id := NULLIF(v_new->>'period_id', '')::UUID; END IF;
    v_action := 'create';
  ELSIF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_house_id := (v_new->>'house_id')::UUID;
    v_entity_id := (v_new->>'id')::UUID;
    IF v_new ? 'period_id' THEN v_period_id := NULLIF(v_new->>'period_id', '')::UUID; END IF;
    -- Detect status transitions for clear audit actions
    IF (v_old ? 'status') AND (v_old->>'status' IS DISTINCT FROM v_new->>'status') THEN
      IF v_new->>'status' = 'approved' THEN v_action := 'approve';
      ELSIF v_new->>'status' = 'rejected' THEN v_action := 'reject';
      ELSE v_action := 'update';
      END IF;
    ELSE
      v_action := 'update';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    v_house_id := (v_old->>'house_id')::UUID;
    v_entity_id := (v_old->>'id')::UUID;
    IF v_old ? 'period_id' THEN v_period_id := NULLIF(v_old->>'period_id', '')::UUID; END IF;
    v_action := 'delete';
  END IF;

  -- For houses table, id itself is house_id
  IF v_entity_type = 'house' THEN
    v_house_id := v_entity_id;
  END IF;

  IF v_house_id IS NOT NULL THEN
    PERFORM public.write_audit_log(
      v_house_id, v_period_id, v_action, v_entity_type, v_entity_id, v_old, v_new, NULL
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_meal_entries ON public.meal_entries;
CREATE TRIGGER trg_audit_meal_entries
  AFTER INSERT OR UPDATE OR DELETE ON public.meal_entries
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_change('meal_entry');

DROP TRIGGER IF EXISTS trg_audit_expenses ON public.expenses;
CREATE TRIGGER trg_audit_expenses
  AFTER INSERT OR UPDATE OR DELETE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_change('expense');

DROP TRIGGER IF EXISTS trg_audit_collections ON public.collections;
CREATE TRIGGER trg_audit_collections
  AFTER INSERT OR UPDATE OR DELETE ON public.collections
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_change('collection');

DROP TRIGGER IF EXISTS trg_audit_house_members ON public.house_members;
CREATE TRIGGER trg_audit_house_members
  AFTER INSERT OR UPDATE OR DELETE ON public.house_members
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_change('member');

DROP TRIGGER IF EXISTS trg_audit_houses ON public.houses;
CREATE TRIGGER trg_audit_houses
  AFTER UPDATE ON public.houses
  FOR EACH ROW EXECUTE FUNCTION public.audit_table_change('house');

-- ----------------------------------------------------------------------------
-- 5. Supabase Storage Bucket for Expense Receipts (House-Scoped RLS)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  FALSE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS receipts_house_read ON storage.objects;
CREATE POLICY receipts_house_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'receipts'
    AND public.is_house_member((storage.foldername(name))[1]::UUID)
  );

DROP POLICY IF EXISTS receipts_house_upload ON storage.objects;
CREATE POLICY receipts_house_upload ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND public.is_active_house_member((storage.foldername(name))[1]::UUID)
  );

DROP POLICY IF EXISTS receipts_house_delete ON storage.objects;
CREATE POLICY receipts_house_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (
      public.is_house_admin((storage.foldername(name))[1]::UUID)
      OR owner = auth.uid()
    )
  );
-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 004: Admin Power Delegation, Transfer & Last-Admin Protection
--
-- Run this script once in Supabase Dashboard -> SQL Editor on existing projects
-- to allow the House Admin to grant, revoke, or transfer Admin power safely.
-- ============================================================================

-- Allow granting co-admin power (protected by Last-Admin checks in RPCs below)
DROP INDEX IF EXISTS public.idx_one_active_admin_per_house;

-- 1. Admin: Grant or Revoke Admin Power for a house member
CREATE OR REPLACE FUNCTION public.set_member_role(
  p_member_id UUID,
  p_new_role TEXT
)
RETURNS public.house_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.house_members%ROWTYPE;
  v_old_json JSONB;
  v_active_admin_count INTEGER;
BEGIN
  IF p_new_role NOT IN ('admin', 'member') THEN
    RAISE EXCEPTION 'Role must be admin or member';
  END IF;

  SELECT * INTO v_target
  FROM public.house_members
  WHERE id = p_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found';
  END IF;

  IF NOT public.is_house_admin(v_target.house_id) THEN
    RAISE EXCEPTION 'Only a House Admin can grant or revoke admin power';
  END IF;

  IF v_target.role = p_new_role THEN
    RETURN v_target;
  END IF;

  IF p_new_role = 'admin' THEN
    IF v_target.status <> 'active' THEN
      RAISE EXCEPTION 'Only active members can be granted admin power';
    END IF;
    IF v_target.user_id IS NULL THEN
      RAISE EXCEPTION 'This member must have a linked MessMate login account before receiving admin power';
    END IF;
  ELSE
    -- Last-Admin Protection Guard
    SELECT COUNT(*)
    INTO v_active_admin_count
    FROM public.house_members
    WHERE house_id = v_target.house_id
      AND role = 'admin'
      AND status = 'active'
      AND id <> v_target.id;

    IF v_active_admin_count < 1 THEN
      RAISE EXCEPTION 'At least one active House Admin must remain in the house. Grant admin power to another member first.';
    END IF;
  END IF;

  v_old_json := to_jsonb(v_target);

  UPDATE public.house_members
  SET role = p_new_role,
      updated_at = NOW()
  WHERE id = p_member_id
  RETURNING * INTO v_target;

  PERFORM public.write_audit_log(
    v_target.house_id,
    NULL,
    CASE WHEN p_new_role = 'admin' THEN 'admin_granted' ELSE 'admin_revoked' END,
    'member',
    v_target.id,
    v_old_json,
    to_jsonb(v_target),
    CASE
      WHEN p_new_role = 'admin' THEN 'Admin power granted to ' || v_target.display_name
      ELSE 'Admin power revoked from ' || v_target.display_name
    END
  );

  RETURN v_target;
END;
$$;

-- 2. Admin: Atomically transfer admin power to another active linked member
--    (Target becomes 'admin', calling admin steps down to 'member')
CREATE OR REPLACE FUNCTION public.transfer_house_admin(
  p_target_member_id UUID
)
RETURNS public.house_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.house_members%ROWTYPE;
  v_current public.house_members%ROWTYPE;
BEGIN
  SELECT * INTO v_target
  FROM public.house_members
  WHERE id = p_target_member_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target member not found';
  END IF;

  IF NOT public.is_house_admin(v_target.house_id) THEN
    RAISE EXCEPTION 'Only a House Admin can transfer admin power';
  END IF;

  IF v_target.status <> 'active' THEN
    RAISE EXCEPTION 'Target member must be active to become House Admin';
  END IF;

  IF v_target.user_id IS NULL THEN
    RAISE EXCEPTION 'Target member must have a linked login account before transferring admin power';
  END IF;

  SELECT * INTO v_current
  FROM public.house_members
  WHERE house_id = v_target.house_id
    AND user_id = auth.uid()
  FOR UPDATE;

  IF v_current.id = v_target.id THEN
    RAISE EXCEPTION 'You are already a House Admin';
  END IF;

  UPDATE public.house_members
  SET role = 'admin', updated_at = NOW()
  WHERE id = v_target.id
  RETURNING * INTO v_target;

  UPDATE public.house_members
  SET role = 'member', updated_at = NOW()
  WHERE id = v_current.id;

  PERFORM public.write_audit_log(
    v_target.house_id,
    NULL,
    'admin_transferred',
    'member',
    v_target.id,
    jsonb_build_object('previous_admin_id', v_current.id, 'previous_admin_name', v_current.display_name),
    jsonb_build_object('new_admin_id', v_target.id, 'new_admin_name', v_target.display_name),
    'House Admin role transferred from ' || v_current.display_name || ' to ' || v_target.display_name
  );

  RETURN v_target;
END;
$$;
-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 005: Database-Level Security Hardening
--   1. Column-level lock on houses.invite_code (blocks direct PostgREST reads by non-admins)
--   2. Admin-only RPC get_house_invite_code(p_house_id)
--   3. Cross-house FK integrity guards on meal_entries, expenses & collections (prevents IDOR)
-- ============================================================================

-- 1. Lock houses.invite_code at the PostgreSQL privilege level so normal members
--    cannot read invite_code even if they call Supabase PostgREST directly!
REVOKE SELECT ON public.houses FROM authenticated, anon;
GRANT SELECT (
  id,
  name,
  address,
  currency_code,
  currency_symbol,
  shared_expense_policy,
  created_by,
  created_at,
  updated_at
) ON public.houses TO authenticated;

-- Admin-only RPC to fetch the house invite code
CREATE OR REPLACE FUNCTION public.get_house_invite_code(p_house_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
BEGIN
  IF NOT public.is_house_admin(p_house_id) THEN
    RAISE EXCEPTION 'Only House Admins can view the house invite code';
  END IF;

  SELECT invite_code INTO v_code
  FROM public.houses
  WHERE id = p_house_id;

  RETURN COALESCE(v_code, '');
END;
$$;

-- 2. Harden guard_meal_entry(): verify member_id belongs to NEW.house_id
CREATE OR REPLACE FUNCTION public.guard_meal_entry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v_period FROM public.monthly_periods WHERE id = OLD.period_id;
    IF v_period.status = 'closed' THEN
      RAISE EXCEPTION 'Cannot delete meal entries in a closed monthly period. Reopen the month first.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = NEW.period_id;
  IF NOT FOUND OR v_period.house_id <> NEW.house_id THEN
    RAISE EXCEPTION 'Invalid monthly period for this house';
  END IF;
  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot modify meal entries in a closed monthly period. Reopen the month first.';
  END IF;
  IF NEW.meal_date < v_period.start_date OR NEW.meal_date > v_period.end_date THEN
    RAISE EXCEPTION 'Meal date % is outside monthly period % (% to %)',
      NEW.meal_date, v_period.label, v_period.start_date, v_period.end_date;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.house_members hm
    WHERE hm.id = NEW.member_id AND hm.house_id = NEW.house_id
  ) THEN
    RAISE EXCEPTION 'Cross-house member reference is not allowed';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(NEW.created_by, auth.uid());
  END IF;
  NEW.updated_by := auth.uid();

  RETURN NEW;
END;
$$;

-- 3. Harden guard_expense(): verify category, purchaser, payer & receipt path belong to NEW.house_id
CREATE OR REPLACE FUNCTION public.guard_expense()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_is_admin BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v_period FROM public.monthly_periods WHERE id = OLD.period_id;
    IF v_period.status = 'closed' THEN
      RAISE EXCEPTION 'Cannot delete expenses in a closed monthly period. Reopen the month first.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = NEW.period_id;
  IF NOT FOUND OR v_period.house_id <> NEW.house_id THEN
    RAISE EXCEPTION 'Invalid monthly period for this house';
  END IF;
  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot modify expenses in a closed monthly period. Reopen the month first.';
  END IF;
  IF NEW.purchase_date < v_period.start_date OR NEW.purchase_date > v_period.end_date THEN
    RAISE EXCEPTION 'Purchase date % is outside monthly period %', NEW.purchase_date, v_period.label;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.expense_categories ec
    WHERE ec.id = NEW.category_id AND ec.house_id = NEW.house_id
  ) THEN
    RAISE EXCEPTION 'Cross-house expense category is not allowed';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.house_members hm
    WHERE hm.id = NEW.purchased_by_member_id AND hm.house_id = NEW.house_id
  ) THEN
    RAISE EXCEPTION 'Cross-house purchaser reference is not allowed';
  END IF;

  IF NEW.payment_source = 'common_fund' THEN
    NEW.paid_by_member_id := NULL;
  ELSE
    IF NEW.paid_by_member_id IS NULL THEN
      NEW.paid_by_member_id := NEW.purchased_by_member_id;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.house_members hm
      WHERE hm.id = NEW.paid_by_member_id AND hm.house_id = NEW.house_id
    ) THEN
      RAISE EXCEPTION 'Cross-house payer reference is not allowed';
    END IF;
  END IF;

  IF NEW.receipt_url IS NOT NULL AND NEW.receipt_url <> '' THEN
    IF left(NEW.receipt_url, length(NEW.house_id::TEXT) + 1) <> (NEW.house_id::TEXT || '/')
       OR position('..' in NEW.receipt_url) > 0 THEN
      RAISE EXCEPTION 'Invalid receipt storage path for this house';
    END IF;
  END IF;

  v_is_admin := public.is_house_admin(NEW.house_id);
  IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
    IF NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'Only the House Admin can approve or reject expenses';
    END IF;
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.rejection_reason := NULL;
  ELSIF v_is_admin AND NEW.status = 'approved' AND NEW.approved_at IS NULL THEN
    NEW.approved_by := auth.uid();
    NEW.approved_at := NOW();
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.submitted_by := COALESCE(NEW.submitted_by, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

-- 4. Harden guard_collection(): verify member_id belongs to NEW.house_id
CREATE OR REPLACE FUNCTION public.guard_collection()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period public.monthly_periods%ROWTYPE;
  v_is_admin BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO v_period FROM public.monthly_periods WHERE id = OLD.period_id;
    IF v_period.status = 'closed' THEN
      RAISE EXCEPTION 'Cannot delete collections in a closed monthly period. Reopen the month first.';
    END IF;
    RETURN OLD;
  END IF;

  SELECT * INTO v_period FROM public.monthly_periods WHERE id = NEW.period_id;
  IF NOT FOUND OR v_period.house_id <> NEW.house_id THEN
    RAISE EXCEPTION 'Invalid monthly period for this house';
  END IF;
  IF v_period.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot modify collections in a closed monthly period. Reopen the month first.';
  END IF;
  IF NEW.collection_date < v_period.start_date OR NEW.collection_date > v_period.end_date THEN
    RAISE EXCEPTION 'Collection date % is outside monthly period %', NEW.collection_date, v_period.label;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.house_members hm
    WHERE hm.id = NEW.member_id AND hm.house_id = NEW.house_id
  ) THEN
    RAISE EXCEPTION 'Cross-house member reference is not allowed';
  END IF;

  v_is_admin := public.is_house_admin(NEW.house_id);
  IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
    IF NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'Only the House Admin can approve or reject collections';
    END IF;
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.rejection_reason := NULL;
  ELSIF v_is_admin AND NEW.status = 'approved' AND NEW.approved_at IS NULL THEN
    NEW.approved_by := auth.uid();
    NEW.approved_at := NOW();
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.recorded_by := COALESCE(NEW.recorded_by, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;
-- ============================================================================
-- MessMate – Provision or Repair Primary House Admin Account (Idempotent)
-- Email:    admin@mass.com
-- Password: 12345678
--
-- IMPORTANT: Run supabase/schema_all_in_one.sql FIRST, then run this script
-- inside Supabase Dashboard -> SQL Editor.
-- ============================================================================

SET search_path = public, extensions;

DO $$
DECLARE
  v_email TEXT := 'admin@mass.com';
  v_password TEXT := '12345678';
  v_full_name TEXT := 'House Admin';
  v_house_name TEXT := 'MessMate Bachelor House';
  v_user_id UUID;
  v_house_id UUID;
  v_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER;
  v_month INTEGER := EXTRACT(MONTH FROM CURRENT_DATE)::INTEGER;
  v_start DATE := date_trunc('month', CURRENT_DATE)::DATE;
  v_end DATE := (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month - 1 day')::DATE;
  v_label TEXT := trim(to_char(CURRENT_DATE, 'Month')) || ' ' || EXTRACT(YEAR FROM CURRENT_DATE)::TEXT;
BEGIN
  -- 1. Create or repair the Supabase Auth user (all GoTrue string columns non-NULL)
  SELECT id INTO v_user_id FROM auth.users WHERE LOWER(email) = LOWER(v_email) LIMIT 1;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change,
      email_change_token_new,
      email_change_token_current,
      email_change_confirm_status,
      phone_change,
      phone_change_token,
      reauthentication_token,
      is_sso_user,
      is_anonymous,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      v_email,
      crypt(v_password, gen_salt('bf')),
      NOW(),
      '',
      '',
      '',
      '',
      '',
      0,
      '',
      '',
      '',
      FALSE,
      FALSE,
      '{"provider":"email","providers":["email"]}'::JSONB,
      jsonb_build_object(
        'full_name', v_full_name,
        'email', v_email,
        'email_verified', TRUE,
        'phone_verified', FALSE
      ),
      NOW(),
      NOW()
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = crypt(v_password, gen_salt('bf')),
        email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change = COALESCE(email_change, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change_token_current = COALESCE(email_change_token_current, ''),
        email_change_confirm_status = COALESCE(email_change_confirm_status, 0),
        phone_change = COALESCE(phone_change, ''),
        phone_change_token = COALESCE(phone_change_token, ''),
        reauthentication_token = COALESCE(reauthentication_token, ''),
        is_sso_user = COALESCE(is_sso_user, FALSE),
        is_anonymous = COALESCE(is_anonymous, FALSE),
        raw_app_meta_data = '{"provider":"email","providers":["email"]}'::JSONB,
        updated_at = NOW()
    WHERE id = v_user_id;
  END IF;

  -- Ensure email identity exists for GoTrue password sign-in
  IF NOT EXISTS (
    SELECT 1 FROM auth.identities
    WHERE user_id = v_user_id AND provider = 'email'
  ) THEN
    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      v_user_id,
      v_user_id::TEXT,
      jsonb_build_object(
        'sub', v_user_id::TEXT,
        'email', v_email,
        'email_verified', TRUE,
        'phone_verified', FALSE
      ),
      'email',
      NOW(),
      NOW(),
      NOW()
    );
  END IF;

  -- 2. Ensure profile exists
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (v_user_id, v_full_name, v_email)
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(NULLIF(trim(public.profiles.full_name), ''), EXCLUDED.full_name),
    email = EXCLUDED.email,
    updated_at = NOW();

  -- 3. Ensure this admin has a house, all 11 expense categories, and the current monthly period
  SELECT house_id INTO v_house_id
  FROM public.house_members
  WHERE user_id = v_user_id
  LIMIT 1;

  IF v_house_id IS NULL THEN
    INSERT INTO public.houses (
      name,
      currency_code,
      currency_symbol,
      shared_expense_policy,
      invite_code,
      created_by
    ) VALUES (
      v_house_name,
      'BDT',
      '৳',
      'equal_active',
      public.generate_invite_code(),
      v_user_id
    )
    RETURNING id INTO v_house_id;

    INSERT INTO public.house_members (
      house_id, user_id, display_name, email, role, status
    ) VALUES (
      v_house_id, v_user_id, v_full_name, v_email, 'admin', 'active'
    );

    INSERT INTO public.expense_categories (house_id, name, slug, is_meal_related, color, sort_order, is_system)
    VALUES
      (v_house_id, 'Grocery',      'grocery',      TRUE,  '#2563eb', 1,  TRUE),
      (v_house_id, 'Vegetables',   'vegetables',   TRUE,  '#16a34a', 2,  TRUE),
      (v_house_id, 'Fish & Meat',  'fish_meat',    TRUE,  '#dc2626', 3,  TRUE),
      (v_house_id, 'Rice',         'rice',         TRUE,  '#d97706', 4,  TRUE),
      (v_house_id, 'Oil & Spices', 'oil_spices',   TRUE,  '#ca8a04', 5,  TRUE),
      (v_house_id, 'Gas',          'gas',          TRUE,  '#ea580c', 6,  TRUE),
      (v_house_id, 'Water',        'water',        FALSE, '#0284c7', 7,  TRUE),
      (v_house_id, 'Electricity',  'electricity',  FALSE, '#7c3aed', 8,  TRUE),
      (v_house_id, 'Internet',     'internet',     FALSE, '#4f46e5', 9,  TRUE),
      (v_house_id, 'Cleaning',     'cleaning',     FALSE, '#0d9488', 10, TRUE),
      (v_house_id, 'Other',        'other',        FALSE, '#64748b', 11, TRUE)
    ON CONFLICT (house_id, slug) DO NOTHING;

    INSERT INTO public.monthly_periods (
      house_id, year, month, label, start_date, end_date, status, shared_expense_policy
    ) VALUES (
      v_house_id, v_year, v_month, v_label, v_start, v_end, 'open', 'equal_active'
    )
    ON CONFLICT (house_id, year, month) DO NOTHING;
  ELSE
    UPDATE public.houses
    SET currency_code = 'BDT', currency_symbol = '৳', updated_at = NOW()
    WHERE id = v_house_id;

    UPDATE public.house_members
    SET role = 'admin', status = 'active', updated_at = NOW()
    WHERE house_id = v_house_id AND user_id = v_user_id;
  END IF;
END $$;

-- Verify admin account & house created cleanly:
SELECT
  u.email,
  u.email_confirmed_at IS NOT NULL AS email_confirmed,
  hm.role,
  hm.status,
  h.name AS house_name,
  h.invite_code
FROM auth.users u
JOIN public.house_members hm ON hm.user_id = u.id
JOIN public.houses h ON h.id = hm.house_id
WHERE u.email = 'admin@mass.com';
