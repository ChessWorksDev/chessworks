import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { MATE_SCORE, type SearchResult } from '../../services/stockfish/engine'
import { bots, levels } from './bots'
import { chooseMove, moveFeatures, type MoveFeatures } from './personality'
import type { Personality } from './bots'

/** Engine result with the given candidates (in engine order). First entry is Stockfish's bestmove unless `best` is set. */
const result = (cands: [string, number][], best = cands[0][0]): SearchResult => ({
  bestMove: best,
  lines: cands.map(([move, score], i) => ({ multipv: i + 1, depth: 10, score, mate: null, pv: [move] })),
})

const steady = { blunderChance: 0, tolerance: 60 }
const pick = (fen: string, r: SearchResult, personality: Personality, level = steady) =>
  chooseMove({ fen, result: r, level, personality, rng: () => 0.99 })

describe('move features', () => {
  it('detects checks, forks and castling', () => {
    const fork = moveFeatures('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')
    expect(fork).toMatchObject<Partial<MoveFeatures>>({ check: true, forkTargets: 2 })
    expect(moveFeatures('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'e1g1').castle).toBe(true)
  })

  it('counts pawn weaknesses a capture creates', () => {
    expect(moveFeatures('4k3/8/8/3p4/4P3/8/3P4/4K3 w - - 0 1', 'e4d5').pawnWeaknessDelta).toBe(3)
  })

  it('flags pushing a pawn in front of a castled king', () => {
    expect(moveFeatures('6k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', 'g2g4').shieldPawnPush).toBe(true)
    expect(moveFeatures('6k1/8/8/8/8/8/P4PPP/6K1 w - - 0 1', 'a2a4').shieldPawnPush).toBe(false)
  })
})

describe('personalities change the chosen move', () => {
  const afterD5 = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
  const italian = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
  const forkPos = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1'

  it('balanced always plays Stockfish’s move', () => {
    expect(pick(afterD5, result([['f1e2', 20], ['f1b5', 20]]), 'balanced')).toBe('f1e2')
  })

  it('aggressive prefers the check', () => {
    expect(pick(afterD5, result([['f1e2', 20], ['f1b5', 20]]), 'aggressive')).toBe('f1b5')
  })

  it('defensive castles', () => {
    expect(pick(italian, result([['d2d3', 35], ['h2h3', 30], ['e1g1', 30]]), 'defensive')).toBe('e1g1')
  })

  it('positional develops a piece over a pawn move', () => {
    expect(pick(new Chess().fen(), result([['a2a3', 25], ['g1f3', 20]]), 'positional')).toBe('g1f3')
  })

  it('tactical finds the fork', () => {
    expect(pick(forkPos, result([['b5d4', 20], ['b5c7', 0]]), 'tactical')).toBe('b5c7')
    expect(pick(forkPos, result([['b5d4', 20], ['b5c7', 0]]), 'balanced')).toBe('b5d4')
  })

  it('never leaves the level’s tolerance', () => {
    expect(pick(forkPos, result([['b5d4', 20], ['b5c7', -50]]), 'tactical', { blunderChance: 0, tolerance: 10 })).toBe('b5d4')
  })

  it('does not trade a forced mate for style', () => {
    const r = result([['e1e2', MATE_SCORE - 3], ['e1d1', MATE_SCORE - 5]])
    expect(pick(forkPos, r, 'aggressive')).toBe('e1e2')
  })
})

describe('difficulty', () => {
  it('blunder chance plays a random legal move', () => {
    const fen = new Chess().fen()
    const move = chooseMove({ fen, result: result([['e2e4', 30]]), level: levels[0], personality: 'beginner', rng: () => 0 })
    expect(new Chess(fen).moves({ verbose: true }).map((m) => m.lan)).toContain(move)
  })

  it('returns null when there are no legal moves', () => {
    expect(chooseMove({ fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', result: { bestMove: null, lines: [] }, level: steady, personality: 'balanced' })).toBeNull()
  })

  it('levels get stronger in every engine setting', () => {
    for (let i = 1; i < levels.length; i++) {
      const [a, b] = [levels[i - 1], levels[i]]
      expect(b.skill).toBeGreaterThan(a.skill)
      expect(b.depth).toBeGreaterThan(a.depth)
      expect(b.movetimeMs).toBeGreaterThan(a.movetimeMs)
      expect(b.blunderChance).toBeLessThanOrEqual(a.blunderChance)
      expect(b.rating).toBeGreaterThan(a.rating)
    }
    expect(levels.map((l) => l.name)).toEqual(['Beginner', 'Casual', 'Intermediate', 'Advanced', 'Expert', 'Master', 'Grandmaster'])
  })

  it('every bot has an identity and a real level', () => {
    for (const b of bots) {
      expect(b.name && b.description && b.avatar.color).toBeTruthy()
      expect(levels.some((l) => l.id === b.level)).toBe(true)
    }
  })
})
