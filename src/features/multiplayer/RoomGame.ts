import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { RoomView } from '../../../supabase/functions/_shared/guestRooms.ts'
import { playSound } from '../../services/sound'
import { callRooms, RoomsError, type RoomsCall } from '../../services/multiplayer/guestRooms'
import { press, remaining, type ClockState } from '../chess/clock'
import { capturedBy, material } from '../chess/rules'
import type { GameSnapshot } from '../chess/LocalGame'

export type RoomSnapshot = GameSnapshot & { status: RoomView['status']; error: string | null }

let nextId = 1

/**
 * A friend-room game as seen from one player's device. The server is the authority:
 * our own moves show at once, then the server's answer replaces them (and undoes them if refused).
 * Same surface as LocalGame, so GameView drives both.
 */
export class RoomGame {
  readonly id = nextId++
  readonly you: Color
  readonly roomId: string
  readonly players: Record<Color, string>
  readonly timeControl: RoomView['timeControl']
  private state: RoomView
  private snap: RoomSnapshot
  private pending = false
  private listeners = new Set<() => void>()
  private flagTimer: ReturnType<typeof setTimeout> | undefined
  private call: RoomsCall
  private now: () => number

  constructor(state: RoomView, call: RoomsCall = callRooms, now: () => number = () => performance.now()) {
    this.state = state
    this.you = state.you
    this.roomId = state.roomId
    // "(you)" keeps it clear when both guests picked the same name.
    const names = { w: state.players.w ?? 'White', b: state.players.b ?? 'Black' }
    this.players = { ...names, [state.you]: `${names[state.you]} (you)` }
    this.timeControl = state.timeControl
    this.call = call
    this.now = now
    this.snap = this.build(state, null)
    this.scheduleFlag()
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snap

  /** Takes a state from the server (reply, broadcast or poll). Older versions are ignored. */
  apply(state: RoomView, error: string | null = null) {
    const newer = state.version > this.state.version
    if (!newer && !(state.version === this.state.version && (this.pending || error))) return
    const before = this.state
    this.state = state
    this.pending = false
    this.snap = this.build(state, error)
    if (state.outcome && !before.outcome) playSound('end')
    else if (state.moveCount > before.moveCount && this.snap.turn === this.you) this.playMoveSound()
    this.publish()
  }

  move(m: { from: Square; to: Square; promotion?: PieceSymbol }): boolean {
    const s = this.state
    if (this.pending || s.outcome || (s.status !== 'ready' && s.status !== 'active')) return false
    const chess = this.chess(s)
    if (chess.turn() !== this.you) return false
    try {
      chess.move(m)
    } catch {
      return false
    }
    // Show the move now; the server's reply confirms or reverts it.
    const t = this.now()
    const clock = press(this.snap.clock, this.you, t, s.moveCount === 0)
    this.pending = true
    this.snap = { ...this.fromChess(chess), clock, outcome: null, drawOffer: null, drawDeclinedBy: null, status: 'active', error: null }
    this.playMoveSound(chess)
    this.publish()
    this.send('move', { ply: s.moveCount, move: m })
    return true
  }

  resign() {
    this.send('resign')
  }
  offerDraw() {
    this.send('offer-draw')
  }
  acceptDraw() {
    this.send('accept-draw')
  }
  declineDraw() {
    this.send('decline-draw')
  }

  pgn() {
    return this.state.pgn
  }

  dispose() {
    clearTimeout(this.flagTimer)
  }

  /** Asks the server for the latest state (it also settles flagged clocks). */
  refresh() {
    this.send('state')
  }

  private send(action: string, body: Record<string, unknown> = {}) {
    this.call(action, { roomId: this.roomId, ...body }).then(
      (r) => this.apply(r.state),
      (e: unknown) => {
        const err = e instanceof RoomsError ? e : new RoomsError('Something went wrong.', 0)
        if (err.state) this.apply(err.state, err.message)
        else {
          // Unreachable server: keep the last confirmed state and say so. Polling will recover.
          this.pending = false
          this.snap = { ...this.build(this.state, err.message) }
          this.publish()
        }
      },
    )
  }

  private chess(s: RoomView) {
    const chess = new Chess()
    if (s.pgn) chess.loadPgn(s.pgn)
    return chess
  }

  private fromChess(chess: Chess) {
    const history = chess.history({ verbose: true })
    const last = history.at(-1)
    return {
      fen: chess.fen(),
      turn: chess.turn(),
      history,
      lastMove: last ? { from: last.from, to: last.to } : null,
      captured: capturedBy(history),
      material: material(chess),
    }
  }

  private build(s: RoomView, error: string | null): RoomSnapshot {
    const chess = this.chess(s)
    const running = s.status === 'active' && !s.outcome && s.clock.turnStartedAt !== null ? chess.turn() : null
    // Server clock values are at turnStartedAt; map that instant onto this device's clock.
    const since = running ? this.now() - (s.serverNow - s.clock.turnStartedAt!) : 0
    const clock: ClockState = { w: s.clock.w, b: s.clock.b, incrementMs: s.timeControl.incrementMs, running, since }
    return {
      ...this.fromChess(chess),
      clock,
      outcome: s.outcome,
      drawOffer: s.drawOffer,
      drawDeclinedBy: s.drawDeclinedBy,
      status: s.status,
      error,
    }
  }

  private playMoveSound(chess = this.chess(this.state)) {
    const last = chess.history({ verbose: true }).at(-1)
    playSound(chess.inCheck() ? 'check' : last?.captured ? 'capture' : 'move')
  }

  private publish() {
    this.scheduleFlag()
    this.listeners.forEach((l) => l())
  }

  /** When a clock should have run out, ask the server: it decides the timeout. */
  private scheduleFlag() {
    clearTimeout(this.flagTimer)
    const { clock, outcome } = this.snap
    if (outcome || !clock.running || this.pending) return
    const left = remaining(clock, clock.running, this.now())
    this.flagTimer = setTimeout(() => this.refresh(), left + 250)
  }
}
