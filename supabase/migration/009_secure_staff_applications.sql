-- Apply after migrations 007 and 008.
-- Public account metadata may request a staff review but never grants a role.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS requested_role TEXT NOT NULL DEFAULT 'resident';

UPDATE public.profiles
SET requested_role = 'staff'
WHERE role = 'staff' AND requested_role = 'resident';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_requested_role_check,
  ADD CONSTRAINT profiles_requested_role_check
    CHECK (requested_role IN ('resident', 'staff'));

CREATE OR REPLACE FUNCTION public.validate_profile_proof_path()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
BEGIN
    IF auth.uid() = NEW.id
       AND NEW.proof_url IS DISTINCT FROM OLD.proof_url
       AND NEW.proof_url IS NOT NULL
       AND (
         split_part(NEW.proof_url, '/', 1) <> NEW.id::text
         OR NOT EXISTS (
           SELECT 1
           FROM storage.objects
           WHERE bucket_id = 'proofs' AND name = NEW.proof_url
         )
       ) THEN
      RAISE EXCEPTION 'Proof must be an uploaded document belonging to this account';
    END IF;

    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_profile_proof_path() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validate_profile_proof_path ON public.profiles;
CREATE TRIGGER validate_profile_proof_path
    BEFORE UPDATE OF proof_url ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_profile_proof_path();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  safe_requested_role TEXT;
BEGIN
  safe_requested_role := CASE
    WHEN NEW.raw_user_meta_data->>'requested_role' = 'staff' THEN 'staff'
    ELSE 'resident'
  END;

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    role,
    verification_status,
    address,
    requested_role
  )
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      split_part(NEW.email, '@', 1)
    ),
    NEW.email,
    'resident',
    'pending',
    '',
    safe_requested_role
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      requested_role = EXCLUDED.requested_role;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_profile(
  target_profile_id UUID,
  new_role TEXT DEFAULT NULL,
  new_verification_status TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_verification_status TEXT;
  current_proof_url TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  IF new_role IS NOT NULL AND new_role NOT IN ('resident', 'staff', 'admin') THEN
    RAISE EXCEPTION 'Invalid profile role';
  END IF;

  IF new_verification_status IS NOT NULL
     AND new_verification_status NOT IN ('pending', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid verification status';
  END IF;

  IF new_role IS NULL AND new_verification_status IS NULL THEN
    RAISE EXCEPTION 'A role or verification status is required';
  END IF;

  SELECT verification_status, proof_url
  INTO current_verification_status, current_proof_url
  FROM public.profiles
  WHERE id = target_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF new_role IN ('staff', 'admin')
     AND COALESCE(new_verification_status, current_verification_status) <> 'approved' THEN
    RAISE EXCEPTION 'Elevated roles require an approved account';
  END IF;

  IF new_verification_status = 'approved'
     AND current_verification_status <> 'approved'
     AND (
       current_proof_url IS NULL
       OR split_part(current_proof_url, '/', 1) <> target_profile_id::text
       OR NOT EXISTS (
         SELECT 1
         FROM storage.objects
         WHERE bucket_id = 'proofs' AND name = current_proof_url
       )
     ) THEN
    RAISE EXCEPTION 'A valid proof document is required for approval';
  END IF;

  UPDATE public.profiles
  SET role = COALESCE(new_role, role),
      verification_status = COALESCE(new_verification_status, verification_status)
  WHERE id = target_profile_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT) TO authenticated;
