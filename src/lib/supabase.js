import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  throw new Error('Variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes (voir .env.example).')
}

export const supabase = createClient(url, key, {
  auth: {
    flowType: 'pkce',          // plus sûr pour OAuth / liens email
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
