-- Apply after migrations 001 through 012.
-- Revoke unapproved elevated access and restrict report updates to safe paths.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND verification_status = 'approved'
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'staff'
      AND verification_status = 'approved'
  );
$$;
REVOKE ALL ON FUNCTION public.is_active_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated;

UPDATE public.profiles
SET role = 'resident'
WHERE role IN ('admin', 'staff')
  AND verification_status <> 'approved';

UPDATE public.issues i
SET assigned_to = NULL,
    status = CASE WHEN i.status = 'In Progress' THEN 'Pending' ELSE i.status END
WHERE i.assigned_to IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = i.assigned_to
      AND p.role IN ('staff', 'admin')
      AND p.verification_status = 'approved'
  );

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
  SET role = CASE
        WHEN COALESCE(new_verification_status, current_verification_status) <> 'approved'
          THEN 'resident'
        ELSE COALESCE(new_role, role)
      END,
      verification_status = COALESCE(new_verification_status, verification_status)
  WHERE id = target_profile_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE VIEW public.staff_directory
  WITH (security_barrier = true)
AS
  SELECT id, full_name, role
  FROM public.profiles
  WHERE role IN ('staff', 'admin')
    AND verification_status = 'approved';
REVOKE ALL ON public.staff_directory FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.staff_directory TO authenticated;

DROP POLICY IF EXISTS "Staff can update assigned reports" ON public.issues;
DROP POLICY IF EXISTS "Assigned staff and admins can update report status" ON public.issues;
CREATE POLICY "Assigned staff and admins can update report status"
  ON public.issues FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR (assigned_to = auth.uid() AND public.is_active_staff())
  )
  WITH CHECK (
    public.is_admin()
    OR (assigned_to = auth.uid() AND public.is_active_staff())
  );

REVOKE UPDATE ON public.issues FROM PUBLIC, anon, authenticated;
GRANT UPDATE (status) ON public.issues TO authenticated;

DROP POLICY IF EXISTS "Users can insert their own reports" ON public.issues;
CREATE POLICY "Users can insert their own reports"
  ON public.issues FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND assigned_to IS NULL
    AND status = 'Pending'
  );

CREATE OR REPLACE FUNCTION public.admin_assign_issue(
  target_issue_id BIGINT,
  target_staff_id UUID,
  new_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  IF new_status NOT IN ('Pending', 'In Progress', 'Resolved') THEN
    RAISE EXCEPTION 'Invalid issue status';
  END IF;

  IF target_staff_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.profiles
       WHERE id = target_staff_id
         AND role IN ('staff', 'admin')
         AND verification_status = 'approved'
     ) THEN
    RAISE EXCEPTION 'Assignee must be an approved staff member or administrator';
  END IF;

  UPDATE public.issues
  SET assigned_to = target_staff_id,
      status = new_status
  WHERE id = target_issue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_assign_issue(BIGINT, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_issue(BIGINT, UUID, TEXT) TO authenticated;

DROP POLICY IF EXISTS "Authorized users can insert issue updates" ON public.issue_updates;
DROP POLICY IF EXISTS "Authenticated users can insert issue updates" ON public.issue_updates;
CREATE POLICY "Authorized users can insert issue updates"
  ON public.issue_updates FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND author_name = (
      SELECT p.full_name FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND author_role = (
      SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.issues i
      WHERE i.id = issue_id
        AND (
          i.user_id = auth.uid()
          OR public.is_admin()
          OR (i.assigned_to = auth.uid() AND public.is_active_staff())
        )
    )
    AND (
      status_change IS NULL
      OR public.is_admin()
      OR (
        public.is_active_staff()
        AND EXISTS (
          SELECT 1
          FROM public.issues i
          WHERE i.id = issue_id AND i.assigned_to = auth.uid()
        )
      )
    )
    AND (
      status_change IS NULL
      OR status_change IN ('Pending', 'In Progress', 'Resolved')
    )
  );

CREATE OR REPLACE FUNCTION public.create_issue_notification(
  target_user_id UUID,
  notification_title TEXT,
  notification_message TEXT,
  target_issue_id BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  issue_owner UUID;
  issue_assignee UUID;
BEGIN
  SELECT user_id, assigned_to
  INTO issue_owner, issue_assignee
  FROM public.issues
  WHERE id = target_issue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
  END IF;

  IF NOT (
    public.is_admin()
    OR auth.uid() = issue_owner
    OR auth.uid() = issue_assignee
    OR (public.is_active_staff() AND issue_assignee = auth.uid())
  ) THEN
    RAISE EXCEPTION 'Not authorized to notify participants of this issue';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = target_user_id
      AND (
        p.id = issue_owner
        OR p.id = issue_assignee
        OR (p.role = 'admin' AND p.verification_status = 'approved')
      )
  ) THEN
    RAISE EXCEPTION 'Notification recipient is not an issue participant';
  END IF;

  IF notification_title IS NULL
     OR notification_message IS NULL
     OR char_length(notification_title) NOT BETWEEN 1 AND 120
     OR char_length(notification_message) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Notification content is invalid';
  END IF;

  INSERT INTO public.notifications (user_id, title, message, issue_id)
  VALUES (target_user_id, notification_title, notification_message, target_issue_id);
END;
$$;
REVOKE ALL ON FUNCTION public.create_issue_notification(UUID, TEXT, TEXT, BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_issue_notification(UUID, TEXT, TEXT, BIGINT) TO authenticated;

DROP POLICY IF EXISTS "Admins can read proofs" ON storage.objects;
CREATE POLICY "Admins can read proofs"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'proofs' AND public.is_admin());

INSERT INTO storage.buckets (id, name, public)
VALUES ('proofs', 'proofs', false)
ON CONFLICT (id) DO UPDATE SET public = false;

NOTIFY pgrst, 'reload schema';
