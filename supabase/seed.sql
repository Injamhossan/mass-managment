-- ============================================================================
-- MessMate – Optional Local Development Seed Script
-- ============================================================================
-- Houses, default 11 expense categories, and the initial monthly period are
-- automatically created in PostgreSQL when any user creates a house via
-- public.create_house_with_admin(...).
--
-- If you want to inspect the schema after running migrations 001–003, you can
-- run the verification queries below inside the Supabase SQL Editor:
-- ============================================================================

-- Verify all 10 normalized tables exist with RLS enabled:
SELECT
  schemaname,
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'houses',
    'house_members',
    'monthly_periods',
    'expense_categories',
    'meal_entries',
    'expenses',
    'collections',
    'settlement_records',
    'audit_logs'
  )
ORDER BY tablename;
