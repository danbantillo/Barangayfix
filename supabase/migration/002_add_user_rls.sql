-- BarangayFix
-- Migration 002: add user_id, created_at, and Row Level Security to the issues table

-- 1. Add user_id column (references auth.users so Supabase knows who owns the row)
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. Add created_at column so we can sort by newest first
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 3. Turn on Row Level Security for the issues table
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;

-- 4. Policy: logged-in users can INSERT a report, but only with their own user_id
CREATE POLICY "Users can insert their own reports"
  ON public.issues
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 5. Policy: users can SELECT their own reports (used by My Reports page)
CREATE POLICY "Users can read their own reports"
  ON public.issues
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- 6. Policy: ALL logged-in users can read ALL reports (used by Community Board & Dashboard)
--    This overlaps with policy 5 — Supabase merges them with OR, so both work fine.
CREATE POLICY "Authenticated users can read all reports"
  ON public.issues
  FOR SELECT
  TO authenticated
  USING (true);
