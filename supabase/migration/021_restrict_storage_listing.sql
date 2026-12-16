DROP POLICY IF EXISTS "Public can view issue photos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view issue photos" ON storage.objects;
CREATE POLICY "Authenticated users can view issue photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'issue-photos');

DROP POLICY IF EXISTS "Public can read avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can read own avatar" ON storage.objects;
CREATE POLICY "Users can read own avatar"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
