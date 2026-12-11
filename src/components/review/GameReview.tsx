import { Chess, type Color, type Move, type Square } from 'chess.js'
import { useEffect, useState } from 'react'
import { formatEval, gameAccuracy, reviewGame, type Grade, type ReviewedMove } from '../../features/review/classify'
import { identifyOpening } from '../../features/review/openings'
import { playSound } from '../../services/sound'
import { getEngine } from '../../services/stockfish'
import type { SearchResult } from '../../services/stockfish/engine'
import { Chessboard } from '../chessboard/Chessboard'
import { MoveList } from '../game/MoveList'
import { buttonClass, cardClass } from '../ui/styles'
import { EvalBar, EvalGraph } from './EvalViews'
import { Mascot } from './Mascot'
import { MoveBadge } from './MoveBadge'

/** How long the replay waits after Pip finishes talking, before the next move. */
const PAUSE_MS = 1100
const DEPTH = 12

const engineSearch = (fen: string) => getEngine().search(fen, { depth: DEPTH }, { 'Skill Level': 20, MultiPV: 2 })
/** Pip's mood: how big the frown and shake, or the smile and hops. */
const LEVEL: Record<Grade, number> = { blunder: -3, miss: -2, mistake: -1, good: 1, great: 2, best: 3, brilliant: 4 }

type Props = {
  history: Move[]
  players: Record<Color, string>
  orientation: Color
  onClose: () => void
  /** Engine search with MultiPV 2; tests pass a stand-in. */
  search?: (fen: string) => Promise<SearchResult>
  /** A finished review to show instead of analysing again. */
  saved?: ReviewedMove[]
  /** Called once every move is graded (not for a `saved` review), e.g. to store it. */
  onComplete?: (reviews: ReviewedMove[]) => void
  closeLabel?: string
}

/** SAN moves with move numbers, e.g. "12. Nf3 Nc6 13. d4" or "12… Nc6 13. d4". */
function numbered(san: string[], moveNo: number, first: Color) {
  return san
    .map((m, i) => {
      const white = (i % 2 === 0) === (first === 'w')
      const no = moveNo + Math.floor((i + (first === 'b' ? 1 : 0)) / 2)
      return white ? `${no}. ${m}` : i === 0 ? `${no}… ${m}` : m
    })
    .join(' ')
}

