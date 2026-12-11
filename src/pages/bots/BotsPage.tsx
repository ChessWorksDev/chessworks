import type { Color } from 'chess.js'
import { useEffect, useState } from 'react'
import { BotAvatar } from '../../components/bots/BotAvatar'
import { ColorChoice, type ColorPreference } from '../../components/game/ColorChoice'
import { BotOpponent } from '../../components/bots/BotOpponent'
import { GameView } from '../../components/game/GameView'
import { TimeControlPicker } from '../../components/game/TimeControlPicker'
import { Badge } from '../../components/ui/Badge'
import { PageHeader } from '../../components/ui/PageHeader'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { BotController } from '../../features/bots/BotController'
import { useBotChatter } from '../../features/bots/useBotChatter'
import { bots, engineBot, levelById, levels, personalityTraits, type Bot } from '../../features/bots/bots'
import { LocalGame } from '../../features/chess/LocalGame'
import type { TimeControl } from '../../features/chess/timeControls'
import { getEngine } from '../../services/stockfish'
import { usePlayerName } from '../../stores/auth'

type Session = { game: LocalGame; bot: Bot; human: Color; choice: ColorPreference }
type EngineState = 'loading' | 'ready' | { error: string }

const message = (e: unknown) => (e instanceof Error ? e.message : 'Unknown error')
const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Starts the engine worker early so the first bot move isn't delayed by the download. */
function useEngineStatus() {
  const [state, setState] = useState<EngineState>('loading')
  useEffect(() => {
    let live = true
    try {
      getEngine().ready.then(
        () => live && setState('ready'),
        (e) => live && setState({ error: message(e) }),
      )
    } catch (e) {
      queueMicrotask(() => live && setState({ error: message(e) }))
    }
    return () => {
      live = false
    }
  }, [])
  return state
}

function BotGame({ session, onRematch, onNewGame }: { session: Session; onRematch: () => void; onNewGame: () => void }) {
  const { game, bot, human } = session
  const botColor: Color = human === 'w' ? 'b' : 'w'
  const [thinking, setThinking] = useState(false)
  const [error, setError] = useState('')
  const { speech, persona, onEval } = useBotChatter(game, bot, botColor)

  useEffect(() => {
    const engine = getEngine()
    void engine.newGame().catch(() => {})
    const controller = new BotController(game, bot, botColor, engine, {
      onThinking: setThinking,
      onError: (e) => setError(message(e)),
      onEval,
    })
    controller.start()
    return () => {
      controller.dispose()
      game.dispose()
    }
  }, [game, bot, botColor, onEval])

  return (
    <>
      <h1 className="sr-only">Game against {bot.name}</h1>
      <GameView
        game={game}
        humans={human}
        onRematch={onRematch}
        onNewGame={onNewGame}
        meta={{ [botColor]: { avatar: <BotAvatar bot={bot} />, rating: `≈${levelById(bot.level).rating}` } }}
        opponent={persona && speech ? <BotOpponent bot={bot} persona={persona} speech={speech} /> : undefined}
        notice={
          error ? (
            <span className="text-red-700" role="alert">
              The engine stopped ({error}). Start a new game to try again.
            </span>
          ) : thinking && !game.getSnapshot().outcome ? (
            `${bot.name} is thinking…`
          ) : null
        }
      />
    </>
  )
}

function BotCard({ bot, selected, onSelect }: { bot: Bot; selected: boolean; onSelect: () => void }) {
  const level = levelById(bot.level)
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`${cardClass} flex gap-3 p-4 text-left transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-600 ${
        selected ? 'border-brand-700 ring-2 ring-brand-200' : ''
      }`}
    >
      <BotAvatar bot={bot} className="size-12" />
      <span className="min-w-0">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold">{bot.name}</span>
          <span className="text-sm text-ink-muted">≈{level.rating}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap gap-1.5">
          <Badge tone="green">{level.name}</Badge>
          <Badge>{capitalize(bot.personality)}</Badge>
        </span>
        <span className="mt-1.5 block text-sm text-ink-muted">{bot.description}</span>
      </span>
    </button>
  )
}

