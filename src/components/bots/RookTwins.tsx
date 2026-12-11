import type { CSSProperties } from 'react'
import type { Mood } from '../../features/bots/chatter'

const stone = '#cbb894'
const shade = '#ad9873'
const ink = '#2b2418'

/** A small crenellated crown, so each head still reads as a rook. */
const crown = (cx: number) => <path d={`M${cx - 10} 10V3h5v3h2.5V3h5v3H${cx + 5}V3h5v7z`} fill={shade} />

/**
 * Castle Kyle (left) and Castle Carl (right): one rook body, two heads. Kyle cheers whatever is good for them,
 * Carl feels bad for you. `mood` is the bots' mood: happy (e.g. you blundered) makes Kyle hop and Carl droop
 * with a tear; upset (you played well) makes Kyle sulk and Carl smile.
 */
export function RookTwins({ mood = 'calm', className = 'size-full overflow-visible' }: { mood?: Mood; className?: string }) {
  const kyle: CSSProperties =
    mood === 'happy'
      ? ({ '--pip-hop': '4px', animation: 'pip-hop 0.5s ease-in-out 3' } as CSSProperties)
      : mood === 'upset'
        ? ({ '--pip-shake': '2px', animation: 'pip-shake 0.25s ease-in-out 4' } as CSSProperties)
        : {}
  const carl: CSSProperties =
    mood === 'happy'
      ? { transform: 'rotate(10deg)', transition: 'transform 0.6s ease-out' }
      : mood === 'upset'
        ? ({ '--pip-hop': '3px', animation: 'pip-hop 0.6s ease-in-out 2' } as CSSProperties)
        : {}

  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden="true">
      <ellipse cx="32" cy="69" rx="22" ry="3" fill="black" opacity=".18" />
      {/* The shared rook body. */}
      <rect x="28" y="26" width="8" height="8" fill={shade} />
      <path d="M17 58l2.5-22h25L47 58z" fill={stone} />
      <rect x="13" y="31" width="38" height="6" rx="2" fill={shade} />
      <rect x="10" y="57" width="44" height="9" rx="2.5" fill={shade} />
      <path d="M20 44h24M19.4 51h25.2M32 37v7M26 44v7M38 44v7M32 51v6" stroke={shade} strokeWidth="1.2" />

      {/* Kyle, the happy head. */}
      <g className="pip-body" style={kyle}>
        <rect x="16" y="24" width="8" height="9" fill={stone} />
        {crown(20)}
        <rect x="10" y="8" width="20" height="19" rx="3" fill={stone} />
        {mood === 'upset' ? (
          <>
            <circle cx="16.5" cy="17" r="1.4" fill={ink} />
            <circle cx="23.5" cy="17" r="1.4" fill={ink} />
            <path d="M16.5 24q3.5-3 7 0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M14.5 17q2-2.6 4 0M21.5 17q2-2.6 4 0" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M15 21h10q-1 5.5-5 5.5T15 21z" fill={ink} />
            <path d="M17.5 24.6q2.5-1.6 5 0q-2.5 2-5 0z" fill="#f472b6" />
          </>
        )}
        <circle cx="13.5" cy="21" r="2" fill="#f472b6" opacity=".4" />
        <circle cx="26.5" cy="21" r="2" fill="#f472b6" opacity=".4" />
      </g>

      {/* Carl, the sad head. */}
      <g className="pip-body" style={carl}>
        <rect x="40" y="24" width="8" height="9" fill={stone} />
        {crown(44)}
        <rect x="34" y="8" width="20" height="19" rx="3" fill={stone} />
        <path d="M38.5 14l4-1.8M49.5 14l-4-1.8" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="40.5" cy="17.5" r="1.4" fill={ink} />
        <circle cx="47.5" cy="17.5" r="1.4" fill={ink} />
        <path
          d={mood === 'upset' ? 'M40.5 21.5q3.5 3 7 0' : 'M40.5 24q3.5-3 7 0'}
          fill="none"
          stroke={ink}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {mood === 'happy' && <path d="M48.5 19.5q-1.6 2.6 0 3.6q1.6-1 0-3.6z" fill="#60a5fa" />}
      </g>
    </svg>
  )
}
