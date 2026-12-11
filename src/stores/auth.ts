import type { AuthError, SupabaseClient, User } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { loginEmail, type Profile } from '../features/account/profile'
import { supabase } from '../services/supabase/client'
import { useGuestName } from './guestIdentity'

// Sign-in state for the whole app. Supabase keeps the session in localStorage and refreshes it,
// so players stay signed in across visits until they sign out.

export type AuthState = {
  status: 'unavailable' | 'loading' | 'signedOut' | 'signedIn'
  user: User | null
  profile: Profile | null
  /** Signed in, but the profile could not be loaded. */
  profileError: boolean
}

/** A failure to show the player, already in plain words. */
export class AccountError extends Error {}

const friendly: [RegExp, string][] = [
  [/invalid login credentials/i, 'Wrong username or password.'],
  [/already registered|already exists/i, 'That username is taken. Pick another.'],
  [/rate limit|too many|security purposes/i, 'Too many attempts. Wait a few minutes and try again.'],
  [/password should be|weak password/i, 'Choose a longer, harder-to-guess password.'],
  [/same password|different from the old/i, 'Choose a password different from your current one.'],
  [/signups not allowed/i, 'New accounts are switched off right now.'],
  [/failed to fetch|network/i, "Couldn't reach the server. Check your connection and try again."],
]

function toAccountError(e: AuthError | Error): AccountError {
  return new AccountError(friendly.find(([re]) => re.test(e.message))?.[1] ?? 'Something went wrong. Try again.')
}

export function createAuthStore(client: SupabaseClient | null) {
  let state: AuthState = { status: client ? 'loading' : 'unavailable', user: null, profile: null, profileError: false }
  const listeners = new Set<() => void>()
  const set = (patch: Partial<AuthState>) => {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  }

  function need() {
    if (!client) throw new AccountError('Accounts are not set up on this site yet.')
    return client
  }

  async function loadProfile(userId: string) {
    const { data, error } = await need().from('profiles').select('*').eq('id', userId).maybeSingle()
    if (state.user?.id !== userId) return // signed out or switched meanwhile
    set({ profile: (data as Profile | null) ?? null, profileError: Boolean(error) || !data })
  }

  client?.auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null
    if (!user) return set({ status: 'signedOut', user: null, profile: null, profileError: false })
    const sameUser = state.user?.id === user.id
    set({ status: 'signedIn', user, ...(sameUser ? {} : { profile: null, profileError: false }) })
    // Supabase asks not to await its own calls inside this callback.
    if (!sameUser) setTimeout(() => void loadProfile(user.id))
  })

  async function run<T extends { error: AuthError | null }>(call: Promise<T>): Promise<T> {
    let result: T
    try {
      result = await call
    } catch (e) {
      throw toAccountError(e as Error)
    }
    if (result.error) throw toAccountError(result.error)
    return result
  }

  const store = {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    async usernameAvailable(username: string) {
      const { data, error } = await need().rpc('username_available', { name: username.trim() })
      if (error) throw toAccountError(error)
      return data === true
    },

    async signUp({ username, password, avatar }: { username: string; password: string; avatar: string | null }) {
      if (!(await store.usernameAvailable(username))) throw new AccountError('That username is taken. Pick another.')
      const options = { data: { username: username.trim(), avatar: avatar ?? '' } }
      let session
      try {
        session = (await run(need().auth.signUp({ email: loginEmail(username), password, options }))).data.session
      } catch (e) {
        // The database refuses a username taken a moment ago; Supabase reports that only as a generic error.
        if (!(await store.usernameAvailable(username).catch(() => true))) throw new AccountError('That username was just taken. Pick another.')
        throw e
      }
      // Only if "Confirm email" is turned back on in Supabase: these accounts have no inbox to confirm.
      if (!session) throw new AccountError('Account created, but this site still asks for email confirmation. Ask the site owner to turn it off.')
    },

    async signIn(login: string, password: string) {
      await run(need().auth.signInWithPassword({ email: loginEmail(login), password }))
    },

    async signOut() {
      await run(need().auth.signOut())
    },

    async updatePassword(password: string) {
      await run(need().auth.updateUser({ password }))
    },

    async updateAvatar(avatar: string | null) {
      const id = state.user?.id
      if (!id) throw new AccountError('Sign in first.')
      const { data, error } = await need().from('profiles').update({ avatar_url: avatar }).eq('id', id).select().single()
      if (error) throw toAccountError(error)
      set({ profile: data as Profile })
    },

    retryProfile() {
      if (state.user) void loadProfile(state.user.id)
    },
  }
  return store
}

export const auth = createAuthStore(supabase)

export function useAuth() {
  return useSyncExternalStore(auth.subscribe, auth.get)
}

/** The name shown in games: the account username when signed in, otherwise the guest name. */
export function usePlayerName() {
  const guest = useGuestName()
  return useAuth().profile?.username ?? guest
}
