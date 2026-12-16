-- Restore the admin assignment RPC and notify approved admins about new reports.

DROP FUNCTION IF EXISTS public.admin_assign_issue(BIGINT, UUID, TEXT);

CREATE FUNCTION public.admin_assign_issue(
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

  IF new_status IS NULL OR new_status NOT IN ('Pending', 'In Progress', 'Resolved') THEN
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

CREATE OR REPLACE FUNCTION public.notify_admins_of_new_issue()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, issue_id)
  SELECT
    p.id,
    'New community report',
    'New report: ' || LEFT(COALESCE(NULLIF(BTRIM(NEW.title), ''), 'Community report'), 450),
    NEW.id
  FROM public.profiles AS p
  WHERE p.role = 'admin'
    AND p.verification_status = 'approved'
    AND p.id IS DISTINCT FROM NEW.user_id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_admins_of_new_issue() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notify_admins_after_issue_created ON public.issues;
CREATE TRIGGER notify_admins_after_issue_created
  AFTER INSERT ON public.issues
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admins_of_new_issue();

NOTIFY pgrst, 'reload schema';
