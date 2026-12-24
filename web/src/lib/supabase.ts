import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

if (!url || !key) {
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_KEY must be set. See web/.env.example.')
}

export const supabase = createClient<Database>(url, key, {
  // PKCE returns from Google with ?code=… in the query string, which leaves the
  // URL fragment free for the hash router.
  auth: { flowType: 'pkce' },
})

/** The address the app is served from, used as the return address after sign-in. */
export function appUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).toString()
}
