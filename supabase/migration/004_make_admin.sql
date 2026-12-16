-- One-time, trusted-operator setup only.
-- Verify the account out-of-band in Supabase Auth, then replace NULL below
-- with that user's UUID. Never select an administrator by email or metadata.
DO $$
DECLARE
  target_admin_id UUID := NULL;
BEGIN
  IF target_admin_id IS NULL THEN
    RAISE EXCEPTION 'Set target_admin_id to the verified Auth user UUID first';
  END IF;

  UPDATE public.profiles
  SET role = 'admin',
      verification_status = 'approved'
  WHERE id = target_admin_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No profile exists for the verified Auth user UUID';
  END IF;
END;
$$;
