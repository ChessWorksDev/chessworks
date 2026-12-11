import { Chess, type Color } from 'chess.js'
import { other } from '../_shared/chess/rules.ts'
import { customTimeControl } from '../_shared/chess/timeControls.ts'
import { validateGuestName } from '../_shared/guestName.ts'
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  FIRST_MOVE_MINUTES,
  WAITING_MINUTES,
  isValidCode,
  normalizeCode,
  roomTopic,
  type RoomState,
  type RoomView,
} from '../_shared/guestRooms.ts'
import { drawChanges, moveChanges, PlayError, resignChanges, timeoutChanges, type Changes, type PlayRow } from '../_shared/play.ts'

/**
 * The guest-rooms API: one POST endpoint, `{ action, ...fields }`.
 * Runtime-neutral (Web Request/Response), so the same code runs as a Supabase Edge Function (index.ts),
 * in tests and in the local dev server (scripts/guestRoomsDev.ts).
 * Guests prove who they are with a random token in the `x-guest-token` header; only its hash is stored.
 */

export type Row = Record<string, unknown>
export type Deps = {
  /** Runs SQL with $1-style parameters and returns the rows. */
  query: (sql: string, params?: unknown[]) => Promise<Row[]>
  /** Pushes new room state to both players (Supabase Realtime). Failures are logged, not fatal: clients also poll. */
  broadcast: (topic: string, payload: RoomState) => Promise<void>
  /** Salt for hashing IP addresses in rate-limit buckets. */
  salt: string
  now?: () => number
  allowedOrigin?: string
}

type Room = PlayRow & {
  id: string
  host_session_id: string
  opponent_session_id: string | null
  host_name: string
  opponent_name: string | null
  host_color: Color
  status: RoomState['status']
  version: number
  expires_at: Date
}

class HttpError extends Error {
  status: number
  state?: RoomView
  constructor(status: number, message: string, state?: RoomView) {
    super(message)
    this.status = status
    this.state = state
  }
}

const SESSION_DAYS = 7
const RETENTION = "interval '1 day'"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MIN = 60_000

// [bucket prefix, max hits, window seconds]. Schools share one IP, so per-IP limits are generous
// and per-session limits do the fine-grained work.
const LIMITS = {
  sessionPerIp: ['session-ip', 300, 3600],
  createPerSession: ['create', 20, 3600],
  createPerIp: ['create-ip', 600, 3600],
  joinPerSession: ['join', 30, 600],
  joinPerIp: ['join-ip', 600, 600],
} as const

const iso = (ms: number) => new Date(ms).toISOString()

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Uniform random code: rejection sampling avoids modulo bias. */
function randomCode() {
  let code = ''
  while (code.length < CODE_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < 248 && code.length < CODE_LENGTH) code += CODE_ALPHABET[b % 31]
    }
  }
  return code
}

const colorOf = (room: Room, sessionId: string): Color | null =>
  room.host_session_id === sessionId ? room.host_color : room.opponent_session_id === sessionId ? other(room.host_color) : null

function stateOf(room: Room, now: number): RoomState {
  const host = room.host_name
  const guest = room.opponent_name
  return {
    roomId: room.id,
    status: room.status,
    version: room.version,
    players: room.host_color === 'w' ? { w: host, b: guest } : { w: guest, b: host },
    timeControl: { initialMs: room.initial_ms, incrementMs: room.increment_ms },
    fen: room.current_fen,
    pgn: room.pgn,
    moveCount: room.move_count,
    clock: { w: room.white_clock_ms, b: room.black_clock_ms, turnStartedAt: room.turn_started_at?.getTime() ?? null },
    serverNow: now,
    drawOffer: room.draw_offer,
    drawDeclinedBy: room.draw_declined_by,
    outcome: room.result ? { result: room.result, reason: room.end_reason! } : null,
    expiresAt: room.expires_at.getTime(),
  }
}

/** PGN headers for a room's game. */
function headersOf(room: Room) {
  const names = stateOf(room, 0).players
  return { Event: 'ChessWorks friend game', White: names.w ?? '?', Black: names.b ?? '?' }
}