/** Replays a finished game move by move, grading each move with Stockfish and explaining it through Pip. */
export function GameReview({
  history,
  players,
  orientation,
  onClose,
  search = engineSearch,
  saved,
  onComplete,
  closeLabel = 'Back to game',
}: Props) {
  const [ply, setPly] = useState(0)
  const [playing, setPlaying] = useState(true)
  const n = history.length
  const fromSave = saved?.length === n
  const [reviews, setReviews] = useState<ReviewedMove[]>(fromSave ? saved : [])
  const [error, setError] = useState('')
  // The ply Pip has finished talking about.
  const [spoken, setSpoken] = useState(-1)

  useEffect(() => {
    if (fromSave) return
    let stopped = false
    reviewGame(
      history,
      search,
      (i, r) =>
        setReviews((prev) => {
          const next = prev.slice()
          next[i] = r
          return next
        }),
      () => stopped,
    ).catch(() => !stopped && setError("The chess engine couldn't review this game. The replay still works."))
    return () => {
      stopped = true
    }
  }, [history, search, fromSave])

  const complete = n > 0 && reviews.filter(Boolean).length === n
  useEffect(() => {
    if (complete && !fromSave) onComplete?.(reviews)
    // Once per finished analysis: `reviews` is only complete once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete])

  // Plays the next move once Pip has finished talking, and once that move is graded so he has something to say.
  const running = playing && ply < n
  const ready = spoken === ply && (!!reviews[ply] || !!error)
  useEffect(() => {
    if (!running || !ready) return
    const timer = setTimeout(() => setPly((p) => p + 1), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [running, ready])

  const go = (p: number) => {
    setPlaying(false)
    setPly(Math.max(0, Math.min(n, p)))
  }
  const toggle = () => {
    if (ply >= n) setPly(0)
    setPlaying(ply >= n || !playing)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: n }
      if (!(e.key in map)) return
      e.preventDefault()
      setPlaying(false)
      setPly(Math.max(0, Math.min(n, map[e.key])))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ply, n])

  const move = ply > 0 ? history[ply - 1] : null

  useEffect(() => {
    if (move) playSound(move.captured ? 'capture' : 'move')
  }, [move])

  const review = ply > 0 ? reviews[ply - 1] : undefined
  // Evals for White after each ply; before the first move, the start position's best line.
  const evals = [reviews[0]?.lines?.[0]?.eval ?? null, ...history.map((_, i) => reviews[i]?.eval ?? null)]
  const accuracy = gameAccuracy(history, reviews)
  const opening = identifyOpening(history.map((m) => m.san))
  const bestArrow =
    move && review?.bestUci && review.bestUci !== move.lan
      ? { from: review.bestUci.slice(0, 2) as Square, to: review.bestUci.slice(2, 4) as Square }
      : null
  const fen = move ? move.after : (history[0]?.before ?? new Chess().fen())
  const moveName = move && `${Math.ceil(ply / 2)}${move.color === 'w' ? '.' : '…'} ${move.san} · ${players[move.color]}`
  const name = (c: Color) => (
    <p className="py-2 font-semibold">
      {players[c]} <span className="font-normal text-ink-muted">({c === 'w' ? 'White' : 'Black'})</span>
    </p>
  )

  const controls = [
    { label: 'First move', text: '«', onClick: () => go(0), disabled: ply === 0 },
    { label: 'Previous move', text: '‹', onClick: () => go(ply - 1), disabled: ply === 0 },
    { label: running ? 'Pause' : 'Play', text: running ? '❚❚' : '▶', onClick: toggle, disabled: n === 0 },
    { label: 'Next move', text: '›', onClick: () => go(ply + 1), disabled: ply === n },
    { label: 'Last move', text: '»', onClick: () => go(n), disabled: ply === n },
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="mx-auto w-full max-w-[min(100%,calc(100dvh-12rem))]">
        {name(orientation === 'w' ? 'b' : 'w')}
        <div className="flex gap-2">
          <EvalBar cp={evals[ply]} orientation={orientation} />
          <div className="min-w-0 flex-1">
            <Chessboard
              fen={fen}
              orientation={orientation}
              lastMove={move ? { from: move.from, to: move.to } : null}
              badge={move && review ? { square: move.to, node: <MoveBadge grade={review.grade} className="size-full" /> } : null}
              arrow={bestArrow}
              label={`Game review board${moveName ? `, after ${moveName}` : ', starting position'}`}
            />
          </div>
        </div>
        {name(orientation)}
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Replay controls">
          {controls.map((c) => (
            <button
              key={c.label}
              type="button"
              aria-label={c.label}
              title={c.label}
              disabled={c.disabled}
              onClick={c.onClick}
              className={`${buttonClass(c.text === '▶' || c.text === '❚❚' ? 'primary' : 'secondary')} text-xl`}
            >
              {c.text}
            </button>
          ))}
        </div>
      </div>

      <aside className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">Game review</h2>
          <button type="button" className={buttonClass('secondary', 'sm')} onClick={onClose}>
            {closeLabel}
          </button>
        </div>
        <Mascot
          key={ply}
          id={ply}
          onDone={setSpoken}
          level={review ? LEVEL[review.grade] : 0}
          title={moveName}
          badge={review && <MoveBadge grade={review.grade} className="size-8" />}
          text={
            !move
              ? n
                ? "Let's replay the game! I'll rate every move. Pause any time, or step through with the arrows."
                : 'No moves were played, so there is nothing to review.'
              : (review?.text ?? (error ? "I couldn't rate this move." : 'Hmm, let me think about this move…'))
          }
        />
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : (
          reviews.length < n && (
            <div className="text-sm text-ink-muted">
              <p>
                Rating moves: {reviews.length} of {n}
              </p>
              <progress className="mt-1 h-2 w-full accent-brand-600" max={n} value={reviews.length} />
            </div>
          )
        )}
        <section className={`${cardClass} space-y-3 p-3`} aria-label="Game summary">
          {opening && (
            <p className="text-sm">
              <span className="text-ink-muted">Opening:</span> <span className="font-semibold">{opening}</span>
            </p>
          )}
          <dl className="grid grid-cols-2 gap-2 text-center">
            {(['w', 'b'] as const).map((c) => (
              <div key={c} className="rounded-lg bg-gray-100 p-2">
                <dt className="truncate text-xs text-ink-muted">{players[c]}</dt>
                <dd className="text-xl font-bold">{complete && accuracy[c] !== null ? `${accuracy[c]}%` : '–'}</dd>
              </div>
            ))}
          </dl>
          <p className="-mt-1 text-center text-xs text-ink-muted">Accuracy</p>
          <EvalGraph evals={evals} ply={ply} onSelect={go} />
        </section>
        {review?.lines?.length ? (
          <section className={`${cardClass} p-3`} aria-labelledby="engine-lines">
            <h3 id="engine-lines" className="text-sm font-semibold">
              Engine lines before {move?.san}
            </h3>
            <ol className="mt-2 space-y-1.5 text-sm">
              {review.lines.map((l, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-12 shrink-0 rounded bg-gray-100 px-1 text-center font-mono text-xs leading-5 font-semibold">
                    {formatEval(l.eval)}
                  </span>
                  <span className="min-w-0">{numbered(l.san, Math.ceil(ply / 2), move?.color ?? 'w')}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        <section className={`${cardClass} p-3`}>
          <MoveList
            history={history}
            ply={ply}
            onSelect={go}
            nav={false}
            marks={reviews.map((r) => r && <MoveBadge key={r.grade} grade={r.grade} className="size-4" />)}
          />
        </section>
      </aside>
    </div>
  )
}
