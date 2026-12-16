import { supabase } from '../lib/supabase'

export function uploadFile(bucket, path, file) {
  return supabase.storage.from(bucket).upload(path, file, { upsert: true })
}

export function getPublicUrl(bucket, path) {
  return supabase.storage.from(bucket).getPublicUrl(path)
}

export function uploadIssuePhoto(path, file, contentType) {
  return supabase.storage
    .from('issue-photos')
    .upload(path, file, { contentType })
}

export function listFiles(bucket, path) {
  return supabase.storage.from(bucket).list(path)
}

export function removeFiles(bucket, paths) {
  return supabase.storage.from(bucket).remove(paths)
}

export function createSignedUrl(bucket, path, expiresIn) {
  return supabase.storage.from(bucket).createSignedUrl(path, expiresIn)
}

export function uploadAvatar(path, file) {
  return supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true })
}

export function uploadProof(path, file) {
  return supabase.storage
    .from('proofs')
    .upload(path, file, { upsert: true })
}
