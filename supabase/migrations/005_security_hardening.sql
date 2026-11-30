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
