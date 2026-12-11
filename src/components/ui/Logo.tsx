/** The ChessWorks mark: a rook on a rounded green tile, with a mortar line for "works". */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-brand-700)" />
      <path
        d="M9 7h3v2h2.5V7h3v2H20V7h3v5l-2 2v8h2v4H9v-4h2v-8l-2-2z"
        fill="#fff"
      />
      <path d="M11 17.5h10" stroke="var(--color-brand-700)" strokeWidth="1.4" />
    </svg>
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-xl font-extrabold tracking-tight">
        <span className="text-ink">Chess</span>
        <span className="text-brand-700">Works</span>
      </span>
    </span>
  )
}
