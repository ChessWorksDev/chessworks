import { createClient } from '@supabase/supabase-js'

/**
 * True for keys that must never ship to a browser: new-style secret keys, and legacy JWT keys for any role but
 * `anon` (e.g. service_role). Such a key in the site's settings is ignored, so it can't do damage.
 */
export function isPrivilegedKey(key: string) {
  if (key.startsWith('sb_secret_')) return true
  if (!key.startsWith('eyJ')) return false
  try {
    const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.role !== 'anon'
  } catch {
    return true
  }
}

const url = import.meta.env.VITE_SUPABASE_URL
const rawKey: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
const key = isPrivilegedKey(rawKey) ? '' : rawKey
if (rawKey && !key) console.error('VITE_SUPABASE_PUBLISHABLE_KEY is a secret key. Use the publishable (or anon) key; online features are off.')

/** True when the browser has the public Supabase settings needed for online features. */
export const isSupabaseConfigured = Boolean(url && key)

/** Shared Supabase client, or null when not configured (offline features still work). */
export const supabase = isSupabaseConfigured ? createClient(url, key) : null
