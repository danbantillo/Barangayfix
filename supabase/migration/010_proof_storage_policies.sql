-- Apply after migrations 001 through 009.
-- Proof uploads use upsert so owners need insert, select, and update access
-- to objects in their own user-id folder.

DROP POLICY IF EXISTS "Users upload own proof" ON storage.objects;
DROP POLICY IF EXISTS "Users can read own proof" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own proof" ON storage.objects;

CREATE POLICY "Users upload own proof"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'proofs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can read own proof"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'proofs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can update own proof"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'proofs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'proofs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
