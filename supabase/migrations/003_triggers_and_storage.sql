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
