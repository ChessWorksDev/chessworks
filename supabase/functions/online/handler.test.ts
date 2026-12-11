// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { testDb } from '../../tests/db.ts'
import type { OnlineState, OnlineView } from '../_shared/online.ts'
import { createHandler, type Query } from './handler.ts'

// The real handler and migrations on PGlite. Time is simulated; the "access token" is the account id.

let t: number
let broadcasts: OnlineState[]
let handler: (req: Request) => Promise<Response>
let tdb: Awaited<ReturnType<typeof testDb>>
let ana: string, ben: string, cat: string

beforeEach(async () => {
  t = Date.UTC(2026, 11, 12, 12)
  broadcasts = []
  tdb = await testDb()
  const db = tdb.db
  const query: Query = async (text, params) => (await db.query<Record<string, unknown>>(text, params)).rows
  handler = createHandler({
    query,
    transaction: (fn) => db.transaction((tx) => fn(async (text, params) => (await tx.query<Record<string, unknown>>(text, params)).rows)),
    broadcast: async (_topic, payload) => void broadcasts.push(payload),
    userId: async (req) => req.headers.get('authorization')?.replace('Bearer ', '') || null,
    now: () => t,
  })
  ana = await tdb.signUp('a@x.invalid', { username: 'Ana' })
  ben = await tdb.signUp('b@x.invalid', { username: 'Ben' })
  cat = await tdb.signUp('c@x.invalid', { username: 'Cat' })
})

type Reply = { status: number; error?: string; state: OnlineView; gameId?: string; waiting?: boolean; challengeId?: string }

