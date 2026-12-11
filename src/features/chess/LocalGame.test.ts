import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocalGame } from './LocalGame'

const players = { w: 'Ana', b: 'Ben' }
let t = 0
const clockNow = () => t

function game(initialMin = 5, inc = 0) {
  t = 0
  return new LocalGame({ initialMs: initialMin * 60_000, incrementMs: inc * 1000 }, players, clockNow)
}

afterEach(() => vi.useRealTimers())

describe('LocalGame', () => {
  it('plays legal moves and rejects illegal or out-of-turn ones', () => {
    const g = game()
    expect(g.move('e4')).toBe(true)
    expect(g.move('e4')).toBe(false) // white pawn move on black's turn
    expect(g.move({ from: 'e7', to: 'e4' })).toBe(false)
    expect(g.move({ from: 'e7', to: 'e5' })).toBe(true)
    expect(g.getSnapshot().history.map((m) => m.san)).toEqual(['e4', 'e5'])
    expect(g.getSnapshot().lastMove).toEqual({ from: 'e7', to: 'e5' })
  })

  it('ends on checkmate with a complete PGN', () => {
    const g = game()
    for (const m of ['f3', 'e5', 'g4', 'Qh4#']) g.move(m)
    const s = g.getSnapshot()
    expect(s.outcome).toEqual({ result: '0-1', reason: 'checkmate' })
    expect(s.clock.running).toBeNull()
    expect(g.move('a3')).toBe(false)
    const pgn = g.pgn()
    expect(pgn).toContain('[White "Ana"]')
    expect(pgn).toContain('[Result "0-1"]')
    expect(pgn).toContain('[TimeControl "300+0"]')
    expect(pgn.trim().endsWith('0-1')).toBe(true)
  })

  it('applies increments and flags on timeout', () => {
    const g = game(1, 2)
    g.move('e4') // clock starts for black
    t = 5000
    g.move('e5') // black used 5s, +2s
    expect(g.getSnapshot().clock.b).toBe(57_000)
    t = 5000 + 61_000 // white's 60s runs out
    expect(g.move('Nf3')).toBe(false)
    expect(g.getSnapshot().outcome).toEqual({ result: '0-1', reason: 'timeout' })
  })

  it('flags by timer without anyone moving', () => {
    vi.useFakeTimers()
    const g = game(1)
    g.move('e4')
    t = 60_001
    vi.advanceTimersByTime(60_100)
    expect(g.getSnapshot().outcome).toEqual({ result: '1-0', reason: 'timeout' })
    g.dispose()
  })

  it('handles resignation and draw offers', () => {
    const g = game()
    g.move('e4')
    g.offerDraw('b')
    expect(g.getSnapshot().drawOffer).toBe('b')
    g.declineDraw()
    expect(g.getSnapshot().drawOffer).toBeNull()
    expect(g.getSnapshot().drawDeclinedBy).toBe('w')
    g.move('e5')
    expect(g.getSnapshot().drawDeclinedBy).toBeNull()
    g.offerDraw('b')
    g.acceptDraw()
    expect(g.getSnapshot().outcome).toEqual({ result: '1/2-1/2', reason: 'agreement' })

    const h = game()
    h.resign('w')
    expect(h.getSnapshot().outcome).toEqual({ result: '0-1', reason: 'resignation' })
    h.offerDraw('w')
    expect(h.getSnapshot().drawOffer).toBeNull()
  })

  it('a move withdraws a pending draw offer', () => {
    const g = game()
    g.offerDraw('w')
    g.move('e4')
    expect(g.getSnapshot().drawOffer).toBeNull()
  })

  it('notifies subscribers with a new snapshot', () => {
    const g = game()
    const before = g.getSnapshot()
    const listener = vi.fn()
    g.subscribe(listener)
    g.move('d4')
    expect(listener).toHaveBeenCalledOnce()
    expect(g.getSnapshot()).not.toBe(before)
  })

  it('tracks promotion, captures and material', () => {
    const g = game()
    for (const m of ['e4', 'd5', 'exd5', 'c6', 'dxc6', 'Nf6', 'cxb7', 'Nbd7']) g.move(m)
    expect(g.move({ from: 'b7', to: 'a8', promotion: 'q' })).toBe(true)
    const s = g.getSnapshot()
    expect(s.history.at(-1)?.san).toBe('bxa8=Q')
    expect(s.captured.w).toEqual(['r', 'p', 'p', 'p'])
    expect(s.material.w - s.material.b).toBe(16) // +9 queen -1 pawn vs -3 pawns -5 rook
  })
})
