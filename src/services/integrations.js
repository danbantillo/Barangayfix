import { supabase } from '../lib/supabase'

export function sendTestEmail() {
  return supabase.functions.invoke('send-test-email')
}
