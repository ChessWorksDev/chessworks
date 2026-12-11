import type { ReactNode } from 'react'

const tones = {
  green: 'bg-brand-50 text-brand-800 ring-brand-200',
  gray: 'bg-gray-100 text-ink-muted ring-gray-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
}

export function Badge({ tone = 'gray', children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}>
      {children}
    </span>
  )
}
