// @vitest-environment node
import { Chess } from 'chess.js'
import initStockfish from 'stockfish'
import { afterAll, describe, expect, it } from 'vitest'
import { Engine, MATE_SCORE, parseInfo, type Transport } from './engine'

/** Scripted engine: replies to each command from a table, and records what was sent. */
function fakeTransport(reply: (cmd: string) => string[]) {
  const sent: string[] = []
  let listener: (l: string) => void = () => {}
  let fail: (e: unknown) => void = () => {}
  const t: Transport = {
    send: (c) => {
      sent.push(c)
      queueMicrotask(() => reply(c).forEach((l) => listener(l)))
    },
    onLine: (l) => (listener = l),
    onError: (l) => (fail = l),
    terminate: () => {},
  }
  return { t, sent, crash: (e: unknown) => fail(e) }
}

const standardReplies = (cmd: string) => {
  if (cmd === 'uci') return ['id name Fake', 'uciok']
  if (cmd === 'isready') return ['readyok']
  if (cmd.startsWith('go'))
    return [
      'info depth 5 multipv 1 score cp 40 nodes 10 pv e2e4 e7e5',
      'info depth 5 multipv 2 score cp 30 lowerbound nodes 10 pv d2d4',
      'info depth 6 multipv 2 score cp 25 nodes 20 pv d2d4 d7d5',
      'info depth 6 multipv 1 score mate 3 nodes 20 pv e2e4',
      'bestmove e2e4 ponder e7e5',
    ]
  return []
}

describe('UCI parsing', () => {
  it('parses centipawn and mate scores', () => {
    expect(parseInfo('info depth 12 seldepth 18 multipv 2 score cp -35 nodes 9 pv g1f3 d7d5')).toEqual({
      multipv: 2,
      depth: 12,
      score: -35,
      mate: null,
      pv: ['g1f3', 'd7d5'],
    })
    expect(parseInfo('info depth 9 score mate -2 pv h7h8')?.score).toBe(-(MATE_SCORE - 2))
    expect(parseInfo('info depth 9 score cp 10 upperbound pv a2a3')).toBeNull()
    expect(parseInfo('info string NNUE loaded')).toBeNull()
  })
})

describe('Engine protocol (worker communication)', () => {
  it('handshakes, sets options, and returns the final line per MultiPV', async () => {
    const { t, sent } = fakeTransport(standardReplies)
    const engine = new Engine(t)
    await engine.ready
    const result = await engine.search('startpos-fen', { depth: 6, movetimeMs: 500 }, { 'Skill Level': 5, MultiPV: 2 })
    expect(sent).toEqual([
      'uci',
      'isready',
      'setoption name Skill Level value 5',
      'setoption name MultiPV value 2',
      'isready',
      'position fen startpos-fen',
      'go depth 6 movetime 500',
    ])
    expect(result.bestMove).toBe('e2e4')
    expect(result.lines.map((l) => [l.multipv, l.depth, l.score])).toEqual([
      [1, 6, MATE_SCORE - 3],
      [2, 6, 25],
    ])
  })

  it('runs concurrent searches one at a time', async () => {
    const { t, sent } = fakeTransport(standardReplies)
    const engine = new Engine(t)
    await Promise.all([engine.search('A', { depth: 1 }), engine.search('B', { depth: 1 })])
    const positions = sent.filter((c) => c.startsWith('position') || c.startsWith('go'))
    expect(positions).toEqual(['position fen A', 'go depth 1', 'position fen B', 'go depth 1'])
  })

  it('reports no move when the position has none', async () => {
    const { t } = fakeTransport((c) => (c.startsWith('go') ? ['bestmove (none)'] : standardReplies(c)))
    expect((await new Engine(t).search('mated', { depth: 1 })).bestMove).toBeNull()
  })

  it('rejects pending work when the worker crashes', async () => {
    const { t, crash } = fakeTransport((c) => (c === 'uci' ? [] : standardReplies(c)))
    const engine = new Engine(t)
    crash(new Error('wasm failed to load'))
    await expect(engine.ready).rejects.toThrow('wasm failed to load')
    await expect(engine.search('x', { depth: 1 })).rejects.toThrow('wasm failed to load')
  })
})

describe('real Stockfish (lite, single-threaded)', () => {
  let node: ReturnType<typeof initStockfish> | undefined
  const transport: Transport = {
    send: (c) => node!.processCommand(c),
    onLine: (l) => {
      node = initStockfish('lite-single', (line) => l(String(line)))
    },
    onError: () => {},
    terminate: () => node?.terminate(),
  }
  const engine = new Engine(transport)
  afterAll(() => engine.terminate())

  it('initializes', async () => {
    await engine.ready
  }, 30_000)

  it('returns legal moves with MultiPV candidates', async () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'
    const { bestMove, lines } = await engine.search(fen, { depth: 6 }, { 'Skill Level': 20, MultiPV: 3 })
    expect(lines).toHaveLength(3)
    for (const uci of [bestMove!, ...lines.map((l) => l.pv[0])]) {
      expect(() => new Chess(fen).move(uci)).not.toThrow()
    }
  }, 30_000)

  it('finds mate in one at full strength', async () => {
    const { bestMove, lines } = await engine.search('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', { depth: 4 }, { 'Skill Level': 20, MultiPV: 1 })
    expect(bestMove).toBe('a1a8')
    expect(lines[0].mate).toBe(1)
  }, 30_000)

  it('accepts the strength settings the levels use', async () => {
    const { bestMove } = await engine.search(new Chess().fen(), { depth: 1, movetimeMs: 100 }, { 'Skill Level': 0, MultiPV: 5 })
    expect(() => new Chess().move(bestMove!)).not.toThrow()
  }, 30_000)
})
