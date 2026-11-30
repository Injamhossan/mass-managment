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
  p_currency_code TEXT DEFAULT 'MYR',
  p_currency_symbol TEXT DEFAULT 'RM',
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
    COALESCE(NULLIF(trim(p_currency_code), ''), 'MYR'),
    COALESCE(NULLIF(trim(p_currency_symbol), ''), 'RM'),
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
