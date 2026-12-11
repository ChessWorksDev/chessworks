import type { Move } from 'chess.js'
import { useEffect, useRef, type ReactNode } from 'react'
import { buttonClass } from '../ui/styles'

type Props = {
  history: Move[]
  /** Ply shown on the board: 0 = start, history.length = live. */
  ply: number
  onSelect: (ply: number) => void
  /** Shown after each move's SAN, by move index (e.g. review grades). */
  marks?: ReactNode[]
  /** The « ‹ › » buttons; off where the page has its own. */
  nav?: boolean
}

export function MoveList({ history, ply, onSelect, marks, nav = true }: Props) {
  const listRef = useRef<HTMLOListElement>(null)
  const last = history.length

  // Keep the current move visible by scrolling the list only (scrollIntoView could scroll the page).
  useEffect(() => {
    const list = listRef.current
    const el = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (list && el) list.scrollTop = el.offsetTop - list.offsetTop - list.clientHeight / 2
  }, [ply])

  const cell = (i: number) => {
    const m = history[i]
    if (!m) return <span />
    const current = ply === i + 1
    return (
      <button
        type="button"
        onClick={() => onSelect(i + 1)}
        aria-current={current}
        className={`flex items-center gap-1.5 rounded px-2 py-1 text-left font-medium ${current ? 'bg-brand-100 text-brand-900' : 'hover:bg-gray-100'}`}
      >
        {m.san}
        {marks?.[i]}
      </button>
    )
  }

  return (
    <div>
      <ol ref={listRef} className="max-h-64 overflow-y-auto text-sm lg:max-h-80" aria-label="Moves">
        {Array.from({ length: Math.ceil(last / 2) }, (_, n) => (
          <li key={n} className="grid grid-cols-[2.5rem_1fr_1fr] items-center odd:bg-gray-50">
            <span className="pl-2 text-ink-muted tabular-nums">{n + 1}.</span>
            {cell(n * 2)}
            {cell(n * 2 + 1)}
          </li>
        ))}
        {last === 0 && <li className="px-2 py-3 text-ink-muted">No moves yet.</li>}
      </ol>
      {nav && (
        <div className="mt-2 grid grid-cols-4 gap-1">
          {[
            { label: 'First move', text: '«', to: 0 },
            { label: 'Previous move', text: '‹', to: Math.max(0, ply - 1) },
            { label: 'Next move', text: '›', to: Math.min(last, ply + 1) },
            { label: 'Latest move', text: '»', to: last },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              aria-label={b.label}
              title={b.label}
              disabled={b.to === ply}
              onClick={() => onSelect(b.to)}
              className={`${buttonClass('secondary', 'sm')} text-lg`}
            >
              {b.text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
