import type { CSSProperties } from 'react'

/**
 * Pip, ChessWorks' coach: a little pawn. Decorative; the speech bubble carries the words.
 * `level` runs from -3 (blunder: biggest frown, hardest shake) to 4 (brilliant: biggest grin, highest hops).
 */
export function Pip({ level = 0, talking = false, className = 'w-16 shrink-0 overflow-visible sm:w-20' }: { level?: number; talking?: boolean; className?: string }) {
  const a = Math.abs(level)
  const happy = level > 0
  const sad = level < 0
  const w = 3.5 + a * 0.9 // half the mouth's width
  const depth = happy ? 2 + a * 1.5 : 1.5 + a * 1.3
  const mouth = happy ? `M${32 - w} 25.5q${w} ${depth} ${2 * w} 0` : sad ? `M${32 - w} ${28 + a * 0.3}q${w} ${-depth} ${2 * w} 0` : 'M28 26.5h8'
  const grin = level >= 3
  const brow = 1 + a * 0.8

  const motion: CSSProperties | undefined = happy
    ? ({ animation: `pip-hop 0.5s ease-out ${[0, 1, 2, 2, 3][level]}`, '--pip-hop': `${3 + level * 3.5}px` } as CSSProperties)
    : sad
      ? ({ animation: `pip-shake ${0.4 - a * 0.05}s ease-in-out ${a * 2}`, '--pip-shake': `${[0, 1.5, 2.5, 4][a]}px` } as CSSProperties)
      : undefined

  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden="true">
      <ellipse cx="32" cy="69" rx="20" ry="3" fill="black" opacity=".12" />
      {level === 4 &&
        [
          [6, 12],
          [57, 6],
          [55, 30],
        ].map(([x, y]) => <path key={x} d={`M${x} ${y - 4}l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z`} fill="#fbbf24" />)}
      <g className="pip-body" style={motion}>
        <path d="M14 66q0-10 8-14l-3-6h26l-3 6q8 4 8 14z" className="fill-brand-600" />
        <rect x="17" y="42" width="30" height="6" rx="3" className="fill-brand-700" />
        <circle cx="32" cy="22" r="17" className="fill-brand-600" />
        {level >= 2 ? (
          <path d="M22.5 20q3.5-4 7 0M34.5 20q3.5-4 7 0" fill="none" stroke="#1f2937" strokeWidth="2" strokeLinecap="round" />
        ) : (
          <>
            <circle cx="26" cy="19" r="4" fill="white" />
            <circle cx="38" cy="19" r="4" fill="white" />
            <circle cx="26.8" cy={sad ? 20.4 : 19.6} r="2" fill="#1f2937" />
            <circle cx="38.8" cy={sad ? 20.4 : 19.6} r="2" fill="#1f2937" />
          </>
        )}
        {sad && <path d={`M21 13l7 ${-brow}M43 13l-7 ${-brow}`} stroke="#1f2937" strokeWidth="1.8" strokeLinecap="round" />}
        <path
          d={grin ? `${mouth}z` : mouth}
          className={talking ? 'pip-mouth-talking' : undefined}
          fill={grin ? '#1f2937' : 'none'}
          stroke="#1f2937"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {grin && <ellipse cx="32" cy={25.5 + depth / 2 - 1.3} rx={w * 0.45} ry="1.3" fill="#f472b6" />}
        <circle cx="21" cy="26" r={happy ? 3 : 2.5} fill="#f9a8d4" opacity=".7" />
        <circle cx="43" cy="26" r={happy ? 3 : 2.5} fill="#f9a8d4" opacity=".7" />
        {level <= -2 && <path d="M49 8q-3.5 4.5 0 7q3.5-2.5 0-7z" fill="#93c5fd" />}
        {level === -3 && <ellipse cx="25" cy="25" rx="1.4" ry="2.2" fill="#93c5fd" />}
      </g>
    </svg>
  )
}

/** Evil Pip, the strongest bot: Pip's twin, with horns, a cape, glowing eyes and a smirk. Still a bit cute. */
export function EvilPip({ upset = false, className = 'w-16 shrink-0 overflow-visible sm:w-20' }: { upset?: boolean; className?: string }) {
  const skin = '#3b2152'
  const ink = '#12091b'
  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden="true">
      <ellipse cx="32" cy="69" rx="20" ry="3" fill="black" opacity=".18" />
      <path d="M16 45L5 68h54L48 45z" fill="#7f1d1d" />
      <path d="M21 11q-5-6-3-12q4 4 8 9zM43 11q5-6 3-12q-4 4-8 9z" fill="#dc2626" />
      <path d="M14 66q0-10 8-14l-3-6h26l-3 6q8 4 8 14z" fill={skin} />
      <rect x="25" y="36" width="14" height="8" fill={skin} />
      <rect x="17" y="42" width="30" height="6" rx="3" fill="#b91c1c" />
      <circle cx="32" cy="22" r="17" fill={skin} />
      <ellipse cx="25" cy="11" rx="3.5" ry="1.8" fill="white" opacity=".15" />
      <circle cx="26" cy="19" r="4" fill="#fde047" />
      <circle cx="38" cy="19" r="4" fill="#fde047" />
      <circle cx="27.2" cy="20" r="1.8" fill="#dc2626" />
      <circle cx="36.8" cy="20" r="1.8" fill="#dc2626" />
      {/* Angry lids: skin over the top of each eye, under a slanted brow. */}
      <path d="M20 12L31 17.5V12zM44 12L33 17.5V12z" fill={skin} />
      <path d="M20.5 13.5l9.5 4.3M43.5 13.5l-9.5 4.3" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
      <path d={upset ? 'M26 29q6-4 12 0' : 'M25.5 26.5q6 3.6 11.5-1.8'} fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" />
      <path d="M28.4 28.1l1.5 2.7 1.3-2.4z" fill="white" />
      <circle cx="21" cy="26" r="2.5" fill="#f472b6" opacity=".45" />
      <circle cx="43" cy="26" r="2.5" fill="#f472b6" opacity=".45" />
    </svg>
  )
}
