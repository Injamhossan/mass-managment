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
