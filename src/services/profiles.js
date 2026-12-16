import { supabase } from '../lib/supabase'

export function getLoginProfile(userId) {
  return supabase
    .from('profiles')
    .select('role, verification_status')
    .eq('id', userId)
    .maybeSingle()
}

export function fetchAllProfiles(profileColumns) {
  return supabase
    .from('profiles')
    .select(profileColumns)
    .order('created_at', { ascending: false })
}

export function updateRegisteredProfile(userId, profile) {
  return supabase
    .from('profiles')
    .update(profile)
    .eq('id', userId)
    .select('id')
    .maybeSingle()
}

export function fetchDashboardProfiles() {
  return supabase
    .from('profiles')
    .select('id, verification_status, role')
}

export function getAuthGateProfile(userId) {
  return supabase
    .from('profiles')
    .select('id, full_name, address, avatar_url, proof_url, role, verification_status, requested_role')
    .eq('id', userId)
    .maybeSingle()
}
