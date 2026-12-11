// Runs the guest-rooms Edge Function in Node against PGlite (Postgres in WebAssembly),
// using the real migrations. Used by tests and by `npm run dev:rooms` when no Supabase project is set up.
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { createHandler, type Deps } from '../supabase/functions/guest-rooms/handler.ts'

const migrations = join(import.meta.dirname, '../supabase/migrations')

// Just enough of what Supabase provides for the migrations to run: its roles and a minimal auth schema.
// auth.uid() reads the request.jwt.claim.sub setting, as on Supabase.
const supabaseStandIn = `
  create role anon; create role authenticated;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public to anon, authenticated;
`

/** A fresh in-memory Postgres with every migration applied. */
export async function migratedDb() {
  const db = new PGlite()
  await db.exec(supabaseStandIn)
  for (const file of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(migrations, file), 'utf8'))
  }
  return db
}

export async function createDevRooms(options: Partial<Deps> = {}) {
  const db = await migratedDb()
  const handler = createHandler({
    query: async (text, params) => (await db.query<Record<string, unknown>>(text, params)).rows,
    broadcast: async () => {}, // no Realtime locally: clients fall back to polling
    salt: 'dev',
    ...options,
  })
  return { db, handler }
}

/** Adapts a fetch-style handler to Node's http (Vite middleware). */
export const toNodeMiddleware = (handler: (req: Request) => Promise<Response>) => async (req: IncomingMessage, res: ServerResponse) => {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  headers.set('x-forwarded-for', req.socket.remoteAddress ?? 'local')
  const response = await handler(
    new Request(`http://localhost${req.url ?? '/'}`, { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }),
  )
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(await response.text())
}
