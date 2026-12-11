import type { ReactNode } from 'react'

/** The first `n` letters of `s`, then the rest laid out but invisible, so the bubble doesn't grow while typing. */
function typed(s: string, n: number) {
  return (
    <>
      {s.slice(0, n)}
      <span className="invisible">{s.slice(n)}</span>
    </>
  )
}

/**
 * A speech bubble pointing left, showing the first `shown` letters of `text`. Each line of `text` is its own line,
 * and a "Name: " at the start of a line (who is talking, when two share a bubble) is shown in bold.
 */
export function SpeechBubble({
  text,
  shown,
  title,
  badge,
  className = '',
}: {
  text: string
  shown: number
  title?: ReactNode
  badge?: ReactNode
  className?: string
}) {
  const parts = text.split('\n')
  const lines = parts.map((line, i) => {
    const start = i && parts.slice(0, i).join('\n').length + 1
    const n = Math.max(0, Math.min(shown - start, line.length))
    const speaker = /^[A-Z][a-z]+: /.exec(line)?.[0] ?? ''
    return (
      <span key={i} className="block">
        {speaker && <strong>{typed(speaker, n)}</strong>}
        {typed(line.slice(speaker.length), Math.max(0, n - speaker.length))}
      </span>
    )
  })

  return (
    <div
      className={`relative min-h-20 flex-1 rounded-2xl border border-gray-200 bg-white p-3 pr-8 shadow-sm ${className}`}
      aria-live="polite"
    >
      <span className="absolute bottom-3 -left-2 size-4 rotate-45 border-b border-l border-gray-200 bg-white" aria-hidden="true" />
      {badge && <span className="absolute -top-3 -right-3">{badge}</span>}
      {title && <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">{title}</p>}
      <p className="mt-0.5 font-medium">
        <span className="sr-only">{text}</span>
        <span aria-hidden="true">{lines}</span>
      </p>
    </div>
  )
}
