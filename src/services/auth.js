import { supabase } from '../lib/supabase'

export function signInWithPassword(email, password) {
  return supabase.auth.signInWithPassword({ email, password })
}

export function signOut() {
  return supabase.auth.signOut()
}

export function signUp(email, password, options) {
  return supabase.auth.signUp({ email, password, options })
}

export function signInWithOtp(email, options) {
  return supabase.auth.signInWithOtp({ email, options })
}

export function verifyOtp(email, token, type) {
  return supabase.auth.verifyOtp({ email, token, type })
}

export function resendOtp(type, email) {
  return supabase.auth.resend({ type, email })
}

export function getSession() {
  return supabase.auth.getSession()
}

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}
