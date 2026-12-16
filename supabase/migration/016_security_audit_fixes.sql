-- ============================================================================
-- BarangayFix — Migration 016: Security Audit Hardening
-- Apply after migrations 001 through 015 (idempotent / safe to paste in SQL Editor).
-- ============================================================================

-- ─── 1. HELPER FUNCTIONS (profiles-backed role & approval checks) ────────────
CREATE OR REPLACE FUNCTION public.is_approved_user()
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
      AND verification_status = 'approved'
  );
$$;
REVOKE ALL ON FUNCTION public.is_approved_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_user() TO authenticated;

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

CREATE OR REPLACE FUNCTION public.is_official()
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
      AND role IN ('admin', 'staff')
      AND verification_status = 'approved'
  );
$$;
REVOKE ALL ON FUNCTION public.is_official() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_official() TO authenticated;

-- ─── 2. ENABLE RLS & REVOKE ANON/PUBLIC ON ALL APPLICATION TABLES ────────────
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.issues FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.issue_updates FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;

-- ─── 3. ISSUES TABLE: STRICT OWNER / OFFICIAL RLS, COLUMN GRANTS, TRIGGER ────
GRANT SELECT, INSERT, DELETE ON public.issues TO authenticated;
ALTER TABLE public.issues ADD COLUMN IF NOT EXISTS photo_path TEXT;
GRANT UPDATE (title, description, location, category, photo_path, status)
  ON public.issues TO authenticated;

DROP POLICY IF EXISTS "Users can insert their own reports" ON public.issues;
DROP POLICY IF EXISTS "Approved users can insert own reports" ON public.issues;
DROP POLICY IF EXISTS "Users can read their own reports" ON public.issues;
DROP POLICY IF EXISTS "Approved residents can read own reports" ON public.issues;
DROP POLICY IF EXISTS "Authenticated users can read all reports" ON public.issues;
DROP POLICY IF EXISTS "Officials can read all reports" ON public.issues;
DROP POLICY IF EXISTS "Staff can update assigned reports" ON public.issues;
DROP POLICY IF EXISTS "Assigned staff and admins can update report status" ON public.issues;
DROP POLICY IF EXISTS "Approved residents can update own reports" ON public.issues;
DROP POLICY IF EXISTS "Officials can update reports" ON public.issues;
DROP POLICY IF EXISTS "Residents can delete own reports" ON public.issues;
DROP POLICY IF EXISTS "Approved residents can delete own reports" ON public.issues;

CREATE POLICY "Approved residents can read own reports"
  ON public.issues FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    AND public.is_approved_user()
  );

CREATE POLICY "Officials can read all reports"
  ON public.issues FOR SELECT
  TO authenticated
  USING (public.is_official());

CREATE POLICY "Approved users can insert own reports"
  ON public.issues FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_approved_user()
    AND assigned_to IS NULL
    AND status = 'Pending'
  );

CREATE POLICY "Approved residents can update own reports"
  ON public.issues FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND public.is_approved_user()
  )
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_approved_user()
  );

CREATE POLICY "Officials can update reports"
  ON public.issues FOR UPDATE
  TO authenticated
  USING (public.is_official())
  WITH CHECK (public.is_official());

CREATE POLICY "Approved residents can delete own reports"
  ON public.issues FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = user_id AND public.is_approved_user())
    OR public.is_admin()
  );

CREATE OR REPLACE FUNCTION public.guard_issue_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Protected report metadata cannot be modified';
    END IF;

    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
      RAISE EXCEPTION 'Only administrators can assign reports';
    END IF;

    IF NOT public.is_official() AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Only barangay officials can update report status';
    END IF;

    IF public.is_official()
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

DROP TRIGGER IF EXISTS guard_issue_privileged_columns ON public.issues;
CREATE TRIGGER guard_issue_privileged_columns
  BEFORE UPDATE ON public.issues
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_issue_privileged_columns();

-- ─── 4. PROFILES TABLE: ROLE PROTECTION, TRIGGER & SAFE SIGNUP ──────────────
GRANT SELECT ON public.profiles TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, address, avatar_url, proof_url)
  ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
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

