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
  IF NOT public.is_official() THEN
    RAISE EXCEPTION 'Official access required';
  END IF;

  IF p_status NOT IN ('Pending', 'In Progress', 'Resolved') THEN
    RAISE EXCEPTION 'Invalid issue status';
  END IF;

  SELECT full_name, role
  INTO caller_name, caller_role
  FROM public.profiles
  WHERE id = auth.uid();

  UPDATE public.issues
  SET status = p_status
  WHERE id = p_issue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Issue not found';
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
    p_comment,
    p_photo_path,
    p_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_issue_status(BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_issue_status(BIGINT, TEXT, TEXT, TEXT) TO authenticated;
