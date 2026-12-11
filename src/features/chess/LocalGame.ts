import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { playSound } from '../../services/sound'
import { createClock, press, remaining, stop, type ClockState } from './clock'
import { boardOutcome, capturedBy, material, other, resignationOutcome, timeoutOutcome, type GameOutcome } from './rules'
import { pgnTag, type TimeControl } from './timeControls'

export type GameSnapshot = {
  fen: string
  turn: Color
  history: Move[]
  lastMove: { from: Square; to: Square } | null
  outcome: GameOutcome | null
  clock: ClockState
  drawOffer: Color | null
  /** Side that just declined a draw offer; cleared by the next move. */
  drawDeclinedBy: Color | null
  captured: Record<Color, PieceSymbol[]>
  material: Record<Color, number>
}

/**
 * A game played entirely in this browser (pass-and-play now, bots next).
 * chess.js validates every move; the clock uses this device's monotonic time.
 * Online games will use the server as the authority instead.
 */
let nextId = 1

export class LocalGame {
  /** Unique per game in this tab; use as a React key so a rematch resets the view. */
  readonly id = nextId++
  readonly timeControl: TimeControl
  readonly players: Record<Color, string>
  private chess = new Chess()
  private snap: GameSnapshot
  private listeners = new Set<() => void>()
  private flagTimer: ReturnType<typeof setTimeout> | undefined
  private now: () => number

  constructor(timeControl: TimeControl, players: Record<Color, string>, now: () => number = () => performance.now()) {
    this.timeControl = timeControl
    this.players = players
    this.now = now
    const date = new Date()
    this.chess.setHeader('Event', 'ChessWorks casual game')
    this.chess.setHeader('Site', 'ChessWorks')
    this.chess.setHeader('Date', `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`)
    this.chess.setHeader('White', players.w)
    this.chess.setHeader('Black', players.b)
    this.chess.setHeader('TimeControl', pgnTag(timeControl))
    this.snap = this.snapshot(createClock(timeControl), null, null)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snap

  /** Plays a move for the side to move. Returns false if it is illegal or the game is over. */
  move(m: { from: Square; to: Square; promotion?: PieceSymbol } | string): boolean {
    const { outcome, clock } = this.snap
    if (outcome) return false
    const now = this.now()
    const mover = this.chess.turn()
    if (clock.running === mover && remaining(clock, mover, now) <= 0) {
      this.finish(timeoutOutcome(this.chess, mover), clock, now)
      return false
    }
    let played: Move
    try {
      played = this.chess.move(m)
    } catch {
      return false // chess.js throws on illegal moves
    }
    const nextClock = press(clock, mover, now, this.chess.history().length === 1)
    const end = boardOutcome(this.chess)
    if (end) {
      this.finish(end, nextClock, now)
    } else {
      playSound(this.chess.inCheck() ? 'check' : played.captured ? 'capture' : 'move')
      this.publish(nextClock, null, null)
    }
    return true
  }

  resign(color: Color) {
    if (!this.snap.outcome) this.finish(resignationOutcome(color), this.snap.clock, this.now())
  }

  offerDraw(color: Color) {
    if (!this.snap.outcome && !this.snap.drawOffer) this.publish(this.snap.clock, null, color)
  }

  acceptDraw() {
    if (this.snap.drawOffer && !this.snap.outcome)
      this.finish({ result: '1/2-1/2', reason: 'agreement' }, this.snap.clock, this.now())
  }

  declineDraw() {
    const offer = this.snap.drawOffer
    if (offer && !this.snap.outcome) this.publish(this.snap.clock, null, null, other(offer))
  }

  /** Ends the game if the running clock has hit zero. Called by the flag timer. */
  checkFlag() {
    const { clock, outcome } = this.snap
    if (outcome || !clock.running) return
    const now = this.now()
    if (remaining(clock, clock.running, now) <= 0) this.finish(timeoutOutcome(this.chess, clock.running), clock, now)
    else this.scheduleFlag()
  }

  pgn() {
    return this.chess.pgn()
  }

  /** Stops the flag timer when the game is left. Subscribers unsubscribe themselves. */
  dispose() {
    clearTimeout(this.flagTimer)
  }

  private finish(outcome: GameOutcome, clock: ClockState, now: number) {
    this.chess.setHeader('Result', outcome.result)
    this.chess.setHeader('Termination', outcome.reason)
    playSound('end')
    this.publish(stop(clock, now), outcome, null)
  }

  private publish(clock: ClockState, outcome: GameOutcome | null, drawOffer: Color | null, drawDeclinedBy: Color | null = null) {
    this.snap = this.snapshot(clock, outcome, drawOffer, drawDeclinedBy)
    this.scheduleFlag()
    this.listeners.forEach((l) => l())
  }

  private scheduleFlag() {
    clearTimeout(this.flagTimer)
    const { clock, outcome } = this.snap
    if (outcome || !clock.running) return
    this.flagTimer = setTimeout(() => this.checkFlag(), remaining(clock, clock.running, this.now()) + 10)
  }

  private snapshot(clock: ClockState, outcome: GameOutcome | null, drawOffer: Color | null, drawDeclinedBy: Color | null = null): GameSnapshot {
    const history = this.chess.history({ verbose: true })
    const last = history.at(-1)
    return {
      fen: this.chess.fen(),
      turn: this.chess.turn(),
      history,
      lastMove: last ? { from: last.from, to: last.to } : null,
      outcome,
      clock,
      drawOffer,
      drawDeclinedBy,
      captured: capturedBy(history),
      material: material(this.chess),
    }
  }
}
