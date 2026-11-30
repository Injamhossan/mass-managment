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
