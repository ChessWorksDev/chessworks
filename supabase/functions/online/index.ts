// Supabase Edge Function entry point (Deno). The logic lives in handler.ts so it can be tested in Node.
import postgres from 'postgres'
import { createHandler, type Query } from './handler.ts'

// SUPABASE_DB_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every Edge Function by Supabase.
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3 })
const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Access token -> account id, checked with Supabase Auth and remembered for a minute.
const users = new Map<string, { id: string; until: number }>()
async function userId(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const known = users.get(token)
  if (known && known.until > Date.now()) return known.id
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${token}` } })
  if (!res.ok) return null
  const user = await res.json()
  if (users.size > 1000) users.clear()
  users.set(token, { id: user.id, until: Date.now() + 60_000 })
  return user.id as string
}

const run: Query = (text, params = []) => sql.unsafe(text, params as never[])

Deno.serve(
  createHandler({
    query: run,
    transaction: (fn) => sql.begin((tx) => fn((text, params = []) => tx.unsafe(text, params as never[]))) as never,
    broadcast: async (topic, payload) => {
      const res = await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { apikey: serviceKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ topic, event: 'state', payload, private: false }] }),
      })
      if (!res.ok) throw new Error(`broadcast ${res.status}: ${await res.text()}`)
    },
    userId,
    allowedOrigin: Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  }),
)
