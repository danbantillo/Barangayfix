-- Apply after migrations 001 through 022.
-- Private issue photos are viewable only by approved report owners and officials.

UPDATE storage.buckets
SET public = false
WHERE id = 'issue-photos';

UPDATE public.issue_updates
SET photo_url = regexp_replace(
  photo_url,
  '^https?://[^/]+/storage/v1/object/public/issue-photos/',
  ''
)
WHERE photo_url ~ '^https?://[^/]+/storage/v1/object/public/issue-photos/';

DROP POLICY IF EXISTS "Public can view issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Public can read issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Approved participants can view issue photos" ON storage.objects;

CREATE POLICY "Approved participants can view issue photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'issue-photos'
    AND public.is_approved_user()
    AND (
      EXISTS (
        SELECT 1
        FROM public.issues i
        WHERE i.photo_path = storage.objects.name
          AND (i.user_id = auth.uid() OR public.is_official())
      )
      OR EXISTS (
        SELECT 1
        FROM public.issue_updates u
        JOIN public.issues i ON i.id = u.issue_id
        WHERE u.photo_url = storage.objects.name
          AND (i.user_id = auth.uid() OR public.is_official())
      )
    )
  );

NOTIFY pgrst, 'reload schema';