export function createHandler(deps: Deps) {
  const now = deps.now ?? (() => Date.now())
  const cors = {
    'Access-Control-Allow-Origin': deps.allowedOrigin ?? '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-guest-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  // Tokens issued during a request, returned even when the action then fails (so rate limits stick to the session).
  const issued = new WeakMap<Request, string>()

  const one = async (sql: string, params: unknown[]) => (await deps.query(sql, params))[0] as Room | undefined

  async function limit([prefix, max, seconds]: readonly [string, number, number], id: string) {
    const [row] = await deps.query(
      `insert into rate_limits (bucket, window_start, hits) values ($1, $2::timestamptz, 1)
       on conflict (bucket) do update set
         hits = case when rate_limits.window_start <= $2::timestamptz - make_interval(secs => $3::int) then 1 else rate_limits.hits + 1 end,
         window_start = case when rate_limits.window_start <= $2::timestamptz - make_interval(secs => $3::int) then $2::timestamptz else rate_limits.window_start end
       returning hits`,
      [`${prefix}:${id}`, iso(now()), seconds],
    )
    if (Number(row.hits) > max) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.')
  }

  async function ipHash(req: Request) {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
    return sha256(`${deps.salt}:${ip}`)
  }

  /** The caller's guest session. With `create`, a missing or expired session is replaced by a new one. */
  async function session(req: Request, create: boolean): Promise<{ id: string; token?: string }> {
    const token = req.headers.get('x-guest-token')
    if (token) {
      const [row] = await deps.query('select id from guest_sessions where session_token_hash = $1 and expires_at > $2::timestamptz', [
        await sha256(token),
        iso(now()),
      ])
      if (row) return { id: String(row.id) }
    }
    if (!create) throw new HttpError(401, 'Your guest session has expired. Start a new game.')
    await limit(LIMITS.sessionPerIp, await ipHash(req))
    const fresh = randomToken()
    issued.set(req, fresh)
    const [row] = await deps.query(
      'insert into guest_sessions (session_token_hash, expires_at) values ($1, $2::timestamptz) returning id',
      [await sha256(fresh), iso(now() + SESSION_DAYS * 24 * 60 * MIN)],
    )
    return { id: String(row.id), token: fresh }
  }

  /** Applies changes if nobody else changed the room first, then broadcasts. */
  async function save(room: Room, changes: Record<string, unknown>, you: Color | null): Promise<Room> {
    const keys = Object.keys(changes)
    const set = keys.map((k, i) => `${k} = $${i + 3}`).join(', ')
    const saved = await one(
      `update guest_rooms set ${set}, version = version + 1, updated_at = $${keys.length + 3}::timestamptz
       where id = $1 and version = $2 returning *`,
      [room.id, room.version, ...keys.map((k) => changes[k]), iso(now())],
    )
    if (!saved) {
      const fresh = await one('select * from guest_rooms where id = $1', [room.id])
      throw new HttpError(409, 'The game changed at the same moment. Try again.', fresh && you ? view(fresh, you) : undefined)
    }
    const state = stateOf(saved, now())
    await deps.broadcast(roomTopic(saved.id), state).catch((e) => console.error('broadcast failed', e))
    return saved
  }

  const view = (room: Room, you: Color): RoomView => ({ ...stateOf(room, now()), you })

  /** Settles anything time has decided: expired rooms and flagged clocks. */
  async function settle(room: Room, you: Color | null): Promise<Room> {
    const t = now()
    if ((room.status === 'waiting' || room.status === 'ready') && room.expires_at.getTime() <= t) {
      return save(room, { status: 'expired', expires_at: iso(t) }, you)
    }
    const flagged = timeoutChanges(room, headersOf(room), t)
    return flagged ? save(room, flagged, you) : room
  }

  async function memberRoom(req: Request, body: Record<string, unknown>) {
    const roomId = String(body.roomId ?? '')
    if (!UUID.test(roomId)) throw new HttpError(400, 'Missing or invalid room.')
    const me = await session(req, false)
    const room = await one('select * from guest_rooms where id = $1', [roomId])
    if (!room) throw new HttpError(404, 'This room no longer exists.')
    const you = colorOf(room, me.id)
    if (!you) throw new HttpError(403, 'You are not a player in this room.')
    return { room: await settle(room, you), you }
  }

  function requireName(raw: unknown) {
    const name = typeof raw === 'string' ? raw.trim() : ''
    const error = validateGuestName(name)
    if (error) throw new HttpError(400, `Name: ${error}`)
    return name
  }

  const inPlay = (room: Room, you: Color) => {
    if (room.status === 'waiting') throw new HttpError(409, 'Your friend has not joined yet.', view(room, you))
    if (room.status !== 'ready' && room.status !== 'active') throw new HttpError(409, 'This game is over.', view(room, you))
  }

  /** A game action by a player: the shared rules decide the changes, which are saved if nobody changed the room first. */
  async function play(req: Request, body: Record<string, unknown>, decide: (room: Room, you: Color) => Changes) {
    const { room, you } = await memberRoom(req, body)
    inPlay(room, you)
    let changes: Changes
    try {
      changes = decide(room, you)
    } catch (e) {
      throw e instanceof PlayError ? new HttpError(e.status, e.message, view(room, you)) : e
    }
    return { state: view(await save(room, changes, you), you) }
  }

  const actions: Record<string, (req: Request, body: Record<string, unknown>) => Promise<unknown>> = {
    async create(req, body) {
      const tc = customTimeControl(Number(body.initialMs) / MIN, Number(body.incrementMs) / 1000)
      if (typeof tc === 'string') throw new HttpError(400, tc)
      const name = requireName(body.name)
      const choice = body.color
      if (choice !== 'w' && choice !== 'b' && choice !== 'random') throw new HttpError(400, 'Choose White, Black or Random.')
      const me = await session(req, true)
      await limit(LIMITS.createPerSession, me.id)
      await limit(LIMITS.createPerIp, await ipHash(req))

      const t = now()
      // Housekeeping: the retention policy, applied whenever rooms are created.
      await deps.query(`delete from guest_rooms where expires_at < $1::timestamptz - ${RETENTION}`, [iso(t)])
      await deps.query('delete from guest_sessions where expires_at < $1::timestamptz', [iso(t)])
      await deps.query(`delete from rate_limits where window_start < $1::timestamptz - ${RETENTION}`, [iso(t)])

      const hostColor: Color = choice === 'random' ? (crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'w' : 'b') : choice
      for (let attempt = 0; attempt < 3; attempt++) {
        const code = randomCode()
        const room = await one(
          `insert into guest_rooms (room_code_hash, host_session_id, host_name, host_color, initial_ms, increment_ms,
             current_fen, white_clock_ms, black_clock_ms, expires_at)
           values ($1, $2, $3, $4, $5::int, $6::int, $7, $5::int, $5::int, $8::timestamptz)
           on conflict (room_code_hash) do nothing returning *`,
          [await sha256(code), me.id, name, hostColor, tc.initialMs, tc.incrementMs, new Chess().fen(), iso(t + WAITING_MINUTES * MIN)],
        )
        if (room) return { code, state: view(room, hostColor) }
      }
      throw new HttpError(500, 'Could not create a room. Try again.')
    },

    async join(req, body) {
      const me = await session(req, true)
      await limit(LIMITS.joinPerSession, me.id)
      await limit(LIMITS.joinPerIp, await ipHash(req))
      const code = normalizeCode(String(body.code ?? ''))
      if (!isValidCode(code)) throw new HttpError(400, 'Room codes are 8 letters and numbers, like ABCD-EFGH.')
      const name = requireName(body.name)
      const hash = await sha256(code)
      const t = now()

      // Atomic claim: only one joiner can turn a waiting room into a ready one.
      const joined = await one(
        `update guest_rooms set opponent_session_id = $2, opponent_name = $3, status = 'ready',
           expires_at = $5::timestamptz, version = version + 1, updated_at = $4::timestamptz
         where room_code_hash = $1 and status = 'waiting' and opponent_session_id is null
           and expires_at > $4::timestamptz and host_session_id <> $2
         returning *`,
        [hash, me.id, name, iso(t), iso(t + FIRST_MOVE_MINUTES * MIN)],
      )
      if (joined) {
        const you = other(joined.host_color)
        await deps.broadcast(roomTopic(joined.id), stateOf(joined, t)).catch((e) => console.error('broadcast failed', e))
        return { state: view(joined, you) }
      }

      const room = await one('select * from guest_rooms where room_code_hash = $1', [hash])
      if (!room) throw new HttpError(404, 'No room matches that code. Check it and try again.')
      if (room.opponent_session_id === me.id) return { state: view(await settle(room, other(room.host_color)), other(room.host_color)) }
      if (room.host_session_id === me.id) throw new HttpError(409, "That's your own room. Send the code to a friend.")
      const settled = await settle(room, null)
      if (settled.status === 'expired' || (settled.status === 'waiting' && settled.expires_at.getTime() <= t))
        throw new HttpError(410, 'This room has expired. Ask your friend for a new code.')
      throw new HttpError(409, 'This room already has two players.')
    },

    async state(req, body) {
      const { room, you } = await memberRoom(req, body)
      return { state: view(room, you) }
    },

    move: (req, body) => play(req, body, (room, you) => moveChanges(room, you, body, headersOf(room), now())),
    resign: (req, body) => play(req, body, (room, you) => resignChanges(room, you, headersOf(room), now())),
    'offer-draw': (req, body) => play(req, body, (room, you) => drawChanges('offer', room, you, headersOf(room), now())),
    'accept-draw': (req, body) => play(req, body, (room, you) => drawChanges('accept', room, you, headersOf(room), now())),
    'decline-draw': (req, body) => play(req, body, (room, you) => drawChanges('decline', room, you, headersOf(room), now())),

    async cancel(req, body) {
      const { room, you } = await memberRoom(req, body)
      if (room.status !== 'waiting' || room.host_color !== you || room.opponent_session_id)
        throw new HttpError(409, 'Only a room still waiting for a friend can be cancelled.', view(room, you))
      return { state: view(await save(room, { status: 'expired', expires_at: iso(now()) }, you), you) }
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
    const action = actions[String(body?.action)]
    if (!action || !Object.hasOwn(actions, String(body.action))) return json(400, { error: 'Unknown action.' })
    try {
      return json(200, { ...(await action(req, body)) as object, token: issued.get(req) })
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, state: e.state, token: issued.get(req) })
      console.error(e)
      return json(500, { error: 'Something went wrong on the server. Try again.' })
    }
  }
}
