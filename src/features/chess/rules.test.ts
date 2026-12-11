import { Chess, type Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { boardOutcome, capturedBy, describeOutcome, material, timeoutOutcome } from './rules'

const targets = (fen: string, from: Square) =>
  new Chess(fen)
    .moves({ square: from, verbose: true })
    .map((m) => m.to)
    .sort()

describe('piece movement (chess.js is the authority)', () => {
  it('pawn: single, double push, captures, blocked', () => {
    expect(targets('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2')).toEqual(['e3', 'e4'])
    expect(targets('4k3/8/8/8/8/4p3/4P3/4K3 w - - 0 1', 'e2')).toEqual([])
    expect(targets('4k3/8/8/8/8/3p1p2/4P3/4K3 w - - 0 1', 'e2')).toEqual(['d3', 'e3', 'e4', 'f3'])
    expect(targets('4k3/8/8/8/4P3/8/8/4K3 w - - 0 1', 'e4')).toEqual(['e5'])
  })

  it('knight jumps in an L, over pieces', () => {
    expect(targets('4k3/8/8/8/8/8/PPP5/1N2K3 w - - 0 1', 'b1')).toEqual(['a3', 'c3', 'd2'])
  })

  it('bishop, rook and queen slide until blocked', () => {
    expect(targets('4k3/8/8/8/8/8/8/B3K3 w - - 0 1', 'a1')).toHaveLength(7)
    expect(targets('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1')).toEqual(['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'b1', 'c1', 'd1'])
    expect(targets('k7/8/8/8/3Q4/8/8/7K w - - 0 1', 'd4')).toHaveLength(27)
  })

  it('king moves one square and may not move into check', () => {
    expect(targets('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1')).toEqual(['d1', 'd2', 'e2', 'f1', 'f2'])
    expect(targets('4k3/8/8/8/8/8/3r4/4K3 w - - 0 1', 'e1')).toEqual(['d2', 'f1'])
  })

  it('pinned pieces cannot leave the pin line', () => {
    expect(targets('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1', 'e2')).toEqual([])
  })
})

describe('special moves', () => {
  it('castles both sides, not through check', () => {
    expect(targets('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1')).toEqual(['c1', 'd1', 'd2', 'e2', 'f1', 'f2', 'g1'])
    // Black rook on f8 attacks f1: no kingside castling.
    expect(targets('r3kr2/8/8/8/8/8/8/R3K2R w KQq - 0 1', 'e1')).not.toContain('g1')
    const c = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')
    c.move({ from: 'e1', to: 'g1' })
    expect(c.get('f1')).toEqual({ type: 'r', color: 'w' })
  })

  it('en passant only immediately after the double push', () => {
    const c = new Chess('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1')
    c.move('d5')
    expect(c.moves({ square: 'e5' })).toContain('exd6')
    const ep = c.move({ from: 'e5', to: 'd6' })
    expect(ep.isEnPassant()).toBe(true)
    expect(c.get('d5')).toBeUndefined()
  })

  it('promotes to the chosen piece', () => {
    const c = new Chess('8/4P3/8/8/8/8/k7/4K3 w - - 0 1')
    c.move({ from: 'e7', to: 'e8', promotion: 'n' })
    expect(c.get('e8')).toEqual({ type: 'n', color: 'w' })
  })
})

describe('game outcomes', () => {
  it('checkmate', () => {
    const c = new Chess()
    for (const m of ['f3', 'e5', 'g4', 'Qh4#']) c.move(m)
    expect(boardOutcome(c)).toEqual({ result: '0-1', reason: 'checkmate' })
  })

  it('stalemate', () => {
    expect(boardOutcome(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ result: '1/2-1/2', reason: 'stalemate' })
  })

  it('insufficient material', () => {
    expect(boardOutcome(new Chess('8/8/8/4k3/8/8/8/4KB2 w - - 0 1'))?.reason).toBe('insufficient')
  })

  it('threefold repetition', () => {
    const c = new Chess()
    for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) c.move(m)
    expect(boardOutcome(c)?.reason).toBe('threefold')
  })

  it('fifty-move rule', () => {
    expect(boardOutcome(new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 100 80'))?.reason).toBe('fifty-move')
  })

  it('ongoing game has no outcome', () => {
    expect(boardOutcome(new Chess())).toBeNull()
  })
})

describe('timeouts', () => {
  it('flagging loses when the opponent has mating material', () => {
    expect(timeoutOutcome(new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'b')).toEqual({ result: '1-0', reason: 'timeout' })
  })

  it('is a draw when the opponent has only a king or a single minor piece', () => {
    expect(timeoutOutcome(new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'w').reason).toBe('timeout-insufficient')
    expect(timeoutOutcome(new Chess('4k1n1/8/8/8/8/8/8/R3K3 w - - 0 1'), 'w').result).toBe('1/2-1/2')
    expect(timeoutOutcome(new Chess('4kbn1/8/8/8/8/8/8/R3K3 w - - 0 1'), 'w').result).toBe('0-1')
  })
})

describe('material and captures', () => {
  it('counts material and captured pieces', () => {
    const c = new Chess()
    for (const m of ['e4', 'd5', 'exd5', 'Qxd5']) c.move(m)
    expect(material(c)).toEqual({ w: 38, b: 38 })
    expect(capturedBy(c.history({ verbose: true }))).toEqual({ w: ['p'], b: ['p'] })
  })

  it('describes results', () => {
    expect(describeOutcome({ result: '0-1', reason: 'checkmate' })).toEqual({ title: 'Black wins', detail: 'by checkmate' })
  })
})
