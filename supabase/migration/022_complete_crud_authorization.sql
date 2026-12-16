-- Apply after migrations 001 through 021.
-- Complete the profile CRUD RPCs and enforce assignment on staff status updates.

CREATE OR REPLACE FUNCTION public.resubmit_proof(new_proof_path TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE
  caller_id UUID := auth.uid();
  current_status TEXT;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF new_proof_path IS NULL
     OR split_part(new_proof_path, '/', 1) <> caller_id::text
     OR NOT EXISTS (
       SELECT 1
       FROM storage.objects
       WHERE bucket_id = 'proofs' AND name = new_proof_path
     ) THEN
    RAISE EXCEPTION 'Proof must be an uploaded document belonging to this account';
  END IF;

  SELECT verification_status
  INTO current_status
  FROM public.profiles
  WHERE id = caller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF current_status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending applicants can replace proof';
  END IF;

  UPDATE public.profiles
  SET proof_url = new_proof_path
  WHERE id = caller_id;
END;
$$;
REVOKE ALL ON FUNCTION public.resubmit_proof(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resubmit_proof(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_rejected_applicant(target_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  DELETE FROM auth.users AS auth_user
  USING public.profiles AS applicant
  WHERE auth_user.id = applicant.id
    AND applicant.id = target_id
    AND applicant.verification_status = 'rejected';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Rejected applicant not found';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_rejected_applicant(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_rejected_applicant(UUID) TO authenticated;

REVOKE UPDATE ON public.issue_updates FROM PUBLIC, anon, authenticated;
GRANT UPDATE (caption) ON public.issue_updates TO authenticated;

DROP POLICY IF EXISTS "Users can update own plain comments" ON public.issue_updates;
CREATE POLICY "Users can update own plain comments"
  ON public.issue_updates FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND public.is_approved_user()
    AND status_change IS NULL
  )
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_approved_user()
    AND status_change IS NULL
  );

CREATE OR REPLACE FUNCTION public.update_issue_status(
  p_issue_id BIGINT,
  p_status TEXT,
  p_comment TEXT,
  p_photo_path TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  caller_name TEXT;
  caller_role TEXT;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('Pending', 'In Progress', 'Resolved') THEN
    RAISE EXCEPTION 'Invalid issue status';
  END IF;

  SELECT full_name, role
  INTO caller_name, caller_role
  FROM public.profiles
  WHERE id = auth.uid()
    AND verification_status = 'approved'
    AND role IN ('staff', 'admin');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Official access required';
  END IF;

  UPDATE public.issues
  SET status = p_status
  WHERE id = p_issue_id
    AND (
      public.is_admin()
      OR (
        public.is_active_staff()
        AND assigned_to = auth.uid()
      )
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found or not assigned to this staff member';
  END IF;

  INSERT INTO public.issue_updates (
    issue_id,
    user_id,
    author_name,
    author_role,
    caption,
    photo_url,
    status_change
  )
  VALUES (
    p_issue_id,
    auth.uid(),
    caller_name,
    caller_role,
    COALESCE(
      NULLIF(btrim(p_comment), ''),
      CASE
        WHEN p_photo_path IS NOT NULL THEN 'Progress photo uploaded.'
        ELSE 'Status updated.'
      END
    ),
    p_photo_path,
    p_status
  );
END;
$$;
REVOKE ALL ON FUNCTION public.update_issue_status(BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_issue_status(BIGINT, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
