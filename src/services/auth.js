import { supabase } from '../lib/supabase'

export function signInWithPassword(email, password) {
  return supabase.auth.signInWithPassword({
    email,
    password
  })
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({
    scope: 'global'
  })

  if (error) {
    console.error('Logout failed:', error.message)
    return { error }
  }

  return { error: null }
}

export function signUp(email, password, options) {
  return supabase.auth.signUp({
    email,
    password,
    options
  })
}

export function signInWithOtp(email, options) {
  return supabase.auth.signInWithOtp({
    email,
    options
  })
}

export function verifyOtp(email, token, type) {
  return supabase.auth.verifyOtp({
    email,
    token,
    type
  })
}

export function resendOtp(type, email) {
  return supabase.auth.resend({
    type,
    email
  })
}

export function getSession() {
  return supabase.auth.getSession()
}

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}