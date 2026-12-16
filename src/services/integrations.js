import { supabase } from '../lib/supabase'

export function sendTestEmail() {
  return supabase.functions.invoke('send-test-email')
}

export function testWebhook() {
  return supabase.functions.invoke('test-webhook')
}
