import type { Grade } from '../../features/review/classify'

/** White symbol on a colored circle, per grade. */
const badges: Record<Grade, { label: string; color: string; text?: string; path?: string }> = {
  brilliant: { label: 'Brilliant', color: '#14a89f', text: '!!' },
  great: { label: 'Great', color: '#38b6f2', text: '!' },
  best: { label: 'Best', color: '#1e9e4f', path: 'M12 4.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2-4.6-2.5-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z' },
  good: { label: 'Good', color: '#62a744', path: 'M7 12.5l3.2 3.2L17 8.8' },
  miss: { label: 'Miss', color: '#fb923c', text: '?' },
  mistake: { label: 'Mistake', color: '#f87171', path: 'M8.5 8.5l7 7M15.5 8.5l-7 7' },
  blunder: { label: 'Blunder', color: '#dc2626', text: '??' },
}

export function MoveBadge({ grade, className = 'size-5' }: { grade: Grade; className?: string }) {
  const b = badges[grade]
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 drop-shadow ${className}`} role="img" aria-label={b.label}>
      <title>{b.label}</title>
      <circle cx="12" cy="12" r="11" fill={b.color} stroke="white" strokeWidth="1.5" />
      {b.text && (
        <text
          x="12"
          y="16.6"
          textAnchor="middle"
          fill="white"
          fontSize={b.text.length > 1 ? 12 : 14}
          fontWeight="900"
          fontFamily="system-ui, sans-serif"
          letterSpacing="-1"
        >
          {b.text}
        </text>
      )}
      {b.path &&
        (grade === 'best' ? (
          <path d={b.path} fill="white" />
        ) : (
          <path d={b.path} fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        ))}
    </svg>
  )
}
