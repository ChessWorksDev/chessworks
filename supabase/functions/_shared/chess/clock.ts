import type { Color } from 'chess.js'
import type { TimeControl } from './timeControls.ts'

/**
 * Chess clock as plain data. `since` is the timestamp the running side's turn began.
 * Local games feed it performance.now(); online games will feed it server timestamps.
 */
export type ClockState = {
  w: number
  b: number
  incrementMs: number
  running: Color | null
  since: number
}

export const createClock = (tc: TimeControl): ClockState => ({
  w: tc.initialMs,
  b: tc.initialMs,
  incrementMs: tc.incrementMs,
  running: null,
  since: 0,
})

/** Time left for a color at `now`, never below zero. */
export function remaining(c: ClockState, color: Color, now: number) {
  const left = c.running === color ? c[color] - (now - c.since) : c[color]
  return Math.max(0, left)
}

/**
 * Called after `mover` completes a move. The first move of the game starts the
 * opponent's clock without charging or crediting the mover (clocks start after White's first move).
 * Callers must check remaining() > 0 before accepting the move.
 */
export function press(c: ClockState, mover: Color, now: number, firstMove: boolean): ClockState {
  const next = mover === 'w' ? 'b' : 'w'
  if (firstMove) return { ...c, running: next, since: now }
  const left = remaining(c, mover, now)
  return { ...c, [mover]: left + c.incrementMs, running: next, since: now }
}

/** Freezes both clocks (game over). */
export function stop(c: ClockState, now: number): ClockState {
  if (!c.running) return c
  return { ...c, [c.running]: remaining(c, c.running, now), running: null }
}

/** "4:59", or "0:09.4" under ten seconds. */
export function formatClock(ms: number) {
  if (ms < 10_000) return `0:0${(Math.floor(ms / 100) / 10).toFixed(1)}`
  const total = Math.ceil(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
