import type { Color } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LocalGame } from '../chess/LocalGame'
import type { Bot } from './bots'
import { lineFor, moodOf, moveEvent, outcomeEvent, personas, priorityOf, swingEvent, type BotEvent, type Mood } from './chatter'

export type Speech = { id: number; text: string; mood: Mood; priority: number; at: number }

/** A bigger reaction stays up this long before a smaller one may replace it. */
const HOLD_MS = 2500

/**
 * What a bot says during a game: a greeting, then reactions to captures, checks, your blunders and strong moves
 * (from `onEval`, fed the bot's engine score) and the result. Plain Stockfish bots have no persona and stay quiet.
 */
export function useBotChatter(game: LocalGame, bot: Bot, botColor: Color, rng: () => number = Math.random) {
  const persona = personas[bot.id]
  const [speech, setSpeech] = useState<Speech | null>(() =>
    persona ? { id: 0, text: lineFor(persona, 'greet', rng), mood: moodOf.greet, priority: priorityOf.greet, at: Date.now() } : null,
  )
  const lastEval = useRef<number | null>(null)

  const say = useCallback(
    (event: BotEvent) => {
      if (!persona) return
      setSpeech((cur) => {
        const now = Date.now()
        if (cur && cur.priority > priorityOf[event] && now - cur.at < HOLD_MS) return cur
        return { id: (cur?.id ?? 0) + 1, text: lineFor(persona, event, rng, cur?.text), mood: moodOf[event], priority: priorityOf[event], at: now }
      })
    },
    [persona, rng],
  )

  useEffect(() => {
    let seen = game.getSnapshot().history.length
    let ended = false
    const unsubscribe = game.subscribe(() => {
      const s = game.getSnapshot()
      if (s.outcome && !ended) {
        ended = true
        say(outcomeEvent(s.outcome, botColor))
      } else if (s.history.length > seen) {
        const event = moveEvent(s.history[s.history.length - 1], botColor, rng)
        if (event) say(event)
      }
      seen = s.history.length
    })
    return () => {
      unsubscribe()
    }
  }, [game, botColor, say, rng])

  const onEval = useCallback(
    (score: number) => {
      const before = lastEval.current
      lastEval.current = score
      const event = before === null ? null : swingEvent(before, score)
      if (event) say(event)
    },
    [say],
  )

  return { speech, persona, onEval }
}