export function BotsPage() {
  const playerName = usePlayerName()
  const engineState = useEngineStatus()
  const [selected, setSelected] = useState<Bot>(bots[0])
  const [timeControl, setTimeControl] = useState<TimeControl | null>({ initialMs: 600_000, incrementMs: 0 })
  const [choice, setChoice] = useState<ColorPreference>('w')
  const [session, setSession] = useState<Session | null>(null)

  function start(bot: Bot, colorChoice: ColorPreference, tc: TimeControl) {
    const human: Color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice
    const players = human === 'w' ? { w: playerName, b: bot.name } : { w: bot.name, b: playerName }
    setSession({ game: new LocalGame(tc, players), bot, human, choice: colorChoice })
  }

  if (session) {
    return (
      <BotGame
        key={session.game.id}
        session={session}
        onRematch={() => start(session.bot, session.choice, session.game.timeControl)}
        onNewGame={() => setSession(null)}
      />
    )
  }

  const level = levelById(selected.level)

  return (
    <>
      <PageHeader title="Play Bots" description="Stockfish-powered opponents. No account needed, and you can play as many games as you like." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <section aria-labelledby="bot-roster">
            <h2 id="bot-roster" className="mb-3 text-lg font-bold">
              Choose an opponent
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {bots.map((b) => (
                <BotCard key={b.id} bot={b} selected={selected.id === b.id} onSelect={() => setSelected(b)} />
              ))}
            </div>
          </section>

          <section className={`${cardClass} p-5`} aria-labelledby="engine-levels">
            <h2 id="engine-levels" className="text-lg font-bold">
              Or pick a difficulty
            </h2>
            <p className="text-sm text-ink-muted">Plain Stockfish with no personality.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Difficulty">
              {levels.map((l) => {
                const active = selected.id === `engine-${l.id}`
                return (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelected(engineBot(l.id))}
                    className={`rounded-lg border px-2 py-2 text-sm ${
                      active ? 'border-brand-700 bg-brand-700 text-white' : 'border-gray-300 bg-white hover:bg-gray-50'
                    }`}
                  >
                    <span className="block font-semibold">{l.name}</span>
                    <span className={active ? 'text-brand-100' : 'text-ink-muted'}>≈{l.rating}</span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <aside className={`${cardClass} h-fit space-y-5 p-5 lg:sticky lg:top-6`} aria-label="Game setup">
          <div className="flex gap-3">
            <BotAvatar bot={selected} className="size-14" />
            <div>
              <p className="text-lg font-bold">{selected.name}</p>
              <p className="text-sm text-ink-muted">
                {level.name} · ≈{level.rating}
              </p>
              <p className="mt-1 text-sm">{personalityTraits[selected.personality]}</p>
            </div>
          </div>

          <TimeControlPicker value={timeControl} onChange={setTimeControl} />

          <ColorChoice value={choice} onChange={setChoice} />

          <div>
            <button
              type="button"
              className={`${buttonClass('primary', 'lg')} w-full`}
              disabled={!timeControl || engineState !== 'ready'}
              onClick={() => timeControl && start(selected, choice, timeControl)}
            >
              {engineState === 'loading' ? 'Loading engine…' : `Play ${selected.name}`}
            </button>
            {typeof engineState === 'object' && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                The chess engine couldn't start ({engineState.error}). Reload the page to try again.
              </p>
            )}
          </div>
        </aside>
      </div>

      <p className="mt-8 text-xs text-ink-muted">
        Bots are powered by Stockfish 19 (lite), free software under the GNU GPL v3.{' '}
        <a className="underline" href={`${import.meta.env.BASE_URL}engine/COPYING.txt`}>
          License
        </a>{' '}
        ·{' '}
        <a className="underline" href="https://github.com/official-stockfish/Stockfish" rel="noreferrer" target="_blank">
          Stockfish source
        </a>{' '}
        ·{' '}
        <a className="underline" href="https://github.com/nmrugg/stockfish.js" rel="noreferrer" target="_blank">
          stockfish.js source
        </a>
      </p>
    </>
  )
}
