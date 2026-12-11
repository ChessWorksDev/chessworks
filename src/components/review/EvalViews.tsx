import type { Color } from 'chess.js'
import type { MouseEvent } from 'react'
import { formatEval, winChance } from '../../features/review/classify'

/** White's share of the bar, 0 to 100. */
const whitePct = (cp: number) => winChance(cp) * 100

/** A vertical eval bar: White's part grows from White's side of the board. */
export function EvalBar({ cp, orientation }: { cp: number | null; orientation: Color }) {
  const pct = cp === null ? 50 : whitePct(cp)
  const label = cp === null ? '…' : formatEval(cp)
  const whiteAhead = cp === null || cp >= 0
  return (
    <div
      role="meter"
      aria-label="Evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={cp === null ? 'Not evaluated yet' : `${label} for White`}
      className={`relative flex w-5 shrink-0 overflow-hidden rounded bg-[#403d39] sm:w-7 ${orientation === 'w' ? 'flex-col-reverse' : 'flex-col'}`}
    >
      <div className="bg-white transition-[height] duration-300" style={{ height: `${pct}%` }} />
      <span
        className={`absolute inset-x-0 text-center text-[9px] font-bold sm:text-[10px] ${
          whiteAhead === (orientation === 'w') ? 'bottom-1' : 'top-1'
        } ${whiteAhead ? 'text-[#403d39]' : 'text-white'}`}
        aria-hidden="true"
      >
        {label}
      </span>
    </div>
  )
}

/** White's winning chances over the game; click to jump to a move. `evals[p]` is the eval after ply p (0 = start). */
export function EvalGraph({ evals, ply, onSelect }: { evals: (number | null)[]; ply: number; onSelect: (ply: number) => void }) {
  const n = Math.max(1, evals.length - 1)
  const pts = evals.flatMap((cp, i) => (cp === null ? [] : [[(i / n) * 100, 100 - whitePct(cp)]]))
  const area = pts.length ? `M0 100 L${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L')} L${pts.at(-1)![0]} 100Z` : ''
  const pick = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onSelect(Math.round(((e.clientX - r.left) / r.width) * n))
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="h-20 w-full cursor-pointer rounded bg-[#403d39]"
      role="img"
      aria-label="Evaluation graph: White's winning chances move by move. Click to jump to a move."
      onClick={pick}
    >
      <path d={area} fill="white" />
      <line x1="0" x2="100" y1="50" y2="50" stroke="#9ca3af" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
      <line x1={(ply / n) * 100} x2={(ply / n) * 100} y1="0" y2="100" stroke="#16a34a" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