CREATE OR REPLACE FUNCTION public.guard_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.requested_role IS DISTINCT FROM OLD.requested_role THEN
      RAISE EXCEPTION 'Protected profile columns cannot be modified directly';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_profile_privileged_columns() FROM PUBLIC, anon, authenticated;

-- Alphabetically before profile_address_change_requires_review so address edits
-- can still transition verification_status to 'pending' right after this guard.
DROP TRIGGER IF EXISTS a_guard_profile_privileged_columns ON public.profiles;
CREATE TRIGGER a_guard_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privileged_columns();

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
  SET email = EXCLUDED.email;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- ─── 5. ISSUE_UPDATES TABLE: RESTRICT SELECT & INSERT BY OWNERSHIP / ROLE ───
GRANT SELECT, INSERT ON public.issue_updates TO authenticated;

DROP POLICY IF EXISTS "Anyone authenticated can view issue updates" ON public.issue_updates;
DROP POLICY IF EXISTS "Approved owners and officials can view issue updates" ON public.issue_updates;
DROP POLICY IF EXISTS "Authenticated users can insert issue updates" ON public.issue_updates;
DROP POLICY IF EXISTS "Authorized users can insert issue updates" ON public.issue_updates;

CREATE POLICY "Approved owners and officials can view issue updates"
  ON public.issue_updates FOR SELECT
  TO authenticated
  USING (
    public.is_official()
    OR (
      public.is_approved_user()
      AND EXISTS (
        SELECT 1
        FROM public.issues i
        WHERE i.id = issue_id
          AND i.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Authorized users can insert issue updates"
  ON public.issue_updates FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_approved_user()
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
          OR public.is_official()
        )
    )
    AND (
      status_change IS NULL
      OR (
        public.is_official()
        AND status_change IN ('Pending', 'In Progress', 'Resolved')
      )
    )
  );

-- ─── 6. NOTIFICATIONS TABLE: LEAST-PRIVILEGE UPDATE ─────────────────────────
GRANT SELECT, INSERT ON public.notifications TO authenticated;
GRANT UPDATE (read) ON public.notifications TO authenticated;

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ─── 7. STAFF DIRECTORY VIEW & DAILY SUMMARY RPC ─────────────────────────────
CREATE OR REPLACE VIEW public.staff_directory
  WITH (security_barrier = true)
AS
  SELECT id, full_name, role
  FROM public.profiles
  WHERE role IN ('staff', 'admin')
    AND verification_status = 'approved'
    AND public.is_approved_user();

REVOKE ALL ON public.staff_directory FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.staff_directory TO authenticated;

CREATE OR REPLACE FUNCTION public."getDailySummary"()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_official() THEN
    RAISE EXCEPTION 'Official access required';
  END IF;

  RETURN jsonb_build_object(
    'new_users', (SELECT COUNT(*) FROM public.profiles WHERE created_at >= date_trunc('day', now())),
    'new_reports', (SELECT COUNT(*) FROM public.issues WHERE created_at >= date_trunc('day', now())),
    'pending_verifications', (
      SELECT COUNT(*) FROM public.profiles
      WHERE verification_status = 'pending' AND created_at >= date_trunc('day', now())
    )
  );
END;
$$;
REVOKE ALL ON FUNCTION public."getDailySummary"() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public."getDailySummary"() TO authenticated;

-- ─── 8. STORAGE POLICIES: FOLDER OWNERSHIP & APPROVAL CHECKS ─────────────────
DROP POLICY IF EXISTS "Authenticated users can upload issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Approved users upload own issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Users delete own issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete proofs and avatars" ON storage.objects;

CREATE POLICY "Approved users upload own issue photos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'issue-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND public.is_approved_user()
  );

CREATE POLICY "Users delete own issue photos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'issue-photos'
    AND (
      (auth.uid()::text = (storage.foldername(name))[1] AND public.is_approved_user())
      OR public.is_admin()
    )
  );

CREATE POLICY "Admins delete proofs and avatars"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('proofs', 'avatars')
    AND public.is_admin()
  );

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
