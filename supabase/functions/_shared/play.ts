import { Chess, type Color } from 'chess.js'
import { press, remaining, stop, type ClockState } from './chess/clock.ts'
import { boardOutcome, other, resignationOutcome, timeoutOutcome, type GameOutcome } from './chess/rules.ts'
import { pgnTag } from './chess/timeControls.ts'

/**
 * Server-side game play, shared by guest friend rooms and account games: both tables have these columns.
 * Each function checks a request against the stored game and returns the column changes to save,
 * or throws PlayError. chess.js decides every move.
 */

export type PlayRow = {
  status: string
  initial_ms: number
  increment_ms: number
  current_fen: string
  pgn: string
  move_count: number
  white_clock_ms: number
  black_clock_ms: number
  turn_started_at: Date | null
  draw_offer: Color | null
  draw_declined_by: Color | null
  result: GameOutcome['result'] | null
  end_reason: GameOutcome['reason'] | null
  created_at: Date
}
export type Changes = Record<string, unknown>
/** PGN headers that differ between kinds of game: Event, White, Black. */
export type Headers = Record<string, string>

export class PlayError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const SQUARE = /^[a-h][1-8]$/
/** An active game with no activity for this long is long past any clock. */
const ACTIVE_HOURS = 24
const iso = (ms: number) => new Date(ms).toISOString()

export function clockOf(row: PlayRow): ClockState {
  const running = row.status === 'active' ? (new Chess(row.current_fen).turn() as Color) : null
  return {
    w: row.white_clock_ms,
    b: row.black_clock_ms,
    incrementMs: row.increment_ms,
    running,
    since: row.turn_started_at ? row.turn_started_at.getTime() : 0,
  }
}

/** The game so far, with PGN headers rebuilt from the row. */
export function gameOf(row: PlayRow, headers: Headers) {
  const chess = new Chess()
  if (row.pgn) chess.loadPgn(row.pgn)
  const d = row.created_at
  chess.setHeader('Site', 'ChessWorks')
  chess.setHeader('Date', `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`)
  for (const [k, v] of Object.entries(headers)) chess.setHeader(k, v)
  chess.setHeader('TimeControl', pgnTag({ initialMs: row.initial_ms, incrementMs: row.increment_ms }))
  return chess
}

function pgnWithResult(chess: Chess, outcome: GameOutcome | null) {
  chess.setHeader('Result', outcome ? outcome.result : '*')
  if (outcome) chess.setHeader('Termination', outcome.reason)
  return chess.pgn()
}

/** Changes that end the game with this outcome. */
export function finish(row: PlayRow, headers: Headers, outcome: GameOutcome, now: number, clock = clockOf(row)): Changes {
  const stopped = stop(clock, now)
  return {
    status: 'completed',
    result: outcome.result,
    end_reason: outcome.reason,
    white_clock_ms: Math.round(stopped.w),
    black_clock_ms: Math.round(stopped.b),
    turn_started_at: null,
    draw_offer: null,
    expires_at: iso(now),
    pgn: pgnWithResult(gameOf(row, headers), outcome),
  }
}

/** The changes for a flagged clock, or null if the side to move still has time. */
export function timeoutChanges(row: PlayRow, headers: Headers, now: number): Changes | null {
  if (row.status !== 'active') return null
  const clock = clockOf(row)
  const mover = clock.running!
  if (remaining(clock, mover, now) > 0) return null
  return finish(row, headers, timeoutOutcome(new Chess(row.current_fen), mover), now, clock)
}

/** Checks and plays a move. `body` is `{ ply, move: { from, to, promotion } }` from the client. */
export function moveChanges(row: PlayRow, you: Color, body: Record<string, unknown>, headers: Headers, now: number): Changes {
  // The ply the client based its move on. A resend or a stale move fails here, so nothing is played twice.
  if (body.ply !== row.move_count) throw new PlayError(409, 'That move is out of date.')
  if (new Chess(row.current_fen).turn() !== you) throw new PlayError(409, "It's not your turn.")

  const m = (body.move ?? {}) as Record<string, unknown>
  const promotion = m.promotion
  if (!SQUARE.test(String(m.from)) || !SQUARE.test(String(m.to)) || (promotion !== undefined && !['q', 'r', 'b', 'n'].includes(String(promotion))))
    throw new PlayError(400, 'Invalid move format.')

  const chess = gameOf(row, headers)
  try {
    chess.move({ from: String(m.from), to: String(m.to), promotion: promotion as string | undefined })
  } catch {
    throw new PlayError(400, 'Illegal move.')
  }

  const clock = press(clockOf(row), you, now, row.move_count === 0)
  const outcome = boardOutcome(chess)
  const base = {
    current_fen: chess.fen(),
    move_count: row.move_count + 1,
    white_clock_ms: Math.round(clock.w),
    black_clock_ms: Math.round(clock.b),
    draw_offer: null,
    draw_declined_by: null,
    pgn: pgnWithResult(chess, outcome),
  }
  if (!outcome) return { ...base, status: 'active', turn_started_at: iso(now), expires_at: iso(now + ACTIVE_HOURS * 3_600_000) }
  // Game over on the board: the PGN above already holds the final move and result.
  return { ...base, status: 'completed', result: outcome.result, end_reason: outcome.reason, turn_started_at: null, expires_at: iso(now) }
}

export const resignChanges = (row: PlayRow, you: Color, headers: Headers, now: number) => finish(row, headers, resignationOutcome(you), now)

export function drawChanges(kind: 'offer' | 'accept' | 'decline', row: PlayRow, you: Color, headers: Headers, now: number): Changes {
  if (kind === 'offer') {
    if (row.draw_offer) throw new PlayError(409, 'A draw offer is already open.')
    return { draw_offer: you, draw_declined_by: null }
  }
  if (row.draw_offer !== other(you)) throw new PlayError(409, `There is no draw offer to ${kind}.`)
  return kind === 'accept' ? finish(row, headers, { result: '1/2-1/2', reason: 'agreement' }, now) : { draw_offer: null, draw_declined_by: you }
}
