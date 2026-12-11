// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { testDb } from './db.ts'

// The real profiles migration on PGlite, checked as the roles Supabase uses for browser requests.

let db: Awaited<ReturnType<typeof testDb>>['db']
let signUp: Awaited<ReturnType<typeof testDb>>['signUp']
let as: Awaited<ReturnType<typeof testDb>>['as']

beforeEach(async () => {
  ;({ db, signUp, as } = await testDb())
})

describe('profiles', () => {
  it('creates a profile at sign-up with the starting rating and no stats', async () => {
    const id = await signUp('ana@example.com', { username: 'Ana_K', avatar: 'avatar:knight-green' })
    const [p] = await as<Record<string, unknown>>(null, 'select * from profiles where id = $1', [id])
    expect(p).toMatchObject({ username: 'Ana_K', avatar_url: 'avatar:knight-green', rating: 100, rating_deviation: 350, games_played: 0, wins: 0 })
    expect(Object.keys(p)).not.toContain('email')
  })

  it('rejects sign-ups with a taken (any case), reserved or invalid username', async () => {
    await signUp('a@example.com', { username: 'Knight' })
    await expect(signUp('b@example.com', { username: 'kNIGHT' })).rejects.toThrow(/unique/)
    for (const username of ['Guest1234', 'admin', 'ChessWorks', 'ab', 'has space', 'a'.repeat(21)]) {
      await expect(signUp(`${username.length}${username}@x.com`, { username })).rejects.toThrow(/check constraint/)
    }
    await expect(signUp('c@example.com', {})).rejects.toThrow(/null/)
    expect((await db.query('select count(*)::int as n from auth.users')).rows).toEqual([{ n: 1 }])
  })

  it('answers username availability case-insensitively, for signed-out visitors too', async () => {
    await signUp('a@example.com', { username: 'Rook_1' })
    const check = (name: string) => as<{ ok: boolean }>(null, 'select username_available($1) as ok', [name])
    expect(await check('rook_1')).toEqual([{ ok: false }])
    expect(await check('Rook_2')).toEqual([{ ok: true }])
  })

  it('lets players change only their own avatar, never ratings, stats or other players', async () => {
    const ana = await signUp('ana@example.com', { username: 'Ana' })
    const ben = await signUp('ben@example.com', { username: 'Ben' })

    await as(ana, `update profiles set avatar_url = 'avatar:rook-blue' where id = $1`, [ana])
    expect((await db.query('select avatar_url from profiles where id = $1', [ana])).rows).toEqual([{ avatar_url: 'avatar:rook-blue' }])

    await expect(as(ana, 'update profiles set rating = 3000 where id = $1', [ana])).rejects.toThrow(/permission denied/)
    await expect(as(ana, `update profiles set username = 'Ben2' where id = $1`, [ana])).rejects.toThrow(/permission denied/)
    await expect(as(ana, `update profiles set avatar_url = 'https://example.com/x.png' where id = $1`, [ana])).rejects.toThrow(/check constraint/)

    const changed = await as(ana, `update profiles set avatar_url = 'avatar:pawn-red' where id = $1 returning id`, [ben])
    expect(changed).toEqual([]) // RLS hides other players' rows from updates
    await expect(as(null, `update profiles set avatar_url = 'avatar:pawn-red' where id = $1`, [ana])).rejects.toThrow(/permission denied/)
    await expect(as(ana, `insert into profiles (id, username) values (gen_random_uuid(), 'Sneaky')`)).rejects.toThrow(/permission denied/)
    await expect(as(ana, 'delete from profiles where id = $1', [ana])).rejects.toThrow(/permission denied/)
  })

  it('keeps emails and guest-room data out of reach of browser roles', async () => {
    await signUp('ana@example.com', { username: 'Ana' })
    await expect(as(null, 'select email from auth.users')).rejects.toThrow(/permission denied/)
    await expect(as(null, 'select * from guest_rooms')).rejects.toThrow(/permission denied/)
  })

  it('removes the profile when the account is deleted', async () => {
    const id = await signUp('ana@example.com', { username: 'Ana' })
    await db.query('delete from auth.users where id = $1', [id])
    expect((await db.query('select count(*)::int as n from profiles')).rows).toEqual([{ n: 0 }])
  })
})
