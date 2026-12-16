CREATE OR REPLACE FUNCTION public."getDailySummary"()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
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
NOTIFY pgrst, 'reload schema';
