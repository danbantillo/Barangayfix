REVOKE DELETE ON TABLE public.notifications, public.issue_updates
  FROM PUBLIC, anon, authenticated;

GRANT DELETE ON TABLE public.notifications, public.issue_updates
  TO authenticated;

DROP POLICY IF EXISTS "Users can delete own notifications"
  ON public.notifications;
CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own plain comments"
  ON public.issue_updates;
CREATE POLICY "Users can delete own plain comments"
  ON public.issue_updates FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND public.is_approved_user()
    AND status_change IS NULL
  );
