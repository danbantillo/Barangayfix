import { supabase } from '../lib/supabase'

export function fetchStaffDirectory() {
  return supabase
    .from('staff_directory')
    .select('id, full_name, role')
}

export function fetchStaffById(staffId) {
  return supabase
    .from('staff_directory')
    .select('id, full_name, role')
    .eq('id', staffId)
    .maybeSingle()
}

export function fetchAdminProfiles() {
  return supabase
    .from('staff_directory')
    .select('id')
    .eq('role', 'admin')
}
