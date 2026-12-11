import { Chess, type Color } from 'chess.js'
import { customTimeControl, type TimeControl } from '../_shared/chess/timeControls.ts'
import { rateGame, type Rating } from '../_shared/glicko2.ts'
import { CHALLENGE_MINUTES, FIRST_MOVE_SECONDS, gameTopic, type OnlineState, type OnlineView } from '../_shared/online.ts'
import { drawChanges, moveChanges, PlayError, resignChanges, timeoutChanges, type Changes, type PlayRow } from '../_shared/play.ts'

/**
 * The online API for signed-in players: matchmaking, friend challenges and account games, rated or casual.
 * One POST endpoint, `{ action, ...fields }`, like guest-rooms. The player is whoever the Supabase access token in
 * the Authorization header belongs to. Every move is checked here; ratings change only here, once per game.
 */

export type Row = Record<string, unknown>
export type Query = (sql: string, params?: unknown[]) => Promise<Row[]>
export type Deps = {
  query: Query
  /** Runs `fn` in one database transaction. */
  transaction: <T>(fn: (query: Query) => Promise<T>) => Promise<T>
  /** Pushes new game state to both players (Supabase Realtime). Failures are logged: clients also poll. */
  broadcast: (topic: string, payload: OnlineState) => Promise<void>
  /** The account behind the request's access token, or null. */
  userId: (req: Request) => Promise<string | null>
  now?: () => number
  allowedOrigin?: string
}

type Game = PlayRow & {
  id: string
  white_id: string
  black_id: string
  rated: boolean
  status: OnlineState['status']
  white_rating: number
  black_rating: number
  white_rating_after: number | null
  black_rating_after: number | null
  version: number
  expires_at: Date
  white_name: string
  black_name: string
  white_avatar: string | null
  black_avatar: string | null
}

