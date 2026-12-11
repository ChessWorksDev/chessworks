import type { Color, Move } from 'chess.js'
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { GameSnapshot } from '../../features/chess/LocalGame'
import { colorName, describeOutcome, other, type GameOutcome } from '../../features/chess/rules'
import { label as tcLabel, type TimeControl } from '../../features/chess/timeControls'
import { updateSettings, useSettings } from '../../stores/settings'
import { Chessboard, type BoardMove } from '../chessboard/Chessboard'
import { GameReview } from '../review/GameReview'
import type { ReviewedMove } from '../../features/review/classify'
import { Modal } from '../ui/Modal'
import { buttonClass, cardClass } from '../ui/styles'
import { MoveList } from './MoveList'
import { PlayerBar } from './PlayerBar'

/** What GameView needs from a game: LocalGame (this device) and RoomGame (friend rooms) both fit. */
export type PlayableGame = {
  players: Record<Color, string>
  timeControl: TimeControl
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => GameSnapshot
  move(m: BoardMove): boolean
  resign(color: Color): void
  offerDraw(color: Color): void
  acceptDraw(): void
  declineDraw(): void
  pgn(): string
}

type Props = {
  game: PlayableGame
  /** Colors controlled by people at this device ('both' = pass-and-play). */
  humans: Color | 'both'
  /** Omit where a rematch isn't offered (friend rooms: start a new room instead). */
  onRematch?: () => void
  onNewGame: () => void
  /** Optional avatar and rating label per side. */
  meta?: Partial<Record<Color, { avatar?: ReactNode; rating?: string }>>
  /** Extra status line, e.g. "Pebble is thinking…" or an engine error. */
  notice?: ReactNode
  /** Only online account games can be rated. */
  rated?: boolean
  /** Shown beside the board on wide screens and above it on narrow ones, e.g. a talking bot. */
  opponent?: ReactNode
  /** Called with the finished review, e.g. to save it to an account. */
  onReviewed?: (reviews: ReviewedMove[]) => void
}

function useCopy() {
  const [copied, setCopied] = useState('')
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(`${what} copied`)
    } catch {
      setCopied('Copy failed: select the text and copy it manually')
    }
  }
  return { copied, copy }
}

