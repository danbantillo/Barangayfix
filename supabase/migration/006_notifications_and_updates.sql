-- ============================================================================
-- BarangayFix — Migration 006: Issue Updates, Notifications, and Officer Progress
-- Run this in your Supabase SQL Editor.
-- ============================================================================

-- ─── 1. ISSUE UPDATES (Progress updates, captions, and photos by officers/admin) ───
CREATE TABLE IF NOT EXISTS public.issue_updates (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  issue_id BIGINT REFERENCES public.issues(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'officer',
  caption TEXT NOT NULL,
  photo_url TEXT,
  status_change TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.issue_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone authenticated can view issue updates" ON public.issue_updates;
CREATE POLICY "Anyone authenticated can view issue updates"
  ON public.issue_updates FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert issue updates" ON public.issue_updates;
CREATE POLICY "Authenticated users can insert issue updates"
  ON public.issue_updates FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ─── 2. NOTIFICATIONS TABLE (Live notifications for residents & officers) ───────
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  issue_id BIGINT REFERENCES public.issues(id) ON DELETE CASCADE,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
CREATE POLICY "Authenticated users can insert notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id);

-- ─── 3. STORAGE BUCKET FOR REPAIR / PROGRESS PHOTOS ─────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('issue-photos', 'issue-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public can view issue photos" ON storage.objects;
CREATE POLICY "Public can view issue photos"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'issue-photos');

DROP POLICY IF EXISTS "Authenticated users can upload issue photos" ON storage.objects;
CREATE POLICY "Authenticated users can upload issue photos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'issue-photos');

-- ─── 4. RELOAD SCHEMA CACHE ──────────────────────────────────────────────────
-- Tells Supabase PostgREST to immediately refresh its schema cache
NOTIFY pgrst, 'reload schema';

-- Verification
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_name IN ('issue_updates', 'notifications');
