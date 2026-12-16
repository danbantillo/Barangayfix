DROP POLICY IF EXISTS "Approved residents can update own reports" ON public.issues;

CREATE POLICY "Approved residents can update own reports"
  ON public.issues FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND public.is_approved_user()
    AND NOT public.is_official()
    AND status = 'Pending'
  )
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_approved_user()
    AND NOT public.is_official()
    AND status = 'Pending'
  );

CREATE OR REPLACE FUNCTION public.guard_issue_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  caller_is_official BOOLEAN;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    caller_is_official := public.is_official();

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Protected report metadata cannot be modified';
    END IF;

    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
      RAISE EXCEPTION 'Only administrators can assign reports';
    END IF;

    IF NOT caller_is_official THEN
      IF OLD.status IS DISTINCT FROM 'Pending' THEN
        RAISE EXCEPTION 'Only pending reports can be edited';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        RAISE EXCEPTION 'Only barangay officials can update report status';
      END IF;

      IF NEW.photo_path IS DISTINCT FROM OLD.photo_path THEN
        RAISE EXCEPTION 'Residents cannot modify report photos';
      END IF;
    END IF;

    IF caller_is_official
       AND OLD.user_id IS DISTINCT FROM auth.uid()
       AND (
         NEW.title IS DISTINCT FROM OLD.title
         OR NEW.description IS DISTINCT FROM OLD.description
         OR NEW.location IS DISTINCT FROM OLD.location
         OR NEW.category IS DISTINCT FROM OLD.category
         OR NEW.photo_path IS DISTINCT FROM OLD.photo_path
       ) THEN
      RAISE EXCEPTION 'Officials cannot modify another resident''s report details';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_issue_privileged_columns() FROM PUBLIC, anon, authenticated;
