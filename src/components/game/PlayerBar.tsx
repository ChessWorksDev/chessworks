import type { Color, PieceSymbol } from 'chess.js'
import { useEffect, useState, type ReactNode } from 'react'
import { formatClock, remaining, type ClockState } from '../../features/chess/clock'
import { Piece } from '../chessboard/Piece'

function Clock({ clock, color }: { clock: ClockState; color: Color }) {
  const running = clock.running === color
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(performance.now()), 100)
    return () => clearInterval(id)
  }, [running])

  // A `now` from before this turn began would add time, so never count earlier than `since`.
  const ms = remaining(clock, color, Math.max(now, clock.since))
  const low = ms < 20_000
  return (
    <div
      role="timer"
      aria-label={`${color === 'w' ? 'White' : 'Black'} clock`}
      className={`min-w-[5.5rem] rounded-md px-3 py-1.5 text-right font-mono text-xl font-bold tabular-nums ${
        running ? (low ? 'bg-red-600 text-white' : 'bg-ink text-white') : 'bg-gray-200 text-ink-muted'
      }`}
    >
      {formatClock(ms)}
    </div>
  )
}

type Props = {
  name: string
  color: Color
  clock: ClockState
  captured: PieceSymbol[]
  advantage: number
  rating?: string
  avatar?: ReactNode
}

/** Name, captured pieces, material lead and clock for one side of the board. */
export function PlayerBar({ name, color, clock, captured, advantage, rating, avatar }: Props) {
  const capturedColor: Color = color === 'w' ? 'b' : 'w'
  return (
    <div className="flex items-center gap-3 py-2">
      {avatar ?? (
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-md text-sm font-bold ${
            color === 'w' ? 'bg-white text-ink ring-1 ring-gray-300' : 'bg-ink text-white'
          }`}
          aria-hidden="true"
        >
          {name[0]?.toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {name}
          {rating !== undefined && <span className="ml-1.5 font-normal text-ink-muted">({rating})</span>}
        </p>
        <div className="flex h-5 items-center" aria-label={`Captured: ${captured.length} pieces`}>
          {captured.map((p, i) => (
            <span key={i} className="-mr-1.5 size-5">
              {/* Always the SVG set: glyph pieces size off the board and don't scale down this small. */}
              <Piece type={p} color={capturedColor} set="works" />
            </span>
          ))}
          {advantage > 0 && <span className="ml-3 text-xs font-semibold text-ink-muted">+{advantage}</span>}
        </div>
      </div>
      <Clock clock={clock} color={color} />
    </div>
  )
}
