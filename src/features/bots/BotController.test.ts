import { Chess } from 'chess.js'
import { describe, expect, it, vi } from 'vitest'
import type { SearchResult } from '../../services/stockfish/engine'
import { LocalGame } from '../chess/LocalGame'
import { BotController, acceptsDraw } from './BotController'
import { bots, engineBot } from './bots'

/** Engine double: plays the first legal move and reports `score` for the side to move. */
function fakeEngine(score = 0) {
  const search = vi.fn(async (fen: string, _limits?: unknown, _options?: unknown): Promise<SearchResult> => {
    const move = new Chess(fen).moves({ verbose: true })[0]?.lan ?? null
    return { bestMove: move, lines: move ? [{ multipv: 1, depth: 5, score, mate: null, pv: [move] }] : [] }
  })
  return { search }
}

const setup = (botColor: 'w' | 'b', score = 0, bot = engineBot(4)) => {
  const game = new LocalGame({ initialMs: 300_000, incrementMs: 0 }, { w: 'W', b: 'B' })
  const engine = fakeEngine(score)
  const controller = new BotController(game, bot, botColor, engine, { wait: async () => {}, rng: () => 0.99 })
  return { game, engine, controller }
}

describe('BotController', () => {
  it('moves first when playing White', async () => {
    const { game, controller } = setup('w')
    controller.start()
    await vi.waitFor(() => expect(game.getSnapshot().history).toHaveLength(1))
    controller.dispose()
  })

  it('waits for the human, then replies with a legal move', async () => {
    const { game, engine, controller } = setup('b')
    controller.start()
    await Promise.resolve()
    expect(engine.search).not.toHaveBeenCalled()
    game.move('e4')
    await vi.waitFor(() => expect(game.getSnapshot().history).toHaveLength(2))
    expect(game.getSnapshot().turn).toBe('w')
    expect(engine.search.mock.calls[0][2]).toEqual({ 'Skill Level': 10, MultiPV: 1 })
    controller.dispose()
  })

  it('asks personality bots for several candidates', async () => {
    const { game, engine, controller } = setup('w', 0, bots.find((b) => b.personality === 'aggressive'))
    controller.start()
    await vi.waitFor(() => expect(game.getSnapshot().history).toHaveLength(1))
    expect(engine.search.mock.calls[0][2]).toMatchObject({ MultiPV: 5 })
    controller.dispose()
  })

  it('stops after dispose and after the game ends', async () => {
    const { game, engine, controller } = setup('b')
    controller.start()
    controller.dispose()
    game.move('e4')
    await Promise.resolve()
    expect(engine.search).not.toHaveBeenCalled()

    const second = setup('b')
    second.controller.start()
    second.game.resign('w')
    second.game.move('e4')
    await Promise.resolve()
    expect(second.engine.search).not.toHaveBeenCalled()
  })

  it('declines a draw when better and accepts when clearly worse', async () => {
    const better = setup('b', 200) // side to move (white, the human) is +2: bot is worse
    better.game.move('e4')
    await Promise.resolve()
    better.controller.start()
    await vi.waitFor(() => expect(better.game.getSnapshot().turn).toBe('w'))
    better.game.offerDraw('w')
    await vi.waitFor(() => expect(better.game.getSnapshot().outcome?.reason).toBe('agreement'))

    const worse = setup('b', -200) // human is -2: bot is better
    worse.game.move('e4')
    worse.controller.start()
    await vi.waitFor(() => expect(worse.game.getSnapshot().turn).toBe('w'))
    worse.game.offerDraw('w')
    await vi.waitFor(() => expect(worse.game.getSnapshot().drawDeclinedBy).toBe('b'))
    expect(worse.game.getSnapshot().outcome).toBeNull()
  })

  it('reports engine failures', async () => {
    const game = new LocalGame({ initialMs: 300_000, incrementMs: 0 }, { w: 'W', b: 'B' })
    const onError = vi.fn()
    const c = new BotController(game, engineBot(3), 'w', { search: () => Promise.reject(new Error('boom')) }, { onError, wait: async () => {} })
    c.start()
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(new Error('boom')))
  })

  it('draw policy', () => {
    expect(acceptsDraw(-200, 10)).toBe(true)
    expect(acceptsDraw(0, 10)).toBe(false)
    expect(acceptsDraw(0, 40)).toBe(true)
    expect(acceptsDraw(100, 60)).toBe(false)
  })
})
