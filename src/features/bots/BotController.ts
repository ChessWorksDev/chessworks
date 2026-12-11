import { Chess, type Color } from 'chess.js'
import type { Engine } from '../../services/stockfish/engine'
import { remaining } from '../chess/clock'
import type { LocalGame } from '../chess/LocalGame'
import { levelById, type Bot } from './bots'
import { chooseMove, parseUci } from './personality'

type Options = {
  rng?: () => number
  /** Waits (injectable so tests run instantly). */
  wait?: (ms: number) => Promise<void>
  onThinking?: (thinking: boolean) => void
  onError?: (error: unknown) => void
  /** The engine's score of the position, from the bot's side, each time it's about to move. */
  onEval?: (score: number) => void
}

/** The bot accepts a draw when it is clearly worse, or level-ish after move 20. Score is from the bot's side. */
export const acceptsDraw = (botScore: number, plies: number) => botScore <= -150 || (plies >= 40 && botScore <= 30)

/** Shortest pause before the bot moves, so instant replies don't feel robotic. */
const MIN_THINK_MS = 450

/**
 * Plays one color of a LocalGame with Stockfish. Reacts to game changes: thinks on its turn,
 * answers draw offers. Searches run in the engine's Web Worker, so the page stays responsive.
 */
export class BotController {
  private game: LocalGame
  private bot: Bot
  private color: Color
  private engine: Pick<Engine, 'search'>
  private opts: Required<Pick<Options, 'rng' | 'wait'>> & Options
  private thinking = false
  private answering = false
  private disposed = false
  private unsubscribe: () => void = () => {}

  constructor(game: LocalGame, bot: Bot, color: Color, engine: Pick<Engine, 'search'>, opts: Options = {}) {
    this.game = game
    this.bot = bot
    this.color = color
    this.engine = engine
    this.opts = { rng: Math.random, wait: (ms) => new Promise((r) => setTimeout(r, ms)), ...opts }
  }

  start() {
    this.unsubscribe = this.game.subscribe(() => this.react())
    this.react()
  }

  dispose() {
    this.disposed = true
    this.unsubscribe()
  }

  private react() {
    const s = this.game.getSnapshot()
    if (this.disposed || s.outcome) return
    if (s.drawOffer && s.drawOffer !== this.color && !this.answering) void this.answerDraw()
    if (s.turn === this.color && !this.thinking) void this.think()
  }

  private async think() {
    this.thinking = true
    this.opts.onThinking?.(true)
    try {
      const s = this.game.getSnapshot()
      const level = levelById(this.bot.level)
      const started = performance.now()
      const left = s.clock.running ? remaining(s.clock, this.color, started) : Infinity
      // Spend at most the level's time, and far less when the clock is low.
      const budget = Math.max(50, Math.min(level.movetimeMs, left / 30 + s.clock.incrementMs * 0.8))
      const result = await this.engine.search(
        s.fen,
        { depth: level.depth, movetimeMs: budget },
        { 'Skill Level': level.skill, MultiPV: this.bot.personality === 'balanced' ? 1 : 5 },
      )
      const pause = Math.min(MIN_THINK_MS - (performance.now() - started), left / 50)
      if (pause > 0) await this.opts.wait(pause)
      if (this.disposed || this.game.getSnapshot().fen !== s.fen) return // game ended or changed meanwhile
      if (result.lines[0]) this.opts.onEval?.(result.lines[0].score)

      const choice = chooseMove({ fen: s.fen, result, level, personality: this.bot.personality, rng: this.opts.rng })
      const fallback = result.bestMove ?? new Chess(s.fen).moves({ verbose: true })[0]?.lan
      for (const uci of [choice, fallback]) if (uci && this.game.move(parseUci(uci))) return
    } catch (e) {
      if (!this.disposed) this.opts.onError?.(e)
    } finally {
      this.thinking = false
      this.opts.onThinking?.(false)
    }
  }

  private async answerDraw() {
    this.answering = true
    try {
      const s = this.game.getSnapshot()
      const { lines } = await this.engine.search(s.fen, { depth: 10, movetimeMs: 400 }, { 'Skill Level': 20, MultiPV: 1 })
      const sideToMoveScore = lines[0]?.score ?? 0
      const botScore = s.turn === this.color ? sideToMoveScore : -sideToMoveScore
      await this.opts.wait(600)
      const now = this.game.getSnapshot()
      if (this.disposed || now.outcome || now.drawOffer !== s.drawOffer) return
      if (acceptsDraw(botScore, now.history.length)) this.game.acceptDraw()
      else this.game.declineDraw()
    } catch (e) {
      if (!this.disposed) this.opts.onError?.(e)
    } finally {
      this.answering = false
    }
  }
}
