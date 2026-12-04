-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 007: Website Owner / Platform Super Admin & Global User Controls
-- Additive-Only: Zero changes to existing house tables, accounting logic, or RLS
-- ============================================================================

-- 1. Platform Admins (Website Owners & Super Admins — strictly separate from house_members.role)
CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'super_admin'
    CHECK (role IN ('owner', 'super_admin', 'support_admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_admins_active_role
  ON public.platform_admins (is_active, role);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

-- Secure helper to verify active Platform Admin inside RLS policies
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = (SELECT auth.uid())
      AND pa.is_active = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_platform_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_admins pa
    WHERE pa.user_id = (SELECT auth.uid())
      AND pa.is_active = TRUE
      AND pa.role = 'owner'
  );
$$;

REVOKE ALL ON FUNCTION public.is_platform_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_owner() TO authenticated;

DROP POLICY IF EXISTS platform_admins_select_self_or_admin ON public.platform_admins;
CREATE POLICY platform_admins_select_self_or_admin
  ON public.platform_admins
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_platform_admin()
  );

-- Direct client INSERT/UPDATE/DELETE disabled; mutations run via verified server admin actions

-- 2. Single-Row Global Platform Settings & User Function Switches
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  site_name TEXT NOT NULL DEFAULT 'MessMate',
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT NOT NULL DEFAULT 'MessMate is undergoing scheduled maintenance. Please check back shortly.',
  announcement_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  announcement_text TEXT NOT NULL DEFAULT '',
  announcement_tone TEXT NOT NULL DEFAULT 'info'
    CHECK (announcement_tone IN ('info', 'warning', 'positive')),
  allow_new_registrations BOOLEAN NOT NULL DEFAULT TRUE,
  allow_house_creation BOOLEAN NOT NULL DEFAULT TRUE,
  allow_house_joins BOOLEAN NOT NULL DEFAULT TRUE,
  allow_receipt_uploads BOOLEAN NOT NULL DEFAULT TRUE,
  allow_exports BOOLEAN NOT NULL DEFAULT TRUE,
  default_house_plan TEXT NOT NULL DEFAULT 'free'
    CHECK (default_house_plan IN ('free', 'pro', 'hostel')),
  default_max_members_free INTEGER NOT NULL DEFAULT 8
    CHECK (default_max_members_free >= 1 AND default_max_members_free <= 500),
  support_email TEXT NOT NULL DEFAULT 'support@messmate.bd',
  support_phone TEXT NOT NULL DEFAULT '+880 1700-000000',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (id)
VALUES (TRUE)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_settings_public_read ON public.platform_settings;
CREATE POLICY platform_settings_public_read
  ON public.platform_settings
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS platform_settings_admin_update ON public.platform_settings;
CREATE POLICY platform_settings_admin_update
  ON public.platform_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- 3. Per-User Account Moderation & Permission Controls
CREATE TABLE IF NOT EXISTS public.user_account_controls (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  suspended_reason TEXT,
  suspended_at TIMESTAMPTZ,
  suspended_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  can_create_house BOOLEAN NOT NULL DEFAULT TRUE,
  can_upload_receipts BOOLEAN NOT NULL DEFAULT TRUE,
  admin_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_account_controls_suspended
  ON public.user_account_controls (is_suspended)
  WHERE is_suspended = TRUE;

ALTER TABLE public.user_account_controls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_account_controls_select ON public.user_account_controls;
CREATE POLICY user_account_controls_select
  ON public.user_account_controls
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS user_account_controls_admin_insert ON public.user_account_controls;
CREATE POLICY user_account_controls_admin_insert
  ON public.user_account_controls
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS user_account_controls_admin_update ON public.user_account_controls;
CREATE POLICY user_account_controls_admin_update
  ON public.user_account_controls
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- 4. Per-House Platform Controls, SaaS Plan & Quota Overrides
CREATE TABLE IF NOT EXISTS public.house_platform_controls (
  house_id UUID PRIMARY KEY REFERENCES public.houses(id) ON DELETE CASCADE,
  plan_slug TEXT NOT NULL DEFAULT 'free'
    CHECK (plan_slug IN ('free', 'pro', 'hostel')),
  subscription_status TEXT NOT NULL DEFAULT 'grandfathered'
    CHECK (subscription_status IN ('active', 'trialing', 'past_due', 'suspended', 'grandfathered')),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  suspended_reason TEXT,
  max_members_override INTEGER
    CHECK (max_members_override IS NULL OR (max_members_override >= 1 AND max_members_override <= 1000)),
  allow_exports_override BOOLEAN,
  allow_receipt_uploads_override BOOLEAN,
  expires_at TIMESTAMPTZ,
  admin_notes TEXT,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_house_platform_controls_plan
  ON public.house_platform_controls (plan_slug, subscription_status);

CREATE INDEX IF NOT EXISTS idx_house_platform_controls_suspended
  ON public.house_platform_controls (is_suspended)
  WHERE is_suspended = TRUE;

-- Backfill all existing production houses safely as grandfathered (zero disruption)
INSERT INTO public.house_platform_controls (house_id, plan_slug, subscription_status, is_suspended)
SELECT h.id, 'free', 'grandfathered', FALSE
FROM public.houses h
ON CONFLICT (house_id) DO NOTHING;

ALTER TABLE public.house_platform_controls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS house_platform_controls_select ON public.house_platform_controls;
CREATE POLICY house_platform_controls_select
  ON public.house_platform_controls
  FOR SELECT
  TO authenticated
  USING (
    public.is_house_member(house_id)
    OR public.is_platform_admin()
  );

DROP POLICY IF EXISTS house_platform_controls_admin_insert ON public.house_platform_controls;
CREATE POLICY house_platform_controls_admin_insert
  ON public.house_platform_controls
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_platform_admin());

DROP POLICY IF EXISTS house_platform_controls_admin_update ON public.house_platform_controls;
CREATE POLICY house_platform_controls_admin_update
  ON public.house_platform_controls
  FOR UPDATE
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

-- 5. Immutable Platform Audit Logs (Every Owner / Super Admin Action Recorded)
CREATE TABLE IF NOT EXISTS public.platform_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_logs_created_at
  ON public.platform_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_audit_logs_action
  ON public.platform_audit_logs (action);

ALTER TABLE public.platform_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_audit_logs_admin_select ON public.platform_audit_logs;
CREATE POLICY platform_audit_logs_admin_select
  ON public.platform_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_platform_admin());

DROP POLICY IF EXISTS platform_audit_logs_admin_insert ON public.platform_audit_logs;
CREATE POLICY platform_audit_logs_admin_insert
  ON public.platform_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_platform_admin());

-- 6. Explicit Data API Grants (RLS enforces row-level authorization)
GRANT SELECT ON public.platform_settings TO anon, authenticated;
GRANT UPDATE ON public.platform_settings TO authenticated;
GRANT SELECT ON public.platform_admins TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_account_controls TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.house_platform_controls TO authenticated;
GRANT SELECT, INSERT ON public.platform_audit_logs TO authenticated;
