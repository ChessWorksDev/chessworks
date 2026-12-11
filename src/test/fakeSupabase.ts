import type { SupabaseClient } from '@supabase/supabase-js'
import type { Profile } from '../features/account/profile'

type Listener = (event: string, session: { user: { id: string; email: string } } | null) => void

/** In-memory stand-in for the parts of the Supabase client the account code uses. */
export function fakeSupabase() {
  const users: { id: string; email: string; password: string }[] = []
  const profiles: Profile[] = []
  const listeners: Listener[] = []
  let session: { user: { id: string; email: string } } | null = null
  const emit = (event: string) => listeners.forEach((l) => l(event, session))
  const err = (message: string) => ({ data: { session: null, user: null }, error: { message } })

  const client = {
    auth: {
      onAuthStateChange(l: Listener) {
        listeners.push(l)
        queueMicrotask(() => l('INITIAL_SESSION', session))
        return { data: { subscription: { unsubscribe() {} } } }
      },
      async signUp({ email, password, options }: { email: string; password: string; options: { data: { username: string; avatar: string } } }) {
        if (profiles.some((p) => p.username.toLowerCase() === options.data.username.toLowerCase())) return err('Database error saving new user')
        const user = { id: crypto.randomUUID(), email }
        users.push({ ...user, password })
        profiles.push({
          id: user.id,
          username: options.data.username,
          avatar_url: options.data.avatar || null,
          rating: 1200,
          rating_deviation: 350,
          games_played: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          created_at: '2026-12-10T12:00:00Z',
        })
        session = { user }
        emit('SIGNED_IN')
        return { data: { session, user }, error: null }
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const u = users.find((x) => x.email === email && x.password === password)
        if (!u) return err('Invalid login credentials')
        session = { user: { id: u.id, email: u.email } }
        emit('SIGNED_IN')
        return { data: { session }, error: null }
      },
      async signOut() {
        session = null
        emit('SIGNED_OUT')
        return { error: null }
      },
      async updateUser({ password }: { password: string }) {
        const u = users.find((x) => x.id === session?.user.id)
        if (!u) return err('Auth session missing!')
        u.password = password
        return { data: { user: session?.user }, error: null }
      },
    },
    async rpc(fn: string, args: { name?: string } = {}) {
      if (fn !== 'username_available') return { data: [], error: null } // friends, presence: nothing to show
      return { data: !profiles.some((p) => p.username.toLowerCase() === args.name!.toLowerCase()), error: null }
    },
    // Realtime: accepted and silent.
    channel() {
      const ch = { on: () => ch, subscribe: () => ch }
      return ch
    },
    async removeChannel() {},
    from(table: string) {
      if (table !== 'profiles') {
        // Games, challenges, notifications: empty, whatever the filters.
        const empty: Record<string, unknown> = { then: (ok: (r: unknown) => void) => ok({ data: [], error: null }) }
        for (const m of ['select', 'eq', 'gt', 'in', 'is', 'order', 'limit', 'update']) empty[m] = () => empty
        return empty
      }
      let patch: Partial<Profile> | null = null
      const q = {
        select: () => q,
        update: (p: Partial<Profile>) => ((patch = p), q),
        eq: (_col: 'id', id: string) => {
          const row = profiles.find((p) => p.id === id)
          if (row && patch) Object.assign(row, patch)
          const result = { data: row ? { ...row } : null, error: null }
          return { maybeSingle: async () => result, select: () => ({ single: async () => result }) }
        },
      }
      return q
    },
  }

  return {
    client: client as unknown as SupabaseClient,
    users,
    profiles,
  }
}
