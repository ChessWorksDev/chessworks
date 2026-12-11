import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { bots } from './bots'
import { lineFor, moveEvent, outcomeEvent, personas, swingEvent } from './chatter'

const lastMove = (pgn: string) => {
  const c = new Chess()
  c.loadPgn(pgn)
  return c.history({ verbose: true }).at(-1)!
}

describe('bot chatter', () => {
  it('every named bot has a voice and lines for every event', () => {
    for (const b of bots) {
      const p = personas[b.id]
      expect(p, b.id).toBeDefined()
      for (const lines of Object.values(p.lines)) expect(lines.length).toBeGreaterThan(0)
    }
  })

  it('reacts to captures of pieces and checks, from the right side', () => {
    const capture = lastMove('1. e4 d5 2. exd5 Nf6 3. Nc3 Nxd5 4. Nxd5') // knight takes knight, by White
    expect(moveEvent(capture, 'b', () => 1)).toBe('playerCaptures')
    expect(moveEvent(capture, 'w', () => 1)).toBe('botCaptures')
    const check = lastMove('1. e4 f5 2. Qh5+')
    expect(moveEvent(check, 'b', () => 1)).toBe('playerChecks')
    const quiet = lastMove('1. e4')
    expect(moveEvent(quiet, 'w', () => 1)).toBeNull()
    expect(moveEvent(quiet, 'w', () => 0)).toBe('idle')
  })

  it('reads big engine swings as your blunder or strong move', () => {
    expect(swingEvent(0, 400)).toBe('playerBlunder')
    expect(swingEvent(100, -150)).toBe('playerStrong')
    expect(swingEvent(20, 80)).toBeNull()
  })

  it('knows who won, and does not repeat the last line', () => {
    expect(outcomeEvent({ result: '0-1', reason: 'checkmate' } as never, 'b')).toBe('botWins')
    expect(outcomeEvent({ result: '0-1', reason: 'checkmate' } as never, 'w')).toBe('botLoses')
    const p = personas['evil-pip']
    const first = lineFor(p, 'greet', () => 0)
    expect(lineFor(p, 'greet', () => 0, first)).not.toBe(first)
  })
})
