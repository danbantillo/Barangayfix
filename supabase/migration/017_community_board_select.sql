-- ============================================================================
-- BarangayFix — Migration 017: Community Board approved-user issue read access
-- ============================================================================

DROP POLICY IF EXISTS "Approved users can read all reports" ON public.issues;

CREATE POLICY "Approved users can read all reports"
  ON public.issues FOR SELECT
  TO authenticated
  USING (public.is_approved_user());
