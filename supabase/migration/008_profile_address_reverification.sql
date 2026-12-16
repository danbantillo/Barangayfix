-- Apply after migration 007.
-- Re-review approved residents when they change the address used for residency verification.

CREATE OR REPLACE FUNCTION public.require_resident_reverification_on_address_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.role = 'resident'
     AND OLD.verification_status = 'approved'
     AND NEW.address IS DISTINCT FROM OLD.address THEN
    NEW.verification_status := 'pending';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profile_address_change_requires_review ON public.profiles;
CREATE TRIGGER profile_address_change_requires_review
  BEFORE UPDATE OF address ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.require_resident_reverification_on_address_change();
