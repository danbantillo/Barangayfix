import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) throw new Error('Application configuration is incomplete. Contact the site administrator.')

export const supabase = createClient(url, key)

// Account roles and approval status live in public.profiles (protected by RLS/triggers), not user_metadata.
