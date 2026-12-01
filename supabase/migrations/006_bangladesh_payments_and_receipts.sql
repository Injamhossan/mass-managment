-- ============================================================================
-- MessMate – Smart Bachelor Meal Manager
-- Migration 006: Bangladeshi Payment Gateways (bKash, Nagad, Rocket, Bank)
--                & Receipt Attachment Support for Both Expenses & Collections
-- ============================================================================

-- 1. Safely migrate any legacy 'touch_n_go' rows to 'other' before updating CHECK constraints
UPDATE public.expenses
SET payment_method = 'other'
WHERE payment_method = 'touch_n_go';

UPDATE public.collections
SET payment_method = 'other'
WHERE payment_method = 'touch_n_go';

-- 2. Replace payment_method CHECK constraint on public.expenses
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'expenses'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%payment_method%'
  LOOP
    EXECUTE format('ALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.expenses
  ADD CONSTRAINT chk_expenses_payment_method
  CHECK (payment_method IN ('cash', 'bkash', 'nagad', 'rocket', 'bank', 'other'));

-- 3. Replace payment_method CHECK constraint on public.collections
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'collections'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%payment_method%'
  LOOP
    EXECUTE format('ALTER TABLE public.collections DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.collections
  ADD CONSTRAINT chk_collections_payment_method
  CHECK (payment_method IN ('cash', 'bkash', 'nagad', 'rocket', 'bank', 'other'));

-- 4. Add receipt_url column to public.collections so funding/deposits support receipt images/PDFs
ALTER TABLE public.collections
  ADD COLUMN IF NOT EXISTS receipt_url TEXT;

-- 5. Ensure private 'receipts' storage bucket & house-scoped RLS policies are active
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'receipts',
  'receipts',
  FALSE,
  8388608,
  ARRAY[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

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

DROP POLICY IF EXISTS receipts_house_update ON storage.objects;
CREATE POLICY receipts_house_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND (
      public.is_house_admin((storage.foldername(name))[1]::UUID)
      OR owner = auth.uid()
    )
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
