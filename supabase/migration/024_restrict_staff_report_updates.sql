-- Apply after migrations 001 through 023.
-- Direct report updates follow the same admin/assignment boundary as the status RPC.

DROP POLICY IF EXISTS "Officials can update reports" ON public.issues;
DROP POLICY IF EXISTS "Assigned staff and admins can update report status" ON public.issues;

CREATE POLICY "Assigned staff and admins can update report status"
  ON public.issues FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.is_active_staff()
      AND assigned_to = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.is_active_staff()
      AND assigned_to = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
