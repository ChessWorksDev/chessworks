// @vitest-environment node
import { Chess } from 'chess.js'
import initStockfish from 'stockfish'
import { afterAll, describe, expect, it } from 'vitest'
import { Engine, type SearchResult, type Transport } from '../../services/stockfish/engine'
import { reviewGame, reviewMove, type ReviewedMove } from './classify'

const line = (score: number, pv: string[], multipv = 1) => ({ multipv, depth: 12, score, mate: null, pv })
const result = (...lines: ReturnType<typeof line>[]): SearchResult => ({ bestMove: lines[0]?.pv[0] ?? null, lines })
const START = new Chess().fen()

describe('grading from engine scores', () => {
  const top = result(line(30, ['e2e4', 'e7e5']), line(25, ['d2d4', 'd7d5'], 2))
  it('grades by how much of your winning chance a move gives away', () => {
    expect(reviewMove(START, 'e2e4', top, result(line(-30, ['e7e5']))).grade).toBe('best')
    expect(reviewMove(START, 'g1f3', top, result(line(-10, ['d7d5']))).grade).toBe('great')
    expect(reviewMove(START, 'c2c4', top, result(line(20, ['e7e5']))).grade).toBe('good')
    expect(reviewMove(START, 'f2f3', top, result(line(60, ['e7e5']))).grade).toBe('mistake')
  })

  // Greek gift: Bxh7+ leaves the bishop for the king to take.
  const greekGift = 'r1bq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 8'
  it('calls a winning sacrifice brilliant only when nothing else wins', () => {
    const after = result(line(-400, ['g8h7', 'f3g5']))
    const onlyWin = result(line(400, ['d3h7', 'g8h7']), line(20, ['e1g1'], 2))
    const brilliant = reviewMove(greekGift, 'd3h7', onlyWin, after)
    expect(brilliant.grade).toBe('brilliant')
    expect(brilliant.text).toContain('bishop')

    const alsoWinning = result(line(400, ['d3h7', 'g8h7']), line(350, ['e1g1'], 2))
    expect(reviewMove(greekGift, 'd3h7', alsoWinning, after).grade).toBe('best')
  })

  it("doesn't call a quiet best move brilliant", () => {
    const quiet = result(line(400, ['e1g1']), line(20, ['d3h7'], 2))
    expect(reviewMove(greekGift, 'e1g1', quiet, result(line(-400, ['c7c5']))).grade).toBe('best')
  })
})

describe('reviewing real games with Stockfish', () => {
  let node: ReturnType<typeof initStockfish> | undefined
  const transport: Transport = {
    send: (c) => node!.processCommand(c),
    onLine: (l) => {
      node = initStockfish('lite-single', (out) => l(String(out)))
    },
    onError: () => {},
    terminate: () => node?.terminate(),
  }
  const engine = new Engine(transport)
  afterAll(() => engine.terminate())

  async function review(pgn: string) {
    const chess = new Chess()
    chess.loadPgn(pgn)
    const out: ReviewedMove[] = []
    await reviewGame(
      chess.history({ verbose: true }),
      (fen) => engine.search(fen, { depth: 12 }, { 'Skill Level': 20, MultiPV: 2 }),
      (i, r) => (out[i] = r),
      () => false,
    )
    return out
  }

  it('spots a move that allows mate, and the mate itself', async () => {
    const moves = await review('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#')
    expect(moves).toHaveLength(7)
    expect(moves[5]).toMatchObject({ grade: 'blunder' })
    expect(moves[5].text).toContain('checkmate')
    expect(moves[6]).toMatchObject({ grade: 'best', text: 'Checkmate! Qxf7# wins the game.' })
  }, 60_000)

  it('calls giving away a piece a blunder, and not taking it a miss', async () => {
    const moves = await review('1. e4 e5 2. Nf3 Qg5 3. Nc3')
    expect(moves[3].grade).toBe('blunder')
    expect(moves[3].text).toContain('your queen')
    expect(moves[4].grade).toBe('miss')
    expect(moves[4].text).toBe('Missed chance! Nxg5 wins their queen for free.')
  }, 60_000)

  it('calls giving up the queen for a pawn a blunder', async () => {
    const moves = await review('1. e4 e5 2. Qh5 Nc6 3. Qxf7+')
    expect(moves[4].grade).toBe('blunder')
    expect(moves[4].text).toMatch(/loses your queen: Kxf7 wins it/)
  }, 60_000)
})

describe('accuracy, evals and openings', () => {
  it('scores accuracy from the drop in winning chances', async () => {
    const { moveAccuracy, gameAccuracy, formatEval } = await import('./classify')
    expect(moveAccuracy(0)).toBeCloseTo(100, 0)
    expect(moveAccuracy(0.1)).toBeGreaterThan(60)
    expect(moveAccuracy(0.1)).toBeLessThan(70)
    expect(moveAccuracy(1)).toBe(0)
    const acc = gameAccuracy(
      [{ color: 'w' }, { color: 'b' }, { color: 'w' }],
      [
        { grade: 'best', text: '', bestSan: null, accuracy: 100 },
        { grade: 'blunder', text: '', bestSan: null, accuracy: 20 },
        { grade: 'good', text: '', bestSan: null, accuracy: 80 },
      ],
    )
    expect(acc).toEqual({ w: 90, b: 20 })
    expect([formatEval(130), formatEval(-40), formatEval(99_997), formatEval(-99_998), formatEval(100_000)]).toEqual([
      '+1.3',
      '−0.4',
      'M3',
      '−M2',
      '#',
    ])
  })

  it('names openings by their longest matching line', async () => {
    const { identifyOpening } = await import('./openings')
    expect(identifyOpening('e4 e5 Nf3 Nc6 Bb5 a6 Ba4'.split(' '))).toBe('Ruy Lopez: Morphy Defense')
    expect(identifyOpening('e4 c5 Nf3 d6'.split(' '))).toBe('Sicilian Defense')
    expect(identifyOpening('d4 Nf6 c4 g6 Nc3 d5'.split(' '))).toBe('Grünfeld Defense')
    expect(identifyOpening(['a3'])).toBeNull()
  })
})