async function call(who: string | null, action: string, body: Record<string, unknown> = {}): Promise<Reply> {
  const res = await handler(
    new Request('http://x/online', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${who}` } : {}) },
      body: JSON.stringify({ action, ...body }),
    }),
  )
  return { status: res.status, ...((await res.json()) as object) } as Reply
}

const blitz = { initialMs: 300_000, incrementMs: 0 }
const profile = async (id: string) =>
  (await tdb.db.query<Record<string, number>>('select rating, rating_deviation, games_played, wins, losses, draws from profiles where id = $1', [id])).rows[0]

/** Pairs Ana and Ben through matchmaking and returns the game, with helpers that know who is White. */
async function matched(rated = true) {
  expect(await call(ana, 'seek', { ...blitz, rated })).toMatchObject({ status: 200, waiting: true })
  const paired = await call(ben, 'seek', { ...blitz, rated })
  expect(paired.gameId).toBeTruthy()
  const gameId = paired.gameId!
  const { state } = await call(ana, 'state', { roomId: gameId })
  const [white, black] = state.you === 'w' ? [ana, ben] : [ben, ana]
  let ply = 0
  const move = async (who: string, from: string, to: string) => {
    const r = await call(who, 'move', { roomId: gameId, ply, move: { from, to } })
    if (r.status === 200) ply = r.state.moveCount
    return r
  }
  return { gameId, white, black, move, state }
}

async function befriend(a: string, b: string) {
  await tdb.as(a, 'select send_friend_request($1)', [b])
  await tdb.as(b, 'select respond_friend_request($1, true)', [a])
}

describe('matchmaking', () => {
  it('pairs two players who want the same game, and the waiting player finds it on the next check', async () => {
    const { gameId, state } = await matched()
    expect(state).toMatchObject({ status: 'ready', rated: true, timeControl: blitz, moveCount: 0 })
    expect(state.accounts.w.rating).toBe(100)
    expect([state.players.w, state.players.b].sort()).toEqual(['Ana', 'Ben'])
    expect(await call(ana, 'seek', { ...blitz, rated: true })).toMatchObject({ gameId }) // one game at a time
    expect((await tdb.db.query('select * from match_queue')).rows).toEqual([])
  })

  it("doesn't pair different time controls, rated with casual, blocked players, or a player who left", async () => {
    await call(ana, 'seek', { ...blitz, rated: true })
    expect(await call(ben, 'seek', { ...blitz, rated: false })).toMatchObject({ waiting: true })
    expect(await call(cat, 'seek', { initialMs: 600_000, incrementMs: 0, rated: true })).toMatchObject({ waiting: true })

    await tdb.as(cat, 'select block_player($1)', [ana])
    expect(await call(cat, 'seek', { ...blitz, rated: true })).toMatchObject({ waiting: true })

    await call(ben, 'unseek')
    t += 11_000 // Ana stopped checking in
    expect(await call(ben, 'seek', { ...blitz, rated: true })).toMatchObject({ waiting: true })
  })

  it('needs an account and valid settings', async () => {
    expect(await call(null, 'seek', { ...blitz, rated: true })).toMatchObject({ status: 401, error: 'Log in to play online.' })
    expect((await call(ana, 'seek', { initialMs: 1000, incrementMs: 0, rated: true })).status).toBe(400)
    expect((await call(ana, 'seek', { ...blitz })).error).toBe('Choose rated or casual.')
  })
})

describe('account games', () => {
  it('plays a rated game to checkmate and rates it once: ratings, history and stats', async () => {
    const { gameId, white, black, move } = await matched()
    await move(white, 'f2', 'f3')
    await move(black, 'e7', 'e5')
    await move(white, 'g2', 'g4')
    const mate = await move(black, 'd8', 'h4')
    expect(mate.state).toMatchObject({ status: 'completed', outcome: { result: '0-1', reason: 'checkmate' } })
    expect(mate.state.ratingAfter.b).toBeGreaterThan(100)
    expect(mate.state.ratingAfter.w).toBe(100) // the floor
    expect(mate.state.pgn).toContain('[Event "ChessWorks rated game"]')
    expect(broadcasts.at(-1)).toMatchObject({ status: 'completed', ratingAfter: mate.state.ratingAfter })

    expect(await profile(black)).toMatchObject({ games_played: 1, wins: 1, losses: 0 })
    expect((await profile(black)).rating).toBeCloseTo(mate.state.ratingAfter.b!, 0)
    expect((await profile(black)).rating_deviation).toBeLessThan(350)
    expect(await profile(white)).toMatchObject({ games_played: 1, losses: 1, rating: 100 })

    const history = await tdb.as<{ game_id: string; rating_before: number }>(black, 'select game_id, rating_before from rating_history')
    expect(history).toEqual([{ game_id: gameId, rating_before: 100 }]) // each player sees only their own

    expect((await call(white, 'resign', { roomId: gameId })).status).toBe(409) // already over: nothing rated twice
    expect((await tdb.db.query('select count(*)::int as n from rating_history')).rows).toEqual([{ n: 2 }])
  })

  it('counts casual games in stats but not in ratings', async () => {
    const { gameId, white } = await matched(false)
    const r = await call(white, 'resign', { roomId: gameId })
    expect(r.state).toMatchObject({ status: 'completed', ratingAfter: { w: null, b: null } })
    expect(await profile(white)).toMatchObject({ games_played: 1, losses: 1, rating: 100, rating_deviation: 350 })
    expect((await tdb.db.query('select count(*)::int as n from rating_history')).rows).toEqual([{ n: 0 }])
  })

  it('aborts unstarted games without a result: by request before both move, or when nobody moves in time', async () => {
    const first = await matched()
    await first.move(first.white, 'e2', 'e4')
    expect((await call(first.black, 'abort', { roomId: first.gameId })).state.status).toBe('aborted')
    expect(await profile(ana)).toMatchObject({ games_played: 0, rating: 100 })

    const second = await matched()
    await second.move(second.white, 'e2', 'e4')
    await second.move(second.black, 'e7', 'e5')
    expect(await call(second.white, 'abort', { roomId: second.gameId })).toMatchObject({ status: 409, error: expect.stringContaining('Resign instead') })
    await call(second.white, 'resign', { roomId: second.gameId })

    const third = await matched()
    t += 91_000 // White never moved
    expect((await call(third.black, 'state', { roomId: third.gameId })).state.status).toBe('aborted')
    expect(await call(ana, 'seek', { ...blitz, rated: true })).toMatchObject({ waiting: true }) // free to play again
  })

  it('settles a flagged clock and rates it', async () => {
    const { gameId, white, black, move } = await matched()
    await move(white, 'e2', 'e4')
    await move(black, 'e7', 'e5')
    t += 301_000 // White's clock runs out
    const r = await call(black, 'state', { roomId: gameId })
    expect(r.state).toMatchObject({ status: 'completed', outcome: { reason: 'timeout' } })
    expect(await profile(white)).toMatchObject({ games_played: 1, losses: 1 })
  })

  it('keeps other players out of a game', async () => {
    const { gameId, move } = await matched()
    expect(await call(cat, 'state', { roomId: gameId })).toMatchObject({ status: 403 })
    expect(await call(cat, 'resign', { roomId: gameId })).toMatchObject({ status: 403 })
    expect((await move(cat, 'e2', 'e4')).status).toBe(403)
    expect(await tdb.as(cat, 'select id from games')).toEqual([])
    expect(await tdb.as(ana, 'select id from games')).toEqual([{ id: gameId }])
  })
})

describe('challenges', () => {
  const challenge = (from: string, to: string, extra: Record<string, unknown> = {}) =>
    call(from, 'challenge', { to, ...blitz, rated: true, color: 'w', ...extra })

  it('lets friends challenge each other; accepting starts the game with the chosen colors', async () => {
    expect(await challenge(ana, ben)).toMatchObject({ status: 403, error: 'You can only challenge your friends.' })
    await befriend(ana, ben)
    const { challengeId } = await challenge(ana, ben, { color: 'b', rated: false })
    expect(await challenge(ana, ben)).toMatchObject({ status: 409 })
    expect(await tdb.as(ben, 'select kind, challenge_id from notifications where kind = $1', ['challenge'])).toEqual([{ kind: 'challenge', challenge_id: challengeId }])
    expect(await tdb.as(cat, 'select id from challenges')).toEqual([])

    const accepted = await call(ben, 'accept-challenge', { challengeId })
    const { state } = await call(ana, 'state', { roomId: accepted.gameId })
    expect(state).toMatchObject({ you: 'b', rated: false, players: { w: 'Ben', b: 'Ana' } })
    expect(await tdb.as(ana, `select kind, game_id from notifications where kind = 'challenge_accepted'`)).toEqual([{ kind: 'challenge_accepted', game_id: accepted.gameId }])
    expect(await call(ben, 'accept-challenge', { challengeId })).toMatchObject({ status: 409 })
  })

  it('declines, cancels and expires challenges', async () => {
    await befriend(ana, ben)
    const first = await challenge(ana, ben)
    await call(ben, 'decline-challenge', { challengeId: first.challengeId })
    expect(await tdb.as(ana, `select kind from notifications`)).toEqual([{ kind: 'friend_accepted' }, { kind: 'challenge_declined' }])

    const second = await challenge(ana, ben)
    expect(await call(ben, 'cancel-challenge', { challengeId: second.challengeId })).toMatchObject({ status: 404 }) // only the sender cancels
    await call(ana, 'cancel-challenge', { challengeId: second.challengeId })
    expect(await call(ben, 'accept-challenge', { challengeId: second.challengeId })).toMatchObject({ status: 409 })

    const third = await challenge(ana, ben)
    t += 11 * 60_000
    expect(await call(ben, 'accept-challenge', { challengeId: third.challengeId })).toMatchObject({ status: 409 })
  })

  it("can't start a second game, or challenge someone who blocked you", async () => {
    await befriend(ana, ben)
    await befriend(ana, cat)
    const { challengeId } = await challenge(ana, ben)
    const { white, move, gameId } = await matched()
    await move(white, 'e2', 'e4')
    expect(await call(ben, 'accept-challenge', { challengeId })).toMatchObject({ status: 409, error: 'Finish your current game first.' })
    await call(white, 'resign', { roomId: gameId })

    await tdb.as(cat, 'select block_player($1)', [ana])
    expect(await challenge(ana, cat)).toMatchObject({ status: 403 })
  })
})
