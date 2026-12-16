-- Apply after migrations 001 through 006.

ALTER TABLE public.issues
  DROP CONSTRAINT IF EXISTS issues_title_length_check,
  ADD CONSTRAINT issues_title_length_check
    CHECK (char_length(btrim(title)) BETWEEN 3 AND 150) NOT VALID,
  DROP CONSTRAINT IF EXISTS issues_description_length_check,
  ADD CONSTRAINT issues_description_length_check
    CHECK (char_length(btrim(description)) BETWEEN 5 AND 2000) NOT VALID,
  DROP CONSTRAINT IF EXISTS issues_location_length_check,
  ADD CONSTRAINT issues_location_length_check
    CHECK (char_length(btrim(location)) BETWEEN 3 AND 300) NOT VALID;

ALTER TABLE public.issue_updates
  DROP CONSTRAINT IF EXISTS issue_updates_caption_length_check,
  ADD CONSTRAINT issue_updates_caption_length_check
    CHECK (char_length(btrim(caption)) BETWEEN 1 AND 2000) NOT VALID;

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_title_length_check,
  ADD CONSTRAINT notifications_title_length_check
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 120) NOT VALID,
  DROP CONSTRAINT IF EXISTS notifications_message_length_check,
  ADD CONSTRAINT notifications_message_length_check
    CHECK (char_length(btrim(message)) BETWEEN 1 AND 500) NOT VALID;

UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id IN ('avatars', 'issue-photos');

UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id = 'proofs';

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

-- Only a user or an administrator can read profiles through the base table.
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);
CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.is_admin());

-- Residents can see staff names and roles without access to their private profile fields.
CREATE OR REPLACE VIEW public.staff_directory
  WITH (security_barrier = true)
AS
  SELECT id, full_name, role
  FROM public.profiles
  WHERE role IN ('staff', 'admin');
REVOKE ALL ON public.staff_directory FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.staff_directory TO authenticated;

-- Profile rows are created by the trusted auth trigger. Residents can edit
-- contact/profile fields, while role and verification changes go through RPC.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Profiles update policy" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile details" ON public.profiles;
CREATE POLICY "Users can update own profile details"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, address, avatar_url, proof_url)
  ON public.profiles TO authenticated;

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

  UPDATE public.profiles
  SET role = COALESCE(new_role, role),
      verification_status = COALESCE(new_verification_status, verification_status)
  WHERE id = target_profile_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT) TO authenticated;

-- Notification recipients are checked against the related report on the server.
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can create own notifications" ON public.notifications;
CREATE POLICY "Users can create own notifications"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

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

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (
        p.role IN ('admin', 'staff')
        OR p.id = issue_owner
        OR p.id = issue_assignee
      )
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
        OR p.role = 'admin'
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

-- Residents may delete only their own reports.
DROP POLICY IF EXISTS "Residents can delete own reports" ON public.issues;
CREATE POLICY "Residents can delete own reports"
  ON public.issues FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- A report update must belong to its author, assignee, or a trusted staff role.
-- The author identity and role are read from the protected profile row.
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
          OR i.assigned_to = auth.uid()
          OR public.is_admin()
          OR EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid() AND p.role = 'staff'
          )
        )
    )
    AND (
      status_change IS NULL
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.role IN ('admin', 'staff')
      )
    )
  );