class HttpError extends Error {
  status: number
  state?: OnlineView
  constructor(status: number, message: string, state?: OnlineView) {
    super(message)
    this.status = status
    this.state = state
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MIN = 60_000
const MATCH_LOCK = 6001 // advisory lock: pairing and game creation happen one at a time, so nobody gets two games
const iso = (ms: number) => new Date(ms).toISOString()
const coin = () => (crypto.getRandomValues(new Uint8Array(1))[0] & 1) === 1

const GAME_SELECT = `select g.*, w.username as white_name, w.avatar_url as white_avatar, b.username as black_name, b.avatar_url as black_avatar
  from games g join profiles w on w.id = g.white_id join profiles b on b.id = g.black_id`

function stateOf(g: Game, now: number): OnlineState {
  return {
    roomId: g.id,
    status: g.status,
    version: g.version,
    players: { w: g.white_name, b: g.black_name },
    timeControl: { initialMs: g.initial_ms, incrementMs: g.increment_ms },
    fen: g.current_fen,
    pgn: g.pgn,
    moveCount: g.move_count,
    clock: { w: g.white_clock_ms, b: g.black_clock_ms, turnStartedAt: g.turn_started_at?.getTime() ?? null },
    serverNow: now,
    drawOffer: g.draw_offer,
    drawDeclinedBy: g.draw_declined_by,
    outcome: g.result ? { result: g.result, reason: g.end_reason! } : null,
    expiresAt: g.expires_at.getTime(),
    rated: g.rated,
    accounts: {
      w: { id: g.white_id, username: g.white_name, avatar: g.white_avatar, rating: g.white_rating },
      b: { id: g.black_id, username: g.black_name, avatar: g.black_avatar, rating: g.black_rating },
    },
    ratingAfter: { w: g.white_rating_after, b: g.black_rating_after },
  }
}

const headersOf = (g: Game) => ({ Event: `ChessWorks ${g.rated ? 'rated' : 'casual'} game`, White: g.white_name, Black: g.black_name })
const colorOf = (g: Game, userId: string): Color | null => (g.white_id === userId ? 'w' : g.black_id === userId ? 'b' : null)
const abortChanges = (now: number): Changes => ({ status: 'aborted', turn_started_at: null, draw_offer: null, expires_at: iso(now) })

function timeControlOf(body: Record<string, unknown>): TimeControl {
  const tc = customTimeControl(Number(body.initialMs) / MIN, Number(body.incrementMs) / 1000)
  if (typeof tc === 'string') throw new HttpError(400, tc)
  return tc
}

function idOf(body: Record<string, unknown>, field: string, what: string) {
  const id = String(body[field] ?? '')
  if (!UUID.test(id)) throw new HttpError(400, `Missing or invalid ${what}.`)
  return id
}

export function createHandler(deps: Deps) {
  const now = deps.now ?? (() => Date.now())
  const cors = {
    'Access-Control-Allow-Origin': deps.allowedOrigin ?? '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  const view = (g: Game, you: Color): OnlineView => ({ ...stateOf(g, now()), you })
  const loadGame = async (q: Query, id: string) => (await q(`${GAME_SELECT} where g.id = $1`, [id]))[0] as Game | undefined

  async function player(req: Request) {
    const id = await deps.userId(req)
    if (!id) throw new HttpError(401, 'Log in to play online.')
    return id
  }

  /** Profile changes when a game ends: stats always, ratings for rated games. */
  async function finishing(q: Query, g: Game, result: string) {
    const whiteScore = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5
    let rated: { w: Rating; b: Rating } | null = null
    const before: Record<Color, Rating> = { w: { rating: g.white_rating, rd: 350, vol: 0.06 }, b: { rating: g.black_rating, rd: 350, vol: 0.06 } }
    if (g.rated) {
      const rows = await q('select id, rating, rating_deviation as rd, rating_volatility as vol from profiles where id in ($1, $2)', [g.white_id, g.black_id])
      for (const r of rows) before[r.id === g.white_id ? 'w' : 'b'] = { rating: Number(r.rating), rd: Number(r.rd), vol: Number(r.vol) }
      rated = rateGame(before.w, before.b, whiteScore)
    }
    const score = { w: whiteScore, b: 1 - whiteScore }
    return { before, rated, score }
  }

  /** Applies changes if nobody else changed the game first, then broadcasts. A finished game updates both profiles in the same statement. */
  async function save(q: Query, g: Game, changes: Changes, you: Color | null): Promise<Game> {
    const keys = Object.keys(changes)
    const params: unknown[] = [g.id, g.version, ...keys.map((k) => changes[k]), iso(now())]
    const p = (v: unknown) => (params.push(v), `$${params.length}`)
    const set = `${keys.map((k, i) => `${k} = $${i + 3}`).join(', ')}, version = version + 1, updated_at = $${keys.length + 3}::timestamptz`
    let sql = `update games set ${set} where id = $1 and version = $2 returning *`

    if (changes.status === 'completed') {
      const { before, rated, score } = await finishing(q, g, String(changes.result))
      const profile = (c: Color) => `update profiles set games_played = games_played + 1,
          wins = wins + ${p(score[c] === 1 ? 1 : 0)}::int, losses = losses + ${p(score[c] === 0 ? 1 : 0)}::int,
          draws = draws + ${p(score[c] === 0.5 ? 1 : 0)}::int,
          rating = coalesce(${p(rated?.[c].rating ?? null)}::float8, rating),
          rating_deviation = coalesce(${p(rated?.[c].rd ?? null)}::float8, rating_deviation),
          rating_volatility = coalesce(${p(rated?.[c].vol ?? null)}::float8, rating_volatility)
        where id = ${p(c === 'w' ? g.white_id : g.black_id)}::uuid and exists (select 1 from g)`
      const history = (c: Color) =>
        `(${p(c === 'w' ? g.white_id : g.black_id)}::uuid, ${p(before[c].rating)}::float8, ${p(rated?.[c].rating ?? before[c].rating)}::float8)`
      sql = `with g as (update games set ${set},
            white_rating_after = ${p(rated ? Math.round(rated.w.rating) : null)}::int,
            black_rating_after = ${p(rated ? Math.round(rated.b.rating) : null)}::int
          where id = $1 and version = $2 returning *),
        pw as (${profile('w')}),
        pb as (${profile('b')}),
        h as (insert into rating_history (user_id, game_id, rating_before, rating_after)
          select v.user_id, g.id, v.before, v.after from g, (values ${history('w')}, ${history('b')}) v (user_id, before, after) where g.rated)
        select * from g`
    }

    const saved = (await q(sql, params))[0] as Game | undefined
    if (!saved) {
      const fresh = await loadGame(q, g.id)
      throw new HttpError(409, 'The game changed at the same moment. Try again.', fresh && you ? view(fresh, you) : undefined)
    }
    const merged: Game = { ...g, ...saved } // keeps the joined names and avatars
    await deps.broadcast(gameTopic(g.id), stateOf(merged, now())).catch((e) => console.error('broadcast failed', e))
    return merged
  }

  /** Settles what time has decided: games nobody started (aborted) and flagged clocks. */
  async function settle(q: Query, g: Game, you: Color | null): Promise<Game> {
    const t = now()
    const firstMoveLate = FIRST_MOVE_SECONDS * 1000
    const unstarted =
      (g.status === 'ready' && g.expires_at.getTime() <= t) ||
      (g.status === 'active' && g.move_count === 1 && g.turn_started_at!.getTime() + firstMoveLate <= t)
    if (unstarted) return save(q, g, abortChanges(t), you)
    const flagged = timeoutChanges(g, headersOf(g), t)
    return flagged ? save(q, g, flagged, you) : g
  }

  /** The player's unfinished game, if any (after settling any that time has decided). */
  async function openGameOf(q: Query, userId: string) {
    const games = (await q(`${GAME_SELECT} where g.status in ('ready', 'active') and $1 in (g.white_id, g.black_id)`, [userId])) as Game[]
    for (const g of games) {
      const settled = await settle(q, g, null)
      if (settled.status === 'ready' || settled.status === 'active') return settled.id
    }
    return null
  }

  async function createGame(q: Query, whiteId: string, blackId: string, tc: TimeControl, rated: boolean) {
    const t = now()
    const [row] = await q(
      `insert into games (white_id, black_id, rated, initial_ms, increment_ms, current_fen, white_clock_ms, black_clock_ms,
         white_rating, black_rating, expires_at)
       values ($1, $2, $3, $4::int, $5::int, $6, $4::int, $4::int,
         (select round(rating) from profiles where id = $1), (select round(rating) from profiles where id = $2), $7::timestamptz)
       returning id`,
      [whiteId, blackId, rated, tc.initialMs, tc.incrementMs, new Chess().fen(), iso(t + FIRST_MOVE_SECONDS * 1000)],
    )
    return String(row.id)
  }

  async function memberGame(q: Query, req: Request, body: Record<string, unknown>) {
    const gameId = idOf(body, 'roomId', 'game')
    const userId = await player(req)
    const g = await loadGame(q, gameId)
    if (!g) throw new HttpError(404, 'This game no longer exists.')
    const you = colorOf(g, userId)
    if (!you) throw new HttpError(403, 'You are not a player in this game.')
    return { game: await settle(q, g, you), you }
  }

  /** A game action by a player: the shared rules decide the changes. */
  async function play(req: Request, body: Record<string, unknown>, decide: (g: Game, you: Color) => Changes) {
    const { game, you } = await memberGame(deps.query, req, body)
    if (game.status !== 'ready' && game.status !== 'active') throw new HttpError(409, 'This game is over.', view(game, you))
    let changes: Changes
    try {
      changes = decide(game, you)
    } catch (e) {
      throw e instanceof PlayError ? new HttpError(e.status, e.message, view(game, you)) : e
    }
    return { state: view(await save(deps.query, game, changes, you), you) }
  }

  const notify = (q: Query, userId: string, kind: string, actorId: string, challengeId: string | null, gameId: string | null = null) =>
    q('insert into notifications (user_id, kind, actor_id, challenge_id, game_id) values ($1, $2, $3, $4, $5)', [userId, kind, actorId, challengeId, gameId])

  const actions: Record<string, (req: Request, body: Record<string, unknown>) => Promise<unknown>> = {
    async state(req, body) {
      const { game, you } = await memberGame(deps.query, req, body)
      return { state: view(game, you) }
    },
    move: (req, body) => play(req, body, (g, you) => moveChanges(g, you, body, headersOf(g), now())),
    resign: (req, body) => play(req, body, (g, you) => resignChanges(g, you, headersOf(g), now())),
    'offer-draw': (req, body) => play(req, body, (g, you) => drawChanges('offer', g, you, headersOf(g), now())),
    'accept-draw': (req, body) => play(req, body, (g, you) => drawChanges('accept', g, you, headersOf(g), now())),
    'decline-draw': (req, body) => play(req, body, (g, you) => drawChanges('decline', g, you, headersOf(g), now())),
    abort: (req, body) =>
      play(req, body, (g) => {
        if (g.move_count >= 2) throw new PlayError(409, 'Too late to abort: both players have moved. Resign instead.')
        return abortChanges(now())
      }),

    /** Looking for a game. Clients call this every few seconds while they wait; it pairs them when it can. */
    async seek(req, body) {
      const userId = await player(req)
      const tc = timeControlOf(body)
      if (typeof body.rated !== 'boolean') throw new HttpError(400, 'Choose rated or casual.')
      const rated = body.rated
      return deps.transaction(async (q) => {
        await q('select pg_advisory_xact_lock($1)', [MATCH_LOCK])
        const t = now()
        await q(`delete from match_queue where seen_at < $1::timestamptz - interval '1 minute'`, [iso(t)])
        const open = await openGameOf(q, userId)
        if (open) {
          await q('delete from match_queue where user_id = $1', [userId])
          return { gameId: open }
        }
        const [me] = await q('select rating from profiles where id = $1', [userId])
        if (!me) throw new HttpError(404, 'Your profile is missing. Log out and in again.')
        const [queued] = await q('select * from match_queue where user_id = $1', [userId])
        const same = queued && queued.initial_ms === tc.initialMs && queued.increment_ms === tc.incrementMs && queued.rated === rated
        const joinedAt = same ? new Date(queued.joined_at as string).getTime() : t

        // Same time control and type, still waiting, not blocked, not in a game, and close in rating:
        // within 200 at first, widening by 20 a second while either waits.
        const [match] = await q(
          `select q.user_id from match_queue q
           where q.user_id <> $1 and q.initial_ms = $2 and q.increment_ms = $3 and q.rated = $4
             and q.seen_at > $5::timestamptz - interval '10 seconds'
             and not public.blocked_between($1, q.user_id)
             and not exists (select 1 from games g where g.status in ('ready', 'active') and q.user_id in (g.white_id, g.black_id))
             and abs(q.rating - $6) <= 200 + 20 * extract(epoch from $5::timestamptz - least(q.joined_at, $7::timestamptz))
           order by q.joined_at limit 1`,
          [userId, tc.initialMs, tc.incrementMs, rated, iso(t), me.rating, iso(joinedAt)],
        )
        if (match) {
          const opponent = String(match.user_id)
          await q('delete from match_queue where user_id in ($1, $2)', [userId, opponent])
          const [w, b] = coin() ? [userId, opponent] : [opponent, userId]
          return { gameId: await createGame(q, w, b, tc, rated) }
        }
        await q(
          `insert into match_queue (user_id, initial_ms, increment_ms, rated, rating, joined_at, seen_at)
           values ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz)
           on conflict (user_id) do update set initial_ms = excluded.initial_ms, increment_ms = excluded.increment_ms,
             rated = excluded.rated, rating = excluded.rating, joined_at = excluded.joined_at, seen_at = excluded.seen_at`,
          [userId, tc.initialMs, tc.incrementMs, rated, me.rating, iso(joinedAt), iso(t)],
        )
        return { waiting: true, waitingSince: joinedAt }
      })
    },

    async unseek(req) {
      await deps.query('delete from match_queue where user_id = $1', [await player(req)])
      return {}
    },

    async challenge(req, body) {
      const userId = await player(req)
      const to = idOf(body, 'to', 'player')
      const tc = timeControlOf(body)
      if (typeof body.rated !== 'boolean') throw new HttpError(400, 'Choose rated or casual.')
      const color = body.color
      if (color !== 'w' && color !== 'b' && color !== 'random') throw new HttpError(400, 'Choose White, Black or Random.')
      return deps.transaction(async (q) => {
        const t = now()
        // Housekeeping: old challenges and notifications.
        await q(`update challenges set status = 'expired' where status = 'pending' and expires_at <= $1::timestamptz`, [iso(t)])
        await q(`delete from notifications where created_at < $1::timestamptz - interval '30 days'`, [iso(t)])
        const [friends] = await q(
          `select 1 from friendships where status = 'accepted'
             and ((requester_id = $1 and addressee_id = $2) or (requester_id = $2 and addressee_id = $1))`,
          [userId, to],
        )
        if (!friends) throw new HttpError(403, 'You can only challenge your friends.')
        const [{ n }] = await q(`select count(*)::int as n from challenges where from_id = $1 and created_at > $2::timestamptz - interval '1 hour'`, [userId, iso(t)])
        if (Number(n) >= 30) throw new HttpError(429, 'Too many challenges. Wait a while and try again.')
        const [waiting] = await q(`select 1 from challenges where from_id = $1 and to_id = $2 and status = 'pending'`, [userId, to])
        if (waiting) throw new HttpError(409, 'You already have a challenge waiting for this player.')
        const [row] = await q(
          `insert into challenges (from_id, to_id, initial_ms, increment_ms, rated, color, expires_at)
           values ($1, $2, $3, $4, $5, $6, $7::timestamptz) returning id`,
          [userId, to, tc.initialMs, tc.incrementMs, body.rated, color, iso(t + CHALLENGE_MINUTES * MIN)],
        )
        await notify(q, to, 'challenge', userId, String(row.id))
        return { challengeId: row.id }
      })
    },

    async 'accept-challenge'(req, body) {
      const userId = await player(req)
      const id = idOf(body, 'challengeId', 'challenge')
      return deps.transaction(async (q) => {
        await q('select pg_advisory_xact_lock($1)', [MATCH_LOCK])
        const t = now()
        const [c] = await q('select * from challenges where id = $1 and to_id = $2', [id, userId])
        if (!c) throw new HttpError(404, 'That challenge is no longer there.')
        if (c.status !== 'pending' || new Date(c.expires_at as string).getTime() <= t) {
          await q(`update challenges set status = 'expired' where id = $1 and status = 'pending'`, [id])
          throw new HttpError(409, 'That challenge has expired or was cancelled.')
        }
        const from = String(c.from_id)
        const [blocked] = await q('select public.blocked_between($1, $2) as b', [userId, from])
        if (blocked.b) throw new HttpError(409, 'That challenge has expired or was cancelled.')
        if (await openGameOf(q, userId)) throw new HttpError(409, 'Finish your current game first.')
        if (await openGameOf(q, from)) throw new HttpError(409, 'Your friend is in another game right now. Try again later.')

        const challengerWhite = c.color === 'w' || (c.color === 'random' && coin())
        const [w, b] = challengerWhite ? [from, userId] : [userId, from]
        const gameId = await createGame(q, w, b, { initialMs: Number(c.initial_ms), incrementMs: Number(c.increment_ms) }, Boolean(c.rated))
        await q(`update challenges set status = 'accepted', game_id = $2 where id = $1`, [id, gameId])
        await q('update notifications set read_at = $2::timestamptz where challenge_id = $1 and user_id = $3', [id, iso(t), userId])
        await notify(q, from, 'challenge_accepted', userId, id, gameId)
        return { gameId }
      })
    },

    async 'decline-challenge'(req, body) {
      const userId = await player(req)
      const id = idOf(body, 'challengeId', 'challenge')
      return deps.transaction(async (q) => {
        const [c] = await q(`update challenges set status = 'declined' where id = $1 and to_id = $2 and status = 'pending' returning from_id`, [id, userId])
        if (!c) throw new HttpError(404, 'That challenge is no longer there.')
        await q('update notifications set read_at = $2::timestamptz where challenge_id = $1 and user_id = $3', [id, iso(now()), userId])
        await notify(q, String(c.from_id), 'challenge_declined', userId, id)
        return {}
      })
    },

    async 'cancel-challenge'(req, body) {
      const userId = await player(req)
      const id = idOf(body, 'challengeId', 'challenge')
      return deps.transaction(async (q) => {
        const [c] = await q(`update challenges set status = 'cancelled' where id = $1 and from_id = $2 and status = 'pending' returning id`, [id, userId])
        if (!c) throw new HttpError(404, 'That challenge is no longer there.')
        await q(`delete from notifications where challenge_id = $1 and kind = 'challenge'`, [id])
        return {}
      })
    },
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return json(405, { error: 'Use POST.' })
    let body: Record<string, unknown>
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      return json(400, { error: 'Invalid request.' })
    }
    const name = String(body?.action)
    if (!Object.hasOwn(actions, name)) return json(400, { error: 'Unknown action.' })
    try {
      return json(200, await actions[name](req, body))
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, state: e.state })
      console.error(e)
      return json(500, { error: 'Something went wrong on the server. Try again.' })
    }
  }
}
