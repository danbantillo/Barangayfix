CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.notify_issue_created_webhook()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM net.http_post(
    url := '<PROJECT_URL>/functions/v1/issue-created-webhook',
    body := jsonb_build_object(
      'type', 'INSERT',
      'schema', 'public',
      'table', 'issues',
      'record', to_jsonb(NEW),
      'old_record', NULL
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', '<WEBHOOK_SECRET>'
    )
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_issue_created_webhook() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS issue_created_webhook ON public.issues;
CREATE TRIGGER issue_created_webhook
  AFTER INSERT ON public.issues
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_issue_created_webhook();
