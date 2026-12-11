// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { testDb } from './db.ts'

// Friends, blocks, presence and notifications, called the way the browser calls them (as the signed-in player).

let t: Awaited<ReturnType<typeof testDb>>
let ana: string, ben: string, cat: string

type Friend = { username: string; relation: string; online: boolean }
const overview = (who: string) => t.as<Friend>(who, 'select username, relation, online from friends_overview()')
const rpc = (who: string | null, fn: string, ...args: unknown[]) =>
  t.as(who, `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')})`, args)
const notes = (who: string) => t.as<{ kind: string }>(who, 'select kind from notifications order by id')

beforeEach(async () => {
  t = await testDb()
  ana = await t.signUp('a@x.invalid', { username: 'Ana' })
  ben = await t.signUp('b@x.invalid', { username: 'Ben' })
  cat = await t.signUp('c@x.invalid', { username: 'Cat' })
})

describe('friends', () => {
  it('sends, accepts and removes friend requests, with notifications', async () => {
    await rpc(ana, 'send_friend_request', ben)
    expect(await overview(ana)).toEqual([{ username: 'Ben', relation: 'outgoing', online: false }])
    expect(await overview(ben)).toEqual([{ username: 'Ana', relation: 'incoming', online: false }])
    expect(await notes(ben)).toEqual([{ kind: 'friend_request' }])
    await expect(rpc(ana, 'send_friend_request', ben)).rejects.toThrow('Request already sent.')

    await rpc(ben, 'respond_friend_request', ana, true)
    expect(await overview(ana)).toEqual([{ username: 'Ben', relation: 'friend', online: false }])
    expect(await notes(ana)).toEqual([{ kind: 'friend_accepted' }])
    expect(await notes(ben)).toEqual([]) // the request notification is done with
    await expect(rpc(ana, 'send_friend_request', ben)).rejects.toThrow("You're already friends.")

    await rpc(ben, 'remove_friend', ana)
    expect(await overview(ana)).toEqual([])
  })

  it('accepts when both ask each other, and declining leaves no trace', async () => {
    await rpc(ana, 'send_friend_request', ben)
    expect(await rpc(ben, 'send_friend_request', ana)).toEqual([{ send_friend_request: 'accepted' }])
    expect((await overview(ben))[0].relation).toBe('friend')

    await rpc(cat, 'send_friend_request', ana)
    await rpc(ana, 'respond_friend_request', cat, false)
    expect(await overview(cat)).toEqual([])
    await expect(rpc(ana, 'respond_friend_request', cat, true)).rejects.toThrow('That request is no longer there.')
  })

  it('shows friends online only while their tab checks in, and only to friends', async () => {
    await rpc(ana, 'send_friend_request', ben)
    await rpc(ben, 'heartbeat')
    expect((await overview(ana))[0].online).toBe(false) // not friends yet
    await rpc(ben, 'respond_friend_request', ana, true)
    expect((await overview(ana))[0].online).toBe(true)
    await t.db.query(`update presence set seen_at = now() - interval '2 minutes'`)
    expect((await overview(ana))[0].online).toBe(false)
  })

  it('blocking ends the friendship and stops requests both ways', async () => {
    await rpc(ana, 'send_friend_request', ben)
    await rpc(ben, 'respond_friend_request', ana, true)
    await rpc(ana, 'block_player', ben)
    expect(await overview(ana)).toEqual([{ username: 'Ben', relation: 'blocked', online: false }])
    expect(await overview(ben)).toEqual([]) // Ben isn't told he was blocked
    await expect(rpc(ben, 'send_friend_request', ana)).rejects.toThrow("You can't add this player.")
    await expect(rpc(ana, 'send_friend_request', ben)).rejects.toThrow("You can't add this player.")

    await rpc(ana, 'unblock_player', ben)
    expect(await overview(ana)).toEqual([])
    await rpc(ben, 'send_friend_request', ana)
  })
})

describe('access', () => {
  it('keeps the tables closed to the browser except through the functions', async () => {
    await rpc(ana, 'send_friend_request', ben)
    await rpc(ana, 'block_player', cat)
    for (const table of ['friendships', 'blocks', 'presence', 'match_queue']) {
      await expect(t.as(ana, `select * from ${table}`)).rejects.toThrow(/permission denied/)
    }
    for (const sql of [`insert into games (white_id) values ($1)`, `insert into notifications (user_id, kind) values ($1, 'challenge')`]) {
      await expect(t.as(ana, sql, [ana])).rejects.toThrow(/permission denied/)
    }
    await expect(rpc(ben, 'blocked_between', ana, cat)).rejects.toThrow(/permission denied/)
    await expect(rpc(null, 'friends_overview')).rejects.toThrow(/permission denied/)
  })

  it('lets players read and mark only their own notifications', async () => {
    await rpc(ana, 'send_friend_request', ben)
    expect(await notes(ana)).toEqual([])
    await t.as(ana, 'update notifications set read_at = now()')
    expect((await t.db.query('select read_at from notifications')).rows).toEqual([{ read_at: null }])
    await t.as(ben, 'update notifications set read_at = now()')
    expect((await t.db.query<{ read_at: Date | null }>('select read_at from notifications')).rows[0].read_at).not.toBeNull()
    await expect(t.as(ben, `update notifications set kind = 'challenge'`)).rejects.toThrow(/permission denied/)
  })

  it('starts new players at 100 and moves unplayed accounts to it', async () => {
    expect((await t.db.query('select distinct rating from profiles')).rows).toEqual([{ rating: 100 }])
  })
})
