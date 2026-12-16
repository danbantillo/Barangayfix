-- BarangayFix — profile backfill and safe signup trigger.
-- This script never grants elevated roles based on email or user metadata.

-- ─── STEP 1: Add email column to profiles if missing ─────────────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT;

-- ─── STEP 2: Backfill existing auth.users into profiles ──────────────────────
INSERT INTO public.profiles (id, full_name, email, role, verification_status, address)
SELECT
  au.id,
  COALESCE(
    NULLIF(au.raw_user_meta_data->>'full_name', ''),
    split_part(au.email, '@', 1)
  ) AS full_name,
  au.email,
  'resident',
  'pending',
  'Brgy. Ampayon, Butuan City, Agusan del Sur'
FROM auth.users au
ON CONFLICT (id) DO UPDATE
SET
  email = EXCLUDED.email,
  full_name = COALESCE(NULLIF(public.profiles.full_name, ''), EXCLUDED.full_name);

-- Sync email for any profile that might have an empty email field
UPDATE public.profiles p
SET email = au.email
FROM auth.users au
WHERE p.id = au.id AND (p.email IS NULL OR p.email = '');

-- ─── STEP 3: Auto-create profile trigger on new sign-ups ─────────────────────
-- From now on, whenever ANY user registers, a profile is instantly created!
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, verification_status, address)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      split_part(NEW.email, '@', 1)
    ),
    NEW.email,
    'resident',
    'pending',
    'Brgy. Ampayon, Butuan City, Agusan del Sur'
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- ─── STEP 4: Safe admin check function (no RLS recursion) ───────────────────
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ─── STEP 5: Reset and apply clean, bullet-proof RLS policies ────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own profile"           ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile"         ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile"         ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all profiles"         ON public.profiles;
DROP POLICY IF EXISTS "Admins can update any profile"        ON public.profiles;
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Profiles update policy"               ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile details" ON public.profiles;

CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Users can update own profile details"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (id, email, role, verification_status, created_at)
  ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, address, avatar_url, proof_url)
  ON public.profiles TO authenticated;

-- ─── STEP 6: Ensure Storage policies allow proof viewing ─────────────────────
-- Make sure the proofs bucket exists
INSERT INTO storage.buckets (id, name, public)
VALUES ('proofs', 'proofs', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Admins can read proofs" ON storage.objects;
CREATE POLICY "Admins can read proofs"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'proofs' AND public.is_admin());

-- Administrator roles are assigned only through the trusted UUID-based
-- one-time setup in 004_make_admin.sql. Role changes in the app use the
-- authorization-checked admin_update_profile() function from migration 007.
