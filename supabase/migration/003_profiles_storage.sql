-- BarangayFix
-- Migration 003: resident profiles, barangay verification, and admin/staff roles

-- ─── 1. PROFILES table ───────────────────────────────────────────────────────
-- One row per auth user. Stores their real name, address, photo, and
-- a proof-of-residence image so an admin can verify they live in Brgy. Ampayon.

CREATE TABLE IF NOT EXISTS public.profiles (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name       TEXT NOT NULL,
  -- address the user typed during sign-up
  address         TEXT NOT NULL DEFAULT '',
  -- Supabase Storage public URL for their profile photo
  avatar_url      TEXT,
  -- Supabase Storage public URL for their proof-of-residence document/photo
  proof_url       TEXT,
  -- verification status set by an admin
  --   'pending'  = just registered, waiting for admin review
  --   'approved' = admin confirmed they live in Brgy. Ampayon
  --   'rejected' = admin declined (e.g. fake document)
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  -- role: 'resident' | 'staff' | 'admin'
  -- NOTE: 'admin' and 'staff' are set by an admin in the Supabase dashboard
  --       or via SQL — users cannot promote themselves.
  role            TEXT NOT NULL DEFAULT 'resident'
    CHECK (role IN ('resident', 'staff', 'admin')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── 2. ROW LEVEL SECURITY on profiles ──────────────────────────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Users can read their own profile
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Role and verification changes must go through trusted database functions.
CREATE POLICY "Users can update own profile details"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Admins can read ALL profiles (needed for the verification queue)
CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_admin());

REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, address, avatar_url, proof_url)
  ON public.profiles TO authenticated;

-- ─── 3. Add assigned_to to issues ────────────────────────────────────────────
-- Admins can assign a report to a staff member who will check it in person.
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Staff member can update the status of a report assigned to them
CREATE POLICY "Staff can update assigned reports"
  ON public.issues FOR UPDATE
  TO authenticated
  USING (
    assigned_to = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
    )
  );

-- ─── 4. STORAGE BUCKETS  (run these separately OR create via Supabase dashboard) ──
-- You need to create two storage buckets in your Supabase project:
--
--   Bucket name: avatars      (public: ON)
--   Bucket name: proofs       (public: OFF  ← only admins should see these)
--
-- To create them, go to: Storage → New bucket in your Supabase dashboard.
-- After creating them, run these storage policies:

-- Allow authenticated users to upload to avatars/
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('proofs', 'proofs', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Anyone logged in can upload their own avatar (file name = their user id)
CREATE POLICY "Users upload own avatar"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Public can read avatars"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

-- Users can upload their own proof document
CREATE POLICY "Users upload own proof"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'proofs' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Only admins can read proof documents
CREATE POLICY "Admins can read proofs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'proofs'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- ─── 5. FIRST ADMIN SETUP ────────────────────────────────────────────────────
-- After running this migration, manually set your admin account like this:
--
--   UPDATE public.profiles
--   SET role = 'admin', verification_status = 'approved'
--   WHERE id = '<paste-your-admin-user-uuid-here>';
--
-- You can find the UUID in Supabase → Authentication → Users.
