import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill it in.')

export const supabase = createClient(url, key)

// Role lives in app_metadata: only an admin (SQL / dashboard) can set it, users can't make themselves officials.
export const roleOf = (user) => user?.app_metadata?.role ?? 'resident'