export function GameView({ game, humans, onRematch, onNewGame, meta, notice, rated = false, opponent, onReviewed }: Props) {
  const snap = useSyncExternalStore(game.subscribe, game.getSnapshot)
  const settings = useSettings()
  const [orientation, setOrientation] = useState<Color>(humans === 'both' ? 'w' : humans)
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [confirmResign, setConfirmResign] = useState(false)
  const [dismissed, setDismissed] = useState<GameOutcome | null>(null)
  // The moves under review, fixed when the review opens.
  const [review, setReview] = useState<Move[] | null>(null)
  const { copied, copy } = useCopy()

  const { history, outcome, clock, turn } = snap
  const ply = viewPly ?? history.length
  const live = ply === history.length
  const shownFen = live ? snap.fen : ply === 0 ? history[0].before : history[ply - 1].after
  const shownMove = ply > 0 ? history[ply - 1] : null
  const myTurn = humans === 'both' || humans === turn
  const resigner: Color = humans === 'both' ? turn : humans
  const name = (c: Color) => game.players[c]
  const isHuman = (c: Color) => humans === 'both' || humans === c
  const resultTitle = (o: GameOutcome) => (o.result === '1/2-1/2' ? 'Draw' : `${name(o.result === '1-0' ? 'w' : 'b')} wins`)

  const goTo = (p: number) => setViewPly(p >= history.length ? null : p)

  // A new game opens at the top, not wherever the setup screen was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0) // braces matter: Chrome's scrollTo returns a Promise, which React would treat as cleanup
  }, [])

  // Arrow keys step through moves (ignored while typing in a field).
  useEffect(() => {
    if (review) return // the review has its own arrow keys
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const map: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: history.length }
      if (!(e.key in map)) return
      e.preventDefault()
      const target = Math.max(0, map[e.key])
      setViewPly(target >= history.length ? null : target)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ply, history.length, review])

  const bar = (color: Color) => (
    <PlayerBar
      name={game.players[color]}
      color={color}
      clock={clock}
      captured={snap.captured[color]}
      advantage={snap.material[color] - snap.material[other(color)]}
      avatar={meta?.[color]?.avatar}
      rating={meta?.[color]?.rating}
    />
  )

  const status = outcome
    ? `${resultTitle(outcome)} ${describeOutcome(outcome).detail}`
    : `${name(turn)} to move${history.at(-1)?.san.endsWith('+') ? ' · Check' : ''}`

  const pgn = game.pgn()

  if (review)
    return (
      <GameReview
        history={review}
        players={game.players}
        orientation={orientation}
        onClose={() => setReview(null)}
        onComplete={onReviewed}
      />
    )

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-10rem))] lg:row-span-2">
        {bar(other(orientation))}
        <Chessboard
          fen={shownFen}
          orientation={orientation}
          movable={!outcome && live && myTurn ? turn : 'none'}
          lastMove={shownMove ? { from: shownMove.from, to: shownMove.to } : null}
          onMove={(m) => game.move(m)}
          label={`Chessboard, ${status}`}
        />
        {bar(orientation)}
      </div>

      {opponent && <div className="order-first lg:order-none lg:col-start-2">{opponent}</div>}

      <aside className="space-y-4 lg:col-start-2">
        <section className={`${cardClass} p-4`}>
          <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
            {tcLabel(game.timeControl)} · {rated ? 'Rated' : 'Casual · Not rated'}
          </p>
          <p aria-live="polite" className="mt-1 font-semibold">
            {status}
          </p>
          {!live && (
            <p className="mt-1 text-sm text-amber-700">
              Viewing move {ply} of {history.length}.{' '}
              <button type="button" className="font-semibold underline" onClick={() => setViewPly(null)}>
                Back to game
              </button>
            </p>
          )}

          {notice && <div className="mt-1 text-sm text-ink-muted">{notice}</div>}

          {snap.drawDeclinedBy && !outcome && (
            <p className="mt-3 rounded-lg bg-gray-100 p-3 text-sm" role="status">
              {name(snap.drawDeclinedBy)} declined the draw.
            </p>
          )}

          {snap.drawOffer && !outcome && !isHuman(other(snap.drawOffer)) && (
            <p className="mt-3 rounded-lg bg-brand-50 p-3 text-sm" role="status">
              Draw offered. Waiting for {name(other(snap.drawOffer))}…
            </p>
          )}

          {snap.drawOffer && !outcome && isHuman(other(snap.drawOffer)) && (
            <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm" role="alert">
              <p className="font-semibold">
                {name(snap.drawOffer)} offers a draw.{' '}
                {humans === 'both' ? `${name(other(snap.drawOffer))}, do you accept?` : 'Do you accept?'}
              </p>
              <div className="mt-2 flex gap-2">
                <button type="button" className={buttonClass('primary', 'sm')} onClick={() => game.acceptDraw()}>
                  Accept draw
                </button>
                <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => game.declineDraw()}>
                  Decline
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2">
            {outcome ? (
              <>
                <button type="button" className={`${buttonClass('primary', 'sm')} col-span-2`} onClick={() => setReview(history)}>
                  Review game
                </button>
                {onRematch && (
                  <button type="button" className={buttonClass('secondary', 'sm')} onClick={onRematch}>
                    Rematch
                  </button>
                )}
                <button type="button" className={`${buttonClass('secondary', 'sm')} ${onRematch ? '' : 'col-span-2'}`} onClick={onNewGame}>
                  New game
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={buttonClass('secondary', 'sm')}
                  disabled={!!snap.drawOffer || history.length < 2}
                  onClick={() => game.offerDraw(resigner)}
                >
                  Offer draw
                </button>
                <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => setConfirmResign(true)}>
                  Resign
                </button>
              </>
            )}
            <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => setOrientation(other(orientation))}>
              Flip board
            </button>
            <button
              type="button"
              className={buttonClass('ghost', 'sm')}
              aria-pressed={settings.sound}
              onClick={() => updateSettings({ sound: !settings.sound })}
            >
              Sound {settings.sound ? 'on' : 'off'}
            </button>
          </div>
        </section>

        <section className={`${cardClass} p-3`} aria-label="Move history">
          <MoveList history={history} ply={ply} onSelect={goTo} />
        </section>

        <details className={`${cardClass} p-4 text-sm`}>
          <summary className="cursor-pointer font-semibold">Export (PGN / FEN)</summary>
          <label className="mt-3 block font-medium" htmlFor="fen">
            FEN of shown position
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="fen"
              readOnly
              value={shownFen}
              className="h-9 min-w-0 flex-1 rounded-md border border-gray-300 px-2 font-mono text-xs"
            />
            <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => copy('FEN', shownFen)}>
              Copy
            </button>
          </div>
          <label className="mt-3 block font-medium" htmlFor="pgn">
            PGN
          </label>
          <textarea
            id="pgn"
            readOnly
            value={pgn}
            rows={5}
            className="mt-1 w-full rounded-md border border-gray-300 p-2 font-mono text-xs"
          />
          <div className="mt-1 flex gap-2">
            <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => copy('PGN', pgn)}>
              Copy PGN
            </button>
            <a
              className={buttonClass('secondary', 'sm')}
              download="chessworks-game.pgn"
              href={`data:application/x-chess-pgn;charset=utf-8,${encodeURIComponent(pgn)}`}
            >
              Download
            </a>
          </div>
          <p role="status" className="mt-2 min-h-5 text-ink-muted">
            {copied}
          </p>
        </details>
      </aside>

      <Modal open={confirmResign} onClose={() => setConfirmResign(false)} title={`Resign as ${colorName(resigner)}?`}>
        <p className="mt-2 text-ink-muted">The game ends and {colorName(other(resigner))} wins.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className={buttonClass('secondary')} onClick={() => setConfirmResign(false)}>
            Keep playing
          </button>
          <button
            type="button"
            className={buttonClass('primary')}
            onClick={() => {
              setConfirmResign(false)
              game.resign(resigner)
            }}
          >
            Resign
          </button>
        </div>
      </Modal>

      <Modal open={!!outcome && dismissed !== outcome} onClose={() => setDismissed(outcome)} title={outcome ? resultTitle(outcome) : ''}>
        {outcome && (
          <>
            <p className="mt-1 text-ink-muted">
              {describeOutcome(outcome).detail} · {outcome.result.replace('1/2', '½')}
            </p>
            <div className="mt-5 grid gap-2">
              <button
                type="button"
                className={buttonClass('primary')}
                onClick={() => {
                  setDismissed(outcome)
                  setReview(history)
                }}
              >
                Review game
              </button>
              {onRematch && (
                <button type="button" className={buttonClass('secondary')} onClick={onRematch}>
                  Rematch
                </button>
              )}
              <button type="button" className={buttonClass('ghost')} onClick={onNewGame}>
                New game
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
