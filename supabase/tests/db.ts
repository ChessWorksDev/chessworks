import { migratedDb } from '../../scripts/guestRoomsDev.ts'

/** The real migrations on PGlite, with helpers that act as Supabase's browser roles. */
export async function testDb() {
  const db = await migratedDb()

  async function signUp(email: string, meta: Record<string, string>) {
    const { rows } = await db.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, meta])
    return rows[0].id
  }

  /** Runs SQL as a browser request would: anon, or authenticated as `userId`. */
  async function as<T>(userId: string | null, sql: string, params: unknown[] = []) {
    await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
    try {
      return (await db.query<T>(sql, params)).rows
    } finally {
      await db.exec('reset role')
    }
  }

  return { db, signUp, as }
}
