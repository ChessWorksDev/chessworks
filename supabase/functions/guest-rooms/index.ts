// Supabase Edge Function entry point (Deno). The logic lives in handler.ts so it can be tested in Node.
import postgres from 'postgres'
import { createHandler } from './handler.ts'

// SUPABASE_DB_URL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every Edge Function by Supabase.
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3 })
const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

Deno.serve(
  createHandler({
    query: (text, params = []) => sql.unsafe(text, params as never[]),
    // Realtime broadcast REST API. The key stays on the server; browsers only listen.
    broadcast: async (topic, payload) => {
      const res = await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { apikey: serviceKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ topic, event: 'state', payload, private: false }] }),
      })
      if (!res.ok) throw new Error(`broadcast ${res.status}: ${await res.text()}`)
    },
    salt: Deno.env.get('RATE_LIMIT_SALT') ?? serviceKey,
    allowedOrigin: Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  }),
)
