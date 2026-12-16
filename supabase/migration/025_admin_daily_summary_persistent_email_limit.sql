-- Apply after migrations 001 through 024.
-- Limit administrative statistics to approved admins and persist email-test cooldowns.

CREATE OR REPLACE FUNCTION public."getDailySummary"()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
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

CREATE TABLE IF NOT EXISTS public.email_test_rate_limits (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_sent_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE public.email_test_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.email_test_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_email_test_rate_limit()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  caller_id UUID := auth.uid();
  request_time TIMESTAMPTZ := clock_timestamp();
  affected_rows BIGINT;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.email_test_rate_limits (user_id, last_sent_at)
  VALUES (caller_id, request_time)
  ON CONFLICT (user_id) DO UPDATE
    SET last_sent_at = EXCLUDED.last_sent_at
    WHERE public.email_test_rate_limits.last_sent_at
      <= EXCLUDED.last_sent_at - INTERVAL '60 seconds';

  GET DIAGNOSTICS affected_rows = ROW_COUNT;
  RETURN affected_rows = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_email_test_rate_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_email_test_rate_limit() TO authenticated;

NOTIFY pgrst, 'reload schema';
