/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  readonly VITE_BASE_PATH: string
  /** Optional: overrides the guest-rooms endpoint (the local dev server uses /api/guest-rooms). */
  readonly VITE_GUEST_ROOMS_URL?: string
}
